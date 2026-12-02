// Live preview of the generated contract, styled like the PDF/Word file
// (light page, Manrope, Pacifico wordmark, brand green).
// The wording and totals mirror backend/src/documents/model.js (buildContract):
// keep the two in sync when either changes.

const INK = '#0a0a0a', TEXT = '#262626', MUTED = '#6b7280', LINE = '#e5e7eb'
const ACCENT = '#22c55e', ACCENT_TEXT = '#15803d', SURFACE = '#f7f8f7', SOFT = '#f0fdf4'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ENTITY_TYPES = {
  corporation: 'Corporation', llc: 'LLC', sole_proprietorship: 'Sole Proprietorship',
  non_profit: 'Non-Profit', partnership: 'Partnership',
}

const money = (n) => {
  const v = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
const percent = (n) => `${Number((Number(n) || 0).toFixed(2))}%`
const formatDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim())
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : String(s || '').trim()
}
const paymentDue = (s) => {
  const v = String(s || '').trim()
  const net = /^net\s*(\d+)$/i.exec(v)
  if (net) return `within ${net[1]} days of each invoice`
  if (/^due on receipt$/i.test(v)) return 'on receipt of each invoice'
  return v ? `as follows: ${v}` : 'within 30 days of each invoice'
}

const Label = ({ children, color = MUTED }) => (
  <p className="uppercase font-semibold" style={{ fontSize: 7.5, letterSpacing: 1, color }}>{children}</p>
)
const Heading = ({ children }) => (
  <p className="uppercase font-semibold mt-6 mb-2" style={{ fontSize: 7.5, letterSpacing: 1.2, color: ACCENT_TEXT }}>{children}</p>
)

