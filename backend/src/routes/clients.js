const router = require('express').Router()
const Client = require('../models/Client')
const sendDbError = require('../utils/dbError')
const auth   = require('../middleware/auth')

// All routes require a valid JWT
router.use(auth)

// Every client field is optional text; reject non-strings and oversized values outright.
function invalidField(body) {
  for (const k of ['name', 'email', 'phone', 'business', 'industry']) {
    const v = body[k]
    if (v !== undefined && (typeof v !== 'string' || v.length > 254)) return k
  }
  return null
}

// ── GET /api/clients ─────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const clients = await Client.find({ userId: req.userId }).sort({ createdAt: -1 })
    res.json({ clients })
  } catch (err) {
    sendDbError(res, err, '[GET clients]', 'Client not found.')
  }
})

// ── POST /api/clients ────────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const body = req.body ?? {}
  const bad = invalidField(body)
  if (bad) return res.status(400).json({ error: `Invalid ${bad}.` })
  const { name, email, phone, business, industry } = body
  if (!name?.trim())  return res.status(400).json({ error: 'Client name is required.' })
  if (!email?.trim()) return res.status(400).json({ error: 'Email is required.' })

  try {
    const client = await Client.create({
      userId: req.userId,
      name:     name.trim(),
      email:    email.toLowerCase().trim(),
      phone:    phone?.trim()    || '',
      business: business?.trim() || '',
      industry: industry?.trim() || '',
    })
    res.status(201).json({ client })
  } catch (err) {
    sendDbError(res, err, '[POST clients]', 'Client not found.')
  }
})

// ── PUT /api/clients/:id ─────────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  const body = req.body ?? {}
  const bad = invalidField(body)
  if (bad) return res.status(400).json({ error: `Invalid ${bad}.` })
  const { name, email, phone, business, industry } = body
  try {
    const client = await Client.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      {
        ...(name     && { name:     name.trim() }),
        ...(email    && { email:    email.toLowerCase().trim() }),
        ...(phone    !== undefined && { phone:    phone.trim() }),
        ...(business !== undefined && { business: business.trim() }),
        ...(industry !== undefined && { industry: industry.trim() }),
      },
      { new: true, runValidators: true }
    )
    if (!client) return res.status(404).json({ error: 'Client not found.' })
    res.json({ client })
  } catch (err) {
    sendDbError(res, err, '[PUT clients/:id]', 'Client not found.')
  }
})

// ── DELETE /api/clients/:id ──────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const client = await Client.findOneAndDelete({ _id: req.params.id, userId: req.userId })
    if (!client) return res.status(404).json({ error: 'Client not found.' })
    res.json({ message: 'Client deleted.' })
  } catch (err) {
    sendDbError(res, err, '[DELETE clients/:id]', 'Client not found.')
  }
})

module.exports = router
