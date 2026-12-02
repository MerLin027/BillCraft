/**
 * The one status vocabulary (mirrors frontend/src/constants/statuses.js).
 *
 *   Invoice:  pending → paid | overdue
 *   Contract: draft → sent → signed, or expired
 *
 * Stored lowercase. Values from the earlier vocabularies (contracts saved as
 * pending/active/paid, invoices offered "draft") are still accepted and mapped,
 * so older clients and records keep working; scripts/migrate-statuses.js
 * rewrites old records once.
 */
const STATUS_OPTIONS = {
  Invoice:  ['pending', 'paid', 'overdue'],
  Contract: ['draft', 'sent', 'signed', 'expired'],
}
const DEFAULT_STATUS = { Invoice: 'pending', Contract: 'draft' }
const LEGACY = {
  Invoice:  { draft: 'pending' },
  Contract: { pending: 'draft', active: 'sent', paid: 'signed' },
}

const clean = (s) => (typeof s === 'string' ? s.trim().toLowerCase() : '')

/** True when `status` is valid (or a known older value) for this document type. */
function isAcceptedStatus(type, status) {
  const s = clean(status)
  return Boolean(STATUS_OPTIONS[type]?.includes(s) || LEGACY[type]?.[s])
}

/** Canonical status for this type; unknown or missing values become the default. */
function normalizeStatus(type, status) {
  const s = clean(status)
  if (STATUS_OPTIONS[type]?.includes(s)) return s
  return LEGACY[type]?.[s] || DEFAULT_STATUS[type]
}

module.exports = { STATUS_OPTIONS, DEFAULT_STATUS, isAcceptedStatus, normalizeStatus }
