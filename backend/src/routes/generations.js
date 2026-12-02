const router     = require('express').Router()
const Generation = require('../models/Generation')
const User       = require('../models/User')
const sendDbError = require('../utils/dbError')
const auth       = require('../middleware/auth')
const { isAcceptedStatus, normalizeStatus, DEFAULT_STATUS } = require('../utils/statuses')

// All routes require a valid JWT
router.use(auth)

const optString = (v, max) => v === undefined || v === null || (typeof v === 'string' && v.length <= max)
const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Validates the editable fields shared by create (POST) and update (PATCH).
 * `title` is required on create; on update every field is optional. `type`
 * is the document type ('Invoice' | 'Contract'): statuses are checked per type.
 * Returns an error message, or null when the body is valid.
 */
function fieldProblem(body, { create, type }) {
  const { title, subtitle, typeIcon, amount, status, downloadKind, downloadPayload } = body
  if (create || title !== undefined) {
    if (typeof title !== 'string' || !title.trim() || title.length > 200) return 'Title is required.'
  }
  if (!optString(subtitle, 300) || !optString(typeIcon, 50) || !optString(amount, 50) || !optString(downloadKind, 30)) {
    return 'Invalid field value.'
  }
  if (status !== undefined && !isAcceptedStatus(type, status)) return 'Invalid status.'
  if (downloadPayload !== undefined && !isPlainObject(downloadPayload)) return 'downloadPayload must be an object.'
  return null
}

/**
 * The saved form data is what My Generations re-renders, so the document
 * number in it must be the record's own (server-assigned) number, never one
 * the client guessed or typed.
 */
const stampPayload = (payload, invoiceNumber) =>
  invoiceNumber ? { ...payload, invoiceNumber } : payload

// ── Helper: next invoice number for this user ────────────────────────────────
// An atomic $inc on the user's counter gives every request a unique number,
// even across concurrent requests or several server instances, and numbers
// are never reused after a deletion.
async function nextInvoiceNumber(userId) {
  const bump = () => User.findOneAndUpdate(
    { _id: userId, invoiceCounter: { $exists: true } },
    { $inc: { invoiceCounter: 1 } },
    { new: true, projection: { invoiceCounter: 1 } }
  )

  let user = await bump()
  if (!user) {
    // Account created before the counter existed: seed it once from the
    // highest invoice number already issued, then increment.
    const existing = await Generation.find({ userId, type: 'Invoice' }, { invoiceNumber: 1 }).lean()
    const highest = existing.reduce((max, g) => {
      const n = parseInt(String(g.invoiceNumber || '').replace(/^INV-/, ''), 10)
      return Number.isFinite(n) && n > max ? n : max
    }, existing.length)
    await User.updateOne({ _id: userId, invoiceCounter: { $exists: false } }, { $set: { invoiceCounter: highest } })
    user = await bump()
  }
  return 'INV-' + String(user.invoiceCounter).padStart(4, '0')
}

// ── GET /api/generations ─────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const generations = await Generation.find({ userId: req.userId }).sort({ createdAt: -1 })
    res.json({ generations })
  } catch (err) {
    sendDbError(res, err, '[GET generations]', 'Generation not found.')
  }
})

// ── POST /api/generations ─────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const body = req.body ?? {}
  if (!isPlainObject(body)) return res.status(400).json({ error: 'Request body must be a JSON object.' })
  const {
    title, subtitle, type, typeIcon,
    amount, status, downloadKind, downloadPayload,
  } = body

  if (!type)          return res.status(400).json({ error: 'Type (Invoice | Contract) is required.' })
  if (!['Invoice', 'Contract'].includes(type)) {
    return res.status(400).json({ error: 'Type must be Invoice or Contract.' })
  }
  const problem = fieldProblem(body, { create: true, type })
  if (problem) return res.status(400).json({ error: problem })

  try {
    // Auto-assign invoice number only for Invoices
    const invoiceNumber = type === 'Invoice' ? await nextInvoiceNumber(req.userId) : ''

    const generation = await Generation.create({
      userId:          req.userId,
      invoiceNumber,
      title:           title.trim(),
      subtitle:        subtitle || '',
      type,
      typeIcon:        typeIcon  || (type === 'Invoice' ? 'receipt_long' : 'gavel'),
      amount:          amount    || '$0.00',
      status:          status !== undefined ? normalizeStatus(type, status) : DEFAULT_STATUS[type],
      downloadKind:    downloadKind || (type === 'Invoice' ? 'invoice' : 'contract'),
      downloadPayload: stampPayload(downloadPayload || {}, invoiceNumber),
    })

    res.status(201).json({ generation })
  } catch (err) {
    sendDbError(res, err, '[POST generations]', 'Generation not found.')
  }
})

// ── PATCH /api/generations/:id ───────────────────────────────────────────────
// Update a saved document: any of title, subtitle, typeIcon, amount, status,
// downloadKind, downloadPayload. The type and invoice number never change.
router.patch('/:id', async (req, res) => {
  const body = req.body ?? {}
  if (!isPlainObject(body)) return res.status(400).json({ error: 'Request body must be a JSON object.' })
  try {
    const generation = await Generation.findOne({ _id: req.params.id, userId: req.userId })
    if (!generation) return res.status(404).json({ error: 'Generation not found.' })
    const problem = fieldProblem(body, { create: false, type: generation.type })
    if (problem) return res.status(400).json({ error: problem })

    const { title, subtitle, typeIcon, amount, status, downloadKind, downloadPayload } = body
    if (title !== undefined)        generation.title        = title.trim()
    if (subtitle !== undefined)     generation.subtitle     = subtitle?.trim() || ''
    if (typeIcon)                   generation.typeIcon     = typeIcon
    if (amount)                     generation.amount       = amount
    if (status !== undefined)       generation.status       = normalizeStatus(generation.type, status)
    if (downloadKind)               generation.downloadKind = downloadKind
    if (downloadPayload !== undefined) {
      generation.downloadPayload = stampPayload(downloadPayload, generation.invoiceNumber)
      generation.markModified('downloadPayload')
    }

    await generation.save()
    res.json({ generation })
  } catch (err) {
    sendDbError(res, err, '[PATCH generations/:id]', 'Generation not found.')
  }
})

// ── PATCH /api/generations/:id/status ────────────────────────────────────────
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body ?? {}
  if (!status) return res.status(400).json({ error: 'status field is required.' })

  try {
    const generation = await Generation.findOne({ _id: req.params.id, userId: req.userId })
    if (!generation) return res.status(404).json({ error: 'Generation not found.' })
    if (!isAcceptedStatus(generation.type, status)) return res.status(400).json({ error: 'Invalid status.' })
    generation.status = normalizeStatus(generation.type, status)
    await generation.save()
    res.json({ generation })
  } catch (err) {
    sendDbError(res, err, '[PATCH generations/:id/status]', 'Generation not found.')
  }
})

// ── DELETE /api/generations/:id ───────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const generation = await Generation.findOneAndDelete({ _id: req.params.id, userId: req.userId })
    if (!generation) return res.status(404).json({ error: 'Generation not found.' })
    res.json({ message: 'Generation deleted.' })
  } catch (err) {
    sendDbError(res, err, '[DELETE generations/:id]', 'Generation not found.')
  }
})

module.exports = router
