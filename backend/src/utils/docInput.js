/**
 * Input validation for the public (unauthenticated) document-generation routes.
 *
 * These routes render whatever the caller sends, so every field is checked
 * *before* any rendering starts:
 *  - text fields must be strings or numbers (objects/arrays/null are rejected,
 *    which stops type-confusion crashes mid-render) and are length-capped;
 *  - `items` must be an array of at most MAX_ITEMS plain objects, which bounds
 *    the work (pages/table rows) a single anonymous request can cause.
 *
 * On any violation a DocInputError is thrown; callers answer 400.
 */

const MAX_ITEMS = 100
const MAX_TEXT = 500
const MAX_NOTES = 5000

class DocInputError extends Error {
  constructor(message) {
    super(message)
    this.status = 400
  }
}

function text(body, key, fallback = '', max = MAX_TEXT) {
  const v = body[key]
  if (v === undefined || v === null) return fallback
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  if (typeof v !== 'string') throw new DocInputError(`Field "${key}" must be text.`)
  if (v.length > max) throw new DocInputError(`Field "${key}" is too long (max ${max} characters).`)
  return v
}

function number(body, key, fallback = 0) {
  const v = body[key]
  if (v === undefined || v === null || v === '') return fallback
  const n = typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(v) : NaN)
  if (!Number.isFinite(n)) throw new DocInputError(`Field "${key}" must be a number.`)
  return n
}

function bool(body, key, fallback) {
  const v = body[key]
  if (v === undefined || v === null) return fallback
  if (typeof v !== 'boolean') throw new DocInputError(`Field "${key}" must be true or false.`)
  return v
}

function items(body) {
  const v = body.items
  if (v === undefined || v === null) return []
  if (!Array.isArray(v)) throw new DocInputError('Field "items" must be a list.')
  if (v.length > MAX_ITEMS) throw new DocInputError(`Too many line items (max ${MAX_ITEMS}).`)
  return v.map((it, i) => {
    if (!it || typeof it !== 'object' || Array.isArray(it)) {
      throw new DocInputError(`Line item ${i + 1} is invalid.`)
    }
    const desc = text(it, 'desc', '')
    const qty  = Math.max(0, Math.trunc(number(it, 'qty', 0)))
    const rate = number(it, 'rate', 0)
    return { desc, qty, rate }
  })
}

/** Body must be a JSON object (express.json leaves req.body undefined otherwise). */
function requireBody(req) {
  const b = req.body
  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    throw new DocInputError('Request body must be a JSON object.')
  }
  return b
}

/** Make a value safe for the Content-Disposition filename parameter. */
function safeFilename(base, ext) {
  const cleaned = String(base)
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[._]+/, '')
    .slice(0, 100)
  return `${cleaned || 'document'}.${ext}`
}

module.exports = { DocInputError, text, number, bool, items, requireBody, safeFilename, MAX_ITEMS, MAX_NOTES }
