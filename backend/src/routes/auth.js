const router    = require('express').Router()
const jwt       = require('jsonwebtoken')
const rateLimit = require('express-rate-limit')
const User      = require('../models/User')
const auth      = require('../middleware/auth')

// ── Rate Limiting ───────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 requests per 15 minutes
  message: { error: 'Too many login/register attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
})

// Password checks on the current password are rate limited per account (not
// per IP), so a stolen session token cannot be used to guess the real password.
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => `pwd:${req.userId}`,
  message: { error: 'Too many password change attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
})

// ── Helpers ─────────────────────────────────────────────────────────────────
// `tv` binds the token to the user's current tokenVersion (see middleware/auth.js).
function signToken(user) {
  return jwt.sign(
    { userId: user._id.toString(), tv: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '7d', algorithm: 'HS256' }
  )
}

const isString = (v) => typeof v === 'string'

// bcrypt only uses the first 72 bytes of a password; reject longer ones
// instead of silently ignoring the tail.
function passwordProblem(pw, label = 'Password') {
  if (!isString(pw) || !pw.trim()) return `${label} is required.`
  if (pw.length < 8) return `${label} must be at least 8 characters.`
  if (Buffer.byteLength(pw, 'utf8') > 72) return `${label} must be at most 72 bytes.`
  return null
}

// ── POST /api/auth/register ─────────────────────────────────────────────────
router.post('/register', authLimiter, async (req, res) => {
  const { name, email, password } = req.body ?? {}
  if (!isString(name)  || !name.trim())  return res.status(400).json({ error: 'Name is required.' })
  if (!isString(email) || !email.trim()) return res.status(400).json({ error: 'Email is required.' })
  if (name.length > 100 || email.length > 254) return res.status(400).json({ error: 'Name or email is too long.' })
  const pwErr = passwordProblem(password)
  if (pwErr) return res.status(400).json({ error: pwErr })

  try {
    const exists = await User.findOne({ email: email.toLowerCase().trim() })
    if (exists) return res.status(409).json({ error: 'An account with that email already exists.' })

    const user = new User({ name: name.trim(), email, hashedPassword: password, provider: 'email' })
    await user.save()

    const token = signToken(user)
    res.status(201).json({ token, user })
  } catch (err) {
    console.error('[register]', err)
    res.status(500).json({ error: 'Server error during registration.' })
  }
})

// ── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login', authLimiter, async (req, res) => {
  const { email, password } = req.body ?? {}
  if (!isString(email)    || !email.trim())    return res.status(400).json({ error: 'Email is required.' })
  if (!isString(password) || !password.trim()) return res.status(400).json({ error: 'Password is required.' })

  try {
    const user = await User.findOne({ email: email.toLowerCase().trim() })
    if (!user) return res.status(401).json({ error: 'Invalid email or password.' })
    if (user.provider !== 'email') {
      return res.status(401).json({ error: `This account uses ${user.provider} login.` })
    }

    const valid = await user.comparePassword(password)
    if (!valid) return res.status(401).json({ error: 'Invalid email or password.' })

    const token = signToken(user)
    res.json({ token, user })
  } catch (err) {
    console.error('[login]', err)
    res.status(500).json({ error: 'Server error during login.' })
  }
})

// ── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
    if (!user) return res.status(404).json({ error: 'User not found.' })
    res.json({ user })
  } catch (err) {
    console.error('[me]', err)
    res.status(500).json({ error: 'Server error.' })
  }
})

// Any request that submits a password for verification shares the per-account
// attempt budget, so re-auth checks can't be used as a guessing oracle.
const limitPasswordChecks = (req, res, next) =>
  req.body?.currentPassword !== undefined ? passwordLimiter(req, res, next) : next()

// ── PATCH /api/auth/profile ─────────────────────────────────────────────────
// Changing the email (the login identifier) requires the current password, so a
// stolen session token alone can't take the account over.
router.patch('/profile', auth, limitPasswordChecks, async (req, res) => {
  const { name, email, phone, businessName, currentPassword } = req.body ?? {}
  for (const [k, v] of Object.entries({ name, email, phone, businessName })) {
    if (v !== undefined && (!isString(v) || v.length > 254)) {
      return res.status(400).json({ error: `Invalid ${k}.` })
    }
  }
  try {
    const user = await User.findById(req.userId)
    if (!user) return res.status(404).json({ error: 'User not found.' })

    const newEmail = email?.trim() ? email.toLowerCase().trim() : null
    if (newEmail && newEmail !== user.email) {
      if (!isString(currentPassword) || !currentPassword) {
        return res.status(400).json({ error: 'Enter your current password to change your email.' })
      }
      if (!(await user.comparePassword(currentPassword))) {
        return res.status(401).json({ error: 'Current password is incorrect.' })
      }
      user.email = newEmail
    }

    if (name?.trim())         user.name         = name.trim()
    if (phone !== undefined)  user.phone        = phone.trim()
    if (businessName !== undefined) user.businessName = businessName.trim()

    await user.save()
    res.json({ user })
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.email) {
      return res.status(409).json({ error: 'That email is already in use by another account.' })
    }
    console.error('[profile patch]', err)
    res.status(500).json({ error: 'Server error.' })
  }
})

// ── PATCH /api/auth/password ─────────────────────────────────────────────────
router.patch('/password', auth, passwordLimiter, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {}
  if (!isString(currentPassword) || !currentPassword) {
    return res.status(400).json({ error: 'Both currentPassword and newPassword are required.' })
  }
  const pwErr = passwordProblem(newPassword, 'New password')
  if (pwErr) return res.status(400).json({ error: pwErr })

  try {
    const user = await User.findById(req.userId)
    if (!user) return res.status(404).json({ error: 'User not found.' })

    const valid = await user.comparePassword(currentPassword)
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect.' })

    user.hashedPassword = newPassword  // pre-save hook will re-hash
    // Revoke every existing session (including any stolen token) and hand the
    // caller a fresh token so this device stays signed in.
    user.tokenVersion = (user.tokenVersion ?? 0) + 1
    await user.save()
    res.json({ message: 'Password updated successfully.', token: signToken(user) })
  } catch (err) {
    console.error('[password patch]', err)
    res.status(500).json({ error: 'Server error.' })
  }
})

// ── DELETE /api/auth/account ─────────────────────────────────────────────────
// Permanently deletes the user's account and all associated data (clients, generations).
// Irreversible, so the current password is required.
router.delete('/account', auth, passwordLimiter, async (req, res) => {
  const { currentPassword } = req.body ?? {}
  if (!isString(currentPassword) || !currentPassword) {
    return res.status(400).json({ error: 'Enter your current password to delete your account.' })
  }
  try {
    const userId = req.userId
    const account = await User.findById(userId)
    if (!account) return res.status(404).json({ error: 'User not found.' })
    if (!(await account.comparePassword(currentPassword))) {
      return res.status(401).json({ error: 'Current password is incorrect.' })
    }

    // Cascade delete all user data
    const Client     = require('../models/Client')
    const Generation = require('../models/Generation')

    await Promise.all([
      Client.deleteMany({ userId }),
      Generation.deleteMany({ userId }),
    ])

    await User.findByIdAndDelete(userId)

    res.json({ message: 'Account and all associated data deleted successfully.' })
  } catch (err) {
    console.error('[delete account]', err)
    res.status(500).json({ error: 'Server error while deleting account.' })
  }
})

module.exports = router