export default function ContractPreview({ data }) {
  const d = data
  const rows = d.items
    .map(it => ({ desc: String(it.desc || '').trim(), qty: Math.max(0, Math.trunc(Number(it.qty) || 0)), rate: Number(it.rate) || 0 }))
    .filter(it => it.desc || it.qty || it.rate)
    .map(it => ({ ...it, amount: it.qty * it.rate }))
  const deposit = Math.min(100, Math.max(0, Number(d.deposit) || 0))
  const total = rows.reduce((s, it) => s + it.amount, 0)
  const depositAmt = (total * deposit) / 100
  const balance = total - depositAmt
  const title = d.contractTitle.trim() || 'Freelance Service Agreement'
  const freelancer = d.freelancerName.trim()
  const client = d.businessName.trim() || d.clientName.trim()
  const effective = formatDate(d.effectiveDate)
  const clientLines = [
    d.businessName.trim() && d.clientName.trim() !== d.businessName.trim() ? d.clientName : '',
    d.clientEmail, d.clientPhone, ENTITY_TYPES[d.businessType] || d.businessType,
  ].map(s => String(s || '').trim()).filter(Boolean)

  const payment = [`Payment is due ${paymentDue(d.dueDate)}.`]
  if (deposit > 0) payment.push(`A deposit of ${percent(deposit)} (${money(depositAmt)}) is due before work begins.`)
  if (deposit < 100) {
    const what = deposit > 0 ? `The remaining balance of ${money(balance)}` : `The full amount of ${money(total)}`
    payment.push(d.milestones ? `${what} is billed in milestones as the work is delivered.` : `${what} is due on completion of the work.`)
  }
  const clauses = []
  if (d.lateFee) clauses.push(['Late payment.', 'Amounts not paid by the due date accrue a late fee of 1.5% per month on the outstanding balance.'])
  if (d.ipTransfer) clauses.push(['Intellectual property.', 'On receipt of full payment, all rights to the deliverables transfer to the Client. Until then, the Freelancer retains all rights.'])
  if (d.portfolio) clauses.push(['Portfolio rights.', 'The Freelancer may display the completed work in their portfolio and promotional materials.'])
  clauses.push(['Termination.', "Either party may end this Agreement with 14 days' written notice. Work completed up to that date will be invoiced at the agreed rates."])

  const totals = []
  if (deposit > 0) totals.push([`Deposit (${percent(deposit)})`, money(depositAmt)])
  if (deposit > 0 && deposit < 100) totals.push(['Balance', money(balance)])

  return (
    <div
      className="max-w-[595px] w-full min-h-[842px] h-min px-10 py-9 flex flex-col relative shrink-0 rounded-sm"
      style={{ background: '#ffffff', color: TEXT, fontSize: 9.5, lineHeight: 1.6, boxShadow: '0 10px 30px -10px rgba(0,0,0,.6)' }}
    >
      {/* Header */}
      <div className="flex justify-between items-start gap-6">
        <span className="font-logo leading-none" style={{ fontSize: 28, color: ACCENT }}>BillCraft</span>
        <div className="text-right">
          <Label>Contract</Label>
          <p className="font-semibold mt-1" style={{ fontSize: 15, lineHeight: 1.25, color: INK }}>{title}</p>
        </div>
      </div>
      <div className="mt-4 mb-6" style={{ height: 2, background: ACCENT }} />

      {/* Details panel */}
      <div className="grid grid-cols-4 gap-4 rounded-md px-3.5 py-3.5" style={{ background: SURFACE }}>
        {[['Effective date', effective || '—'], ['Payment terms', d.dueDate.trim() || 'Net 30'], ['Deposit', percent(deposit)], ['Project total', money(total)]]
          .map(([label, value], i) => (
            <div key={label}>
              <Label>{label}</Label>
              <p className={i === 3 ? 'font-semibold mt-1.5' : 'font-medium mt-1.5'} style={{ fontSize: 10.5, color: INK }}>{value}</p>
            </div>
          ))}
      </div>

      {/* Parties */}
      <div className="grid grid-cols-2 gap-8 mt-6">
        {[['Freelancer', freelancer || '—', [d.freelancerEmail.trim()].filter(Boolean)], ['Client', client || '—', clientLines]].map(([label, name, lines]) => (
          <div key={label} className="min-w-0">
            <Label color={ACCENT_TEXT}>{label}</Label>
            <p className="font-semibold mt-1 break-words" style={{ fontSize: 11.5, color: INK }}>{name}</p>
            {lines.map((l, i) => <p key={i} className="break-words" style={{ color: MUTED }}>{l}</p>)}
          </div>
        ))}
      </div>

      <p className="mt-6">
        This {title} (the &quot;Agreement&quot;) is made between {freelancer || 'the freelancer'} (the &quot;Freelancer&quot;) and{' '}
        {client || 'the client'} (the &quot;Client&quot;){effective ? `, effective ${effective}` : ''}. The Freelancer agrees to provide the
        services listed below on the terms set out in this Agreement.
      </p>

      {/* Scope of work */}
      <Heading>Scope of work</Heading>
      <table className="w-full text-left border-collapse">
        <thead>
          <tr style={{ borderBottom: '1px solid #d1d5db', color: MUTED, fontSize: 7.5, letterSpacing: 0.8 }} className="uppercase">
            <th className="py-2 pr-2 font-semibold">Deliverable</th>
            <th className="py-2 px-2 font-semibold text-right">Qty</th>
            <th className="py-2 px-2 font-semibold text-right">Rate</th>
            <th className="py-2 pl-2 font-semibold text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((it, i) => (
            <tr key={i} style={{ borderBottom: `1px solid ${LINE}` }}>
              <td className="py-2 pr-2 break-words" style={{ color: INK }}>{it.desc || '—'}</td>
              <td className="py-2 px-2 text-right">{it.qty}</td>
              <td className="py-2 px-2 text-right">{money(it.rate)}</td>
              <td className="py-2 pl-2 text-right font-semibold" style={{ color: INK }}>{money(it.amount)}</td>
            </tr>
          )) : (
            <tr style={{ borderBottom: `1px solid ${LINE}` }}><td colSpan={4} className="py-2" style={{ color: '#9ca3af' }}>No deliverables listed</td></tr>
          )}
        </tbody>
      </table>

      {/* Totals */}
      <div className="ml-auto mt-3 w-[240px]">
        {totals.map(([label, value]) => (
          <div key={label} className="flex justify-between px-3 py-1">
            <span style={{ color: MUTED }}>{label}</span><span className="font-medium" style={{ color: INK }}>{value}</span>
          </div>
        ))}
        <div className="flex justify-between items-center rounded-md px-3 py-2.5 mt-1.5" style={{ background: SOFT }}>
          <span className="font-semibold" style={{ color: ACCENT_TEXT }}>Project total</span>
          <span className="font-semibold" style={{ fontSize: 15, color: INK }}>{money(total)}</span>
        </div>
      </div>

      <Heading>Payment terms</Heading>
      <ul className="flex flex-col gap-1">
        {payment.map((t, i) => (
          <li key={i} className="flex gap-2.5"><span aria-hidden="true" className="mt-[7px] size-[4px] rounded-full shrink-0" style={{ background: ACCENT }} />{t}</li>
        ))}
      </ul>

      <Heading>Terms &amp; conditions</Heading>
      <ol className="flex flex-col gap-1.5">
        {clauses.map(([lead, text], i) => (
          <li key={lead} className="flex gap-2">
            <span className="font-semibold w-3 shrink-0" style={{ color: INK }}>{i + 1}.</span>
            <span><span className="font-semibold" style={{ color: INK }}>{lead}</span> {text}</span>
          </li>
        ))}
      </ol>

      <Heading>Signatures</Heading>
      <div className="grid grid-cols-2 gap-8">
        {[['Freelancer', freelancer], ['Client', d.clientName.trim() || client]].map(([role, name]) => (
          <div key={role}>
            <Label>{role}</Label>
            <div className="flex gap-3 mt-9">
              <div className="flex-[2] pt-1.5 font-semibold" style={{ borderTop: '1px solid #d1d5db', color: INK }}>{name || ' '}</div>
              <div className="flex-1 pt-1.5" style={{ borderTop: '1px solid #d1d5db', color: MUTED, fontSize: 8.5 }}>Date</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
