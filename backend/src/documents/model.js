/**
 * Turns parsed invoice / contract data into a format-neutral document model.
 * The PDF and Word renderers draw any model the same way, so both document
 * types share one layout:
 *
 *   header (wordmark · type · number/title) → details panel → parties
 *   → blocks (headings, paragraphs, tables, totals, signatures) → footer
 *
 * Block types: heading, paragraphs, bullets, clauses, table, totals, signatures.
 */
const { money, date, percent, entityType, paymentDue, joinParts } = require('./format')
const { STATUS } = require('./theme')

const ITEM_COLUMNS = (first) => [
  { label: first, align: 'left' },
  { label: 'Qty',    align: 'right', width: 44 },
  { label: 'Rate',   align: 'right', width: 92 },
  { label: 'Amount', align: 'right', width: 100, strong: true },
]

/** Drop rows the user left completely blank; compute amounts. */
function lineItems(items) {
  return items
    .filter(it => it.desc.trim() || it.qty || it.rate)
    .map(it => ({ ...it, amount: it.qty * it.rate }))
}

/** Shorten text for one-line slots (footer, continuation header). */
const clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

const itemRows = (rows) => rows.map(it => [it.desc.trim() || '—', String(it.qty), money(it.rate), money(it.amount)])

function buildInvoice(d) {
  const rows = lineItems(d.items)
  const subtotal = rows.reduce((s, it) => s + it.amount, 0)
  const tax = (subtotal * d.taxRate) / 100
  const total = subtotal + tax
  const status = STATUS[d.status] || STATUS.pending
  const billedTo = d.toCompany.trim() || d.toName.trim()

  const totals = [{ label: 'Subtotal', value: money(subtotal) }]
  if (d.taxRate) totals.push({ label: `Tax (${percent(d.taxRate)})`, value: money(tax) })
  totals.push({ label: 'Total due', value: money(total), emphasis: true })

  const blocks = [
    { type: 'table', columns: ITEM_COLUMNS('Description'), rows: itemRows(rows), empty: 'No line items' },
    { type: 'totals', rows: totals },
  ]
  const notes = d.notes.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  if (notes.length) blocks.push({ type: 'heading', text: 'Notes' }, { type: 'paragraphs', items: notes })

  return {
    kind: 'invoice',
    title: `Invoice ${d.invoiceNumber}`,
    docLabel: 'Invoice',
    heading: d.invoiceNumber,
    headingStyle: 'number',
    footerLabel: `Invoice ${d.invoiceNumber}`,
    filename: `${d.invoiceNumber}-${billedTo || 'invoice'}`,
    meta: [
      { label: 'Issue date', value: date(d.dateIssued) || '—' },
      { label: 'Due date',   value: date(d.dateDue) || '—' },
      { label: 'Status',     value: status.label, dot: status.color },
      { label: 'Amount due', value: money(total), strong: true },
    ],
    parties: [
      {
        label: 'Billed by',
        name: d.fromName.trim() || '—',
        lines: [d.fromEmail, d.fromStreet, joinParts([d.fromCity, d.fromZip])],
      },
      {
        label: 'Billed to',
        name: billedTo || '—',
        lines: [
          d.toCompany.trim() && d.toName.trim() !== d.toCompany.trim() ? d.toName : '',
          d.toEmail, d.toPhone, d.toStreet, joinParts([d.toCity, d.toZip]),
        ],
      },
    ].map(p => ({ ...p, lines: p.lines.map(l => String(l ?? '').trim()).filter(Boolean) })),
    blocks,
  }
}

