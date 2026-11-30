require('dotenv').config()
const express    = require('express')
const cors       = require('cors')
const mongoose   = require('mongoose')

// ── Route imports ────────────────────────────────────────────────────────────
const invoiceRoutes      = require('./routes/invoices')
const contractRoutes     = require('./routes/contracts')
const invoiceWordRoutes  = require('./routes/invoiceWord')
const contractWordRoutes = require('./routes/contractWord')
const authRoutes         = require('./routes/auth')
const clientRoutes       = require('./routes/clients')
const generationRoutes   = require('./routes/generations')

// ── App setup ────────────────────────────────────────────────────────────────
const app  = express()
const PORT = process.env.PORT || 4000

// Behind Render's load balancer every request arrives from the proxy's address.
// Trusting one proxy hop makes req.ip the real client IP (from X-Forwarded-For),
// so the auth rate limiter counts each user separately instead of all users as one.
// Override with TRUST_PROXY=<hops> if the deployment has a different number of proxies.
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? (process.env.NODE_ENV === 'production' ? 1 : 0)))

// ── CORS ─────────────────────────────────────────────────────────────────────
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : []

app.use(cors({
  origin(origin, callback) {
    // Production: Strictly enforce allowed origins
    if (process.env.NODE_ENV === 'production') {
      if (allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      return callback(corsRejection())
    }

    // Development: Allow requests with no origin (Postman), localhost, loopback
    if (!origin) return callback(null, true)
    const isLocalhost = /^http:\/\/localhost:\d+$/.test(origin)
    const isLoopback  = /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
    if (isLocalhost || isLoopback || allowedOrigins.includes(origin)) {
      return callback(null, true)
    }
    return callback(corsRejection())
  },
}))

// A rejected origin is the caller's problem (403), not a server failure (500).
function corsRejection() {
  const err = new Error('Origin not allowed.')
  err.status = 403
  return err
}

app.use(express.json())

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) =>
  res.json({ status: 'BillCraft backend running', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' })
)

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',        authRoutes)
app.use('/api/clients',     clientRoutes)
app.use('/api/generations', generationRoutes)

// PDF + Word document generation routes (stateless — no auth required)
app.use('/api/invoices',    invoiceRoutes)
app.use('/api/invoices',    invoiceWordRoutes)
app.use('/api/contracts',   contractRoutes)
app.use('/api/contracts',   contractWordRoutes)

// ── 404 fallback ─────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }))

// ── Error handler ────────────────────────────────────────────────────────────
// Errors raised before a route runs (CORS rejection, malformed JSON body) carry
// their own 4xx status; anything without one is a genuine 500.
app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500
  if (status >= 500) console.error('[unhandled]', err)
  res.status(status).json({ error: status >= 500 ? 'Server error.' : err.message })
})

// ── MongoDB connection → then start server ────────────────────────────────────
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('✅  MongoDB connected')
    app.listen(PORT, () => {
      console.log(`🚀  BillCraft backend → http://localhost:${PORT}`)
    })
  })
  .catch(err => {
    console.error('❌  MongoDB connection failed:', err.message)
    process.exit(1)
  })
