const router     = require('express').Router()
const Generation = require('../models/Generation')
const User       = require('../models/User')
const sendDbError = require('../utils/dbError')
const auth       = require('../middleware/auth')

// All routes require a valid JWT
router.use(auth)

// Statuses the UI writes (case varies between screens, so compare lowercased).
const ALLOWED_STATUSES = new Set(['pending', 'paid', 'overdue', 'active', 'expired', 'draft', 'sent', 'signed'])
const isValidStatus = (s) => typeof s === 'string' && ALLOWED_STATUSES.has(s.toLowerCase())
const optString = (v, max) => v === undefined || v === null || (typeof v === 'string' && v.length <= max)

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
  const {
    title, subtitle, type, typeIcon,
    amount, status, downloadKind, downloadPayload,
  } = req.body ?? {}

  if (typeof title !== 'string' || !title.trim() || title.length > 200) {
    return res.status(400).json({ error: 'Title is required.' })
  }
  if (!type)          return res.status(400).json({ error: 'Type (Invoice | Contract) is required.' })
  if (!['Invoice', 'Contract'].includes(type)) {
    return res.status(400).json({ error: 'Type must be Invoice or Contract.' })
  }
  if (!optString(subtitle, 300) || !optString(typeIcon, 50) || !optString(amount, 50) || !optString(downloadKind, 30)) {
    return res.status(400).json({ error: 'Invalid field value.' })
  }
  if (status !== undefined && !isValidStatus(status)) {
    return res.status(400).json({ error: 'Invalid status.' })
  }
  if (downloadPayload !== undefined && (typeof downloadPayload !== 'object' || downloadPayload === null || Array.isArray(downloadPayload))) {
    return res.status(400).json({ error: 'downloadPayload must be an object.' })
  }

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
      status:          status    || 'Pending',
      downloadKind:    downloadKind || 'invoice',
      downloadPayload: downloadPayload || {},
    })

    res.status(201).json({ generation })
  } catch (err) {
    sendDbError(res, err, '[POST generations]', 'Generation not found.')
  }
})

// ── PATCH /api/generations/:id ───────────────────────────────────────────────
// Update editable fields (title, subtitle) of a generation
router.patch('/:id', async (req, res) => {
  const { title, subtitle } = req.body ?? {}
  if (typeof title !== 'string' || !title.trim() || title.length > 200) {
    return res.status(400).json({ error: 'Title is required.' })
  }
  if (!optString(subtitle, 300)) return res.status(400).json({ error: 'Invalid subtitle.' })

  try {
    const generation = await Generation.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      {
        ...(title    && { title:    title.trim() }),
        ...(subtitle !== undefined && { subtitle: subtitle?.trim() || '' }),
      },
      { new: true }
    )
    if (!generation) return res.status(404).json({ error: 'Generation not found.' })
    res.json({ generation })
  } catch (err) {
    sendDbError(res, err, '[PATCH generations/:id]', 'Generation not found.')
  }
})

// ── PATCH /api/generations/:id/status ────────────────────────────────────────
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body ?? {}
  if (!status) return res.status(400).json({ error: 'status field is required.' })
  if (!isValidStatus(status)) return res.status(400).json({ error: 'Invalid status.' })

  try {
    const generation = await Generation.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { status },
      { new: true }
    )
    if (!generation) return res.status(404).json({ error: 'Generation not found.' })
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