function buildContract(d) {
  const rows = lineItems(d.items)
  const total = rows.reduce((s, it) => s + it.amount, 0)
  const depositAmt = (total * d.deposit) / 100
  const balance = total - depositAmt
  const freelancer = d.freelancerName.trim()
  const client = d.businessName.trim() || d.clientName.trim()
  const effective = date(d.effectiveDate)

  const intro =
    `This ${d.contractTitle} (the "Agreement") is made between ${freelancer || 'the freelancer'} (the "Freelancer") ` +
    `and ${client || 'the client'} (the "Client")${effective ? `, effective ${effective}` : ''}. ` +
    'The Freelancer agrees to provide the services listed below on the terms set out in this Agreement.'

  const payment = [`Payment is due ${paymentDue(d.dueDate)}.`]
  if (d.deposit > 0) payment.push(`A deposit of ${percent(d.deposit)} (${money(depositAmt)}) is due before work begins.`)
  if (d.deposit < 100) {
    const what = d.deposit > 0 ? `The remaining balance of ${money(balance)}` : `The full amount of ${money(total)}`
    payment.push(d.milestones
      ? `${what} is billed in milestones as the work is delivered.`
      : `${what} is due on completion of the work.`)
  }

  const clauses = []
  if (d.lateFee) clauses.push({ lead: 'Late payment.', text: 'Amounts not paid by the due date accrue a late fee of 1.5% per month on the outstanding balance.' })
  if (d.ipTransfer) clauses.push({ lead: 'Intellectual property.', text: 'On receipt of full payment, all rights to the deliverables transfer to the Client. Until then, the Freelancer retains all rights.' })
  if (d.portfolio) clauses.push({ lead: 'Portfolio rights.', text: 'The Freelancer may display the completed work in their portfolio and promotional materials.' })
  clauses.push({ lead: 'Termination.', text: "Either party may end this Agreement with 14 days' written notice. Work completed up to that date will be invoiced at the agreed rates." })

  const totals = []
  if (d.deposit > 0) totals.push({ label: `Deposit (${percent(d.deposit)})`, value: money(depositAmt) })
  if (d.deposit > 0 && d.deposit < 100) totals.push({ label: 'Balance', value: money(balance) })
  totals.push({ label: 'Project total', value: money(total), emphasis: true })

  return {
    kind: 'contract',
    title: d.contractTitle,
    docLabel: 'Contract',
    heading: d.contractTitle,
    headingStyle: 'title',
    footerLabel: clip(client ? `${d.contractTitle} · ${client}` : d.contractTitle, 45),
    filename: `Contract-${d.clientName.trim() || d.businessName.trim() || 'client'}`,
    meta: [
      { label: 'Effective date', value: effective || '—' },
      { label: 'Payment terms',  value: d.dueDate.trim() || 'Net 30' },
      { label: 'Deposit',        value: percent(d.deposit) },
      { label: 'Project total',  value: money(total), strong: true },
    ],
    parties: [
      { label: 'Freelancer', name: freelancer || '—', lines: [d.freelancerEmail] },
      {
        label: 'Client',
        name: client || '—',
        lines: [
          d.businessName.trim() && d.clientName.trim() !== d.businessName.trim() ? d.clientName : '',
          d.clientEmail, d.clientPhone, entityType(d.businessType),
        ],
      },
    ].map(p => ({ ...p, lines: p.lines.map(l => String(l ?? '').trim()).filter(Boolean) })),
    blocks: [
      { type: 'paragraphs', items: [intro] },
      { type: 'heading', text: 'Scope of work' },
      { type: 'table', columns: ITEM_COLUMNS('Deliverable'), rows: itemRows(rows), empty: 'No deliverables listed' },
      { type: 'totals', rows: totals },
      { type: 'heading', text: 'Payment terms' },
      { type: 'bullets', items: payment },
      { type: 'heading', text: 'Terms & conditions' },
      { type: 'clauses', items: clauses },
      { type: 'heading', text: 'Signatures' },
      { type: 'signatures', parties: [
        { role: 'Freelancer', name: freelancer },
        { role: 'Client', name: d.clientName.trim() || client, org: d.businessName.trim() && d.clientName.trim() ? d.businessName.trim() : '' },
      ] },
    ],
  }
}

module.exports = { buildInvoice, buildContract }
