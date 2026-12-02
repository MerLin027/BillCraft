/** Formatting shared by both document types and both output formats. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 1234.5 → "$1,234.50"; -5 → "-$5.00". */
function money(n) {
  const v = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${v < 0 ? '-' : ''}$${s}`
}

/** "2026-11-01" → "Nov 1, 2026". Anything else (free text) is returned trimmed. */
function date(v) {
  const s = String(v ?? '').trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (m) {
    const month = Number(m[2]), day = Number(m[3])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${MONTHS[month - 1]} ${day}, ${m[1]}`
  }
  return s
}

/** 10 → "10%", 7.5 → "7.5%". */
function percent(n) {
  return `${Number((Number.isFinite(n) ? n : 0).toFixed(2))}%`
}

const ENTITY_TYPES = {
  corporation: 'Corporation',
  llc: 'LLC',
  sole_proprietorship: 'Sole Proprietorship',
  non_profit: 'Non-Profit',
  partnership: 'Partnership',
}

/** Contract editor values ("llc") → display text ("LLC"); free text passes through. */
function entityType(v) {
  const s = String(v ?? '').trim()
  return ENTITY_TYPES[s.toLowerCase()] || s
}

/** "Net 30" → "within 30 days of each invoice"; "Due on Receipt" → "on receipt of each invoice". */
function paymentDue(v) {
  const s = String(v ?? '').trim()
  const net = /^net\s*(\d+)$/i.exec(s)
  if (net) return `within ${net[1]} days of each invoice`
  if (/^due on receipt$/i.test(s)) return 'on receipt of each invoice'
  return s ? `as follows: ${s}` : 'within 30 days of each invoice'
}

/** Join non-empty parts, e.g. city and ZIP. */
const joinParts = (parts, sep = ', ') => parts.map(p => String(p ?? '').trim()).filter(Boolean).join(sep)

module.exports = { money, date, percent, entityType, paymentDue, joinParts }
