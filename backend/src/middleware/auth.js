const jwt  = require('jsonwebtoken')
const User = require('../models/User')

/**
 * Middleware: verifies the Authorization: Bearer <token> header.
 *
 * A valid signature is not enough: the user must still exist and the token's
 * version (`tv`) must match the user's current tokenVersion. That makes tokens
 * revocable: deleting the account or changing the password ends every older
 * session immediately instead of letting it live until the 7-day expiry.
 *
 * On success attaches req.userId (string) for downstream handlers.
 */
module.exports = async function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization']
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided.' })
  }

  const token = authHeader.slice(7)
  let decoded
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
  } catch {
    return res.status(401).json({ error: 'Token invalid or expired.' })
  }

  try {
    const user = await User.findById(decoded.userId).select('tokenVersion').lean()
    // Tokens issued before tokenVersion existed carry no `tv`; treat them as version 0.
    if (!user || (decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({ error: 'Token invalid or expired.' })
    }
  } catch (err) {
    // A malformed userId claim (CastError) is an invalid token; anything else is a server fault.
    if (err?.name === 'CastError') return res.status(401).json({ error: 'Token invalid or expired.' })
    return next(err)
  }

  req.userId = decoded.userId
  next()
}
