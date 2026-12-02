// ─────────────────────────────────────────────────────────────────────────────
// The one status vocabulary used across the app (mirrors backend/src/utils/statuses.js).
//
//   invoices:  pending → paid | overdue
//   contracts: draft → sent → signed, or expired
//
// Statuses are stored lowercase. Older records may hold values from the
// previous vocabularies; normalizeStatus() maps them so every screen agrees.
// ─────────────────────────────────────────────────────────────────────────────

export const STATUS_OPTIONS = {
  invoice:  ['pending', 'paid', 'overdue'],
  contract: ['draft', 'sent', 'signed', 'expired'],
}

export const DEFAULT_STATUS = { invoice: 'pending', contract: 'draft' }

// Earlier screens stored contracts as pending/active/paid and offered "draft" for invoices.
const LEGACY = {
  invoice:  { draft: 'pending' },
  contract: { pending: 'draft', active: 'sent', paid: 'signed' },
}

/** kind: 'invoice' | 'contract'. Returns a status from STATUS_OPTIONS[kind]. */
export function normalizeStatus(kind, status) {
  const s = String(status || '').trim().toLowerCase()
  if (STATUS_OPTIONS[kind].includes(s)) return s
  return LEGACY[kind][s] || DEFAULT_STATUS[kind]
}

// Pill, text and dot classes for each status (same look on every screen).
export const STATUS_STYLES = {
  pending: { label: 'Pending', pill: 'bg-amber-500/15 text-amber-400 border border-amber-500/25',       text: 'text-amber-400',   dot: 'bg-amber-400' },
  paid:    { label: 'Paid',    pill: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25', text: 'text-emerald-400', dot: 'bg-emerald-400' },
  overdue: { label: 'Overdue', pill: 'bg-red-500/15 text-red-400 border border-red-500/25',             text: 'text-red-400',     dot: 'bg-red-400' },
  draft:   { label: 'Draft',   pill: 'bg-[#2a2a2a] text-[#a3a3a3] border border-[#3a3a3a]',              text: 'text-[#a3a3a3]',   dot: 'bg-[#a3a3a3]' },
  sent:    { label: 'Sent',    pill: 'bg-sky-500/15 text-sky-400 border border-sky-500/25',             text: 'text-sky-400',     dot: 'bg-sky-400' },
  signed:  { label: 'Signed',  pill: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25', text: 'text-emerald-400', dot: 'bg-emerald-400' },
  expired: { label: 'Expired', pill: 'bg-rose-500/10 text-rose-300 border border-rose-500/20',          text: 'text-rose-300',    dot: 'bg-rose-300' },
}
