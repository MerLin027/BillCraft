import { useState, useRef, useEffect } from 'react'
import Sidebar from '../components/Sidebar'
import { useApp } from '../context/useApp'
import Checkbox from '../components/Checkbox'
import ContractPreview from '../components/ContractPreview'
import { DEFAULT_STATUS } from '../constants/statuses'
import { ENTITY_TYPE_OPTIONS } from '../constants/entityTypes'
import { downloadDocument, documentPayload } from '../services/documents'


const inputClass =
  'w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-[#22c55e] focus:border-transparent outline-none transition placeholder:text-slate-600 text-sm'

// ── Fully-themed custom select (native <select> can't be reliably dark-styled) ─
function CustomSelect({ value, onChange, options, placeholder = 'Select...' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const selectedLabel = options.find(o => o.value === value)?.label ?? ''

  useEffect(() => {
    if (!open) return
    function handler(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={`${inputClass} flex items-center justify-between gap-2 cursor-pointer`}
      >
        <span className={value ? 'text-white' : 'text-slate-600'}>
          {value ? selectedLabel : placeholder}
        </span>
        <span aria-hidden="true" className="material-symbols-outlined text-slate-500 text-base shrink-0"
          style={{ fontSize: '18px' }}>
          {open ? 'expand_less' : 'expand_more'}
        </span>
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 w-full z-50 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg shadow-xl overflow-hidden">
          {options.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false) }}
              className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-[#22c55e]/10 hover:text-[#22c55e] ${
                opt.value === value ? 'bg-[#22c55e]/5 text-[#22c55e]' : 'text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const sectionLabel = (icon, text) => (
  <div className="flex items-center gap-2 text-[#22c55e] font-bold uppercase text-xs tracking-wider">
    <span aria-hidden="true" className="material-symbols-outlined text-lg">{icon}</span>
    {text}
  </div>
)

const blankItem = () => ({ desc: '', rate: '', qty: 1 })

// `initial` is the saved contract (generation) when editing, or null for a new one.
export default function ContractBuilderEditor({ onBack, initial = null }) {
  const { addGeneration, updateGeneration, clients, user } = useApp()
  const saved = initial?.downloadPayload || {}
  const isEdit = Boolean(initial)
  // Client search draws from the user's saved clients
  const allClients = clients.map(c => ({
    name: c.name || '', email: c.email || '',
    businessName: c.business || c.name || '',
    phone: c.phone || '',
  }))

  // The saved record this editor writes to (null until the first save).
  const [recordId, setRecordId] = useState(initial?._id ?? null)
  // Which action is running ('save' | 'pdf' | 'word'); the ref blocks double-clicks.
  const [busy, setBusy] = useState(null)
  const busyRef = useRef(false)
  const [contractError, setContractError] = useState('')
  const [savedToast, setSavedToast] = useState(false)

  // Agreement
  const [contractTitle,   setContractTitle]   = useState(saved.contractTitle ?? 'Freelance Service Agreement')
  // Freelancer (new contracts start from the profile)
  const [freelancerName,  setFreelancerName]  = useState(saved.freelancerName  ?? (isEdit ? '' : user?.name || ''))
  const [freelancerEmail, setFreelancerEmail] = useState(saved.freelancerEmail ?? (isEdit ? '' : user?.email || ''))
  const [effectiveDate,   setEffectiveDate]   = useState(saved.effectiveDate ?? '')

  // Client (the search box only finds saved clients; picking one fills the fields)
  const [clientSearch,   setClientSearch]   = useState('')
  const [showDropdown,   setShowDropdown]   = useState(false)
  const [clientName,     setClientName]     = useState(saved.clientName ?? '')
  const [businessName,   setBusinessName]   = useState(saved.businessName ?? '')
  const [clientEmail,    setClientEmail]    = useState(saved.clientEmail ?? '')
  const [clientPhone,    setClientPhone]    = useState(saved.clientPhone ?? '')
  const [businessType,   setBusinessType]   = useState(saved.businessType ?? '')
  const searchRef = useRef(null)

  // Scope items
  const [items, setItems] = useState(() =>
    Array.isArray(saved.items) && saved.items.length
      ? saved.items.map(it => ({ desc: it.desc ?? '', rate: it.rate ?? '', qty: it.qty ?? 1 }))
      : [blankItem()])

  function updateItem(i, field, val) {
    setItems(prev => prev.map((it, idx) => idx === i ? { ...it, [field]: val } : it))
  }
  function addItem()    { setItems(prev => [...prev, blankItem()]) }
  function removeItem(i){ setItems(prev => prev.filter((_, idx) => idx !== i)) }

  const total = items.reduce((sum, it) => sum + (parseFloat(it.rate) || 0) * (parseInt(it.qty) || 0), 0)

  // Payment
  const [deposit,     setDeposit]     = useState(saved.deposit ?? 50)
  const [dueDate,     setDueDate]     = useState(saved.dueDate ?? 'Net 30')
  const [milestones,  setMilestones]  = useState(saved.milestones ?? false)

  // Clauses
  const [lateFee,     setLateFee]     = useState(saved.lateFee ?? true)
  const [ipTransfer,  setIpTransfer]  = useState(saved.ipTransfer ?? true)
  const [portfolio,   setPortfolio]   = useState(saved.portfolio ?? false)

  // Preview panel
  const [previewOpen, setPreviewOpen] = useState(true)

  // Close dropdown on outside click
  useEffect(() => {
    function handler(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowDropdown(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Fills the client fields from a saved client. The client's industry is not a
  // legal entity type, so Business Type is left for the user to choose.
  function selectClient(c) {
    setClientName(c.name)
    setBusinessName(c.businessName)
    setClientEmail(c.email)
    setClientPhone(c.phone)
    setClientSearch('')
    setShowDropdown(false)
  }

  function buildContractPayload() {
    return {
      contractTitle,
      freelancerName,
      freelancerEmail,
      effectiveDate,
      clientName,
      businessName,
      clientEmail,
      clientPhone,
      businessType,
      items,
      deposit,
      dueDate,
      milestones,
      lateFee,
      ipTransfer,
      portfolio,
    }
  }

  // Saves the contract: the first call creates the record, later calls update
  // the same record (so downloads never create duplicates).
  async function saveContract() {
    const data = {
      title: businessName.trim() || clientName.trim() || 'Untitled Contract',
      subtitle: businessType || 'Service Agreement',
      typeIcon: 'gavel',
      amount: fmtMoney(total),
      downloadKind: 'contract',
      downloadPayload: buildContractPayload(),
    }
    const result = recordId
      ? await updateGeneration(recordId, data)
      : await addGeneration({ ...data, type: 'Contract', status: DEFAULT_STATUS.contract })
    if (!result.ok) {
      setContractError(
        result.isNetworkError
          ? 'Server offline — the contract was not saved.'
          : result.error || 'Could not save the contract.'
      )
      return null
    }
    setRecordId(result.generation._id)
    return result.generation
  }

  // Runs one action at a time.
  async function runExclusive(kind, task) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(kind)
    try {
      await task()
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  function handleSaveDraft() {
    if (!clientName.trim() && !businessName.trim()) {
      setContractError('Enter the client before saving.')
      return
    }
    setContractError('')
    runExclusive('save', async () => {
      if (!(await saveContract())) return
      setSavedToast(true)
      setTimeout(() => setSavedToast(false), 2500)
    })
  }

  // Saves first, so every downloaded contract is also in My Generations.
  function handleDownload(format) {
    if (!freelancerName.trim() || !clientName.trim()) {
      setContractError('Freelancer name and client name are required.')
      return
    }
    if (items.some(it => (parseFloat(it.rate) || 0) < 0 || (parseInt(it.qty) || 0) < 0)) {
      setContractError("Rates and quantities can't be negative.")
      return
    }
    const dep = parseFloat(deposit) || 0
    if (dep < 0 || dep > 100) {
      setContractError('The deposit must be between 0 and 100%.')
      return
    }
    setContractError('')
    runExclusive(format, async () => {
      const generation = await saveContract()
      if (!generation) return
      try {
        await downloadDocument('contract', format, documentPayload(generation))
      } catch (err) {
        setContractError(`Saved, but the download failed: ${err.message}`)
      }
    })
  }

  const Toggle = ({ checked, onChange }) => (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" className="sr-only peer" checked={checked} onChange={e => onChange(e.target.checked)} />
      <div className="w-11 h-6 bg-[#0a0a0a] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition peer-checked:bg-[#22c55e]" />
    </label>
  )

  const fmtMoney = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2 })

  return (
    <div className="bg-[#0a0a0a] text-[#f5f5f5] font-display antialiased overflow-hidden flex h-screen w-full flex-row">

      <Sidebar active="contract-builder" />

      <div className="app-main flex-1 flex flex-col h-screen overflow-hidden">

        {/* Top bar */}
        <header className="px-8 pt-10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-6 bg-[#0a0a0a]/80 backdrop-blur-sm sticky top-0 z-20 shrink-0">
          <div className="flex flex-col gap-2">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-[#a3a3a3] hover:text-[#22c55e] transition-colors w-fit text-sm"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-base">arrow_back</span>
              <span>Contracts</span>
            </button>
            <h1 className="text-3xl font-bold tracking-tight text-[#f5f5f5]">{isEdit ? 'Edit Contract' : 'New Contract'}</h1>
            <span className="text-slate-400 text-sm">
              {isEdit ? 'Changes update this contract in My Generations.' : 'Draft your agreement and preview it live.'}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setPreviewOpen(p => !p)}
              title={previewOpen ? 'Hide preview' : 'Show preview'}
              className="hidden xl:flex items-center gap-1.5 rounded-lg h-9 px-3 border border-[#2a2a2a] text-[#a3a3a3] hover:text-white hover:border-[#3a3a3a] text-sm font-medium transition-colors bg-transparent"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-lg">{previewOpen ? 'visibility_off' : 'visibility'}</span>
              <span className="text-xs">{previewOpen ? 'Hide Preview' : 'Show Preview'}</span>
            </button>
            <button
              className="flex items-center justify-center rounded-lg h-9 px-5 bg-[#22c55e] text-[#0a0a0a] text-sm font-bold hover:bg-green-400 transition-colors shadow-lg shadow-[#22c55e]/20"
              onClick={handleSaveDraft}
              disabled={busy !== null}
            >
              {busy === 'save' ? 'Saving…' : 'Save'}
            </button>
          </div>
        </header>
        {savedToast && (
          <div className="mx-8 mt-0 mb-2 flex items-center gap-2 bg-[#22c55e]/10 border border-[#22c55e]/30 rounded-lg px-4 py-2.5">
            <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-[#22c55e]">check_circle</span>
            <p className="text-xs text-[#22c55e] font-medium">Contract draft saved in My Generations.</p>
          </div>
        )}

        {/* Body */}
        <main className="flex flex-1 overflow-hidden">

          {/* ── Left: Form ── */}
          <section className="flex-1 flex flex-col overflow-hidden border-r border-[#2a2a2a] bg-[#0a0a0a]">

            {/* Scrollable form area */}
            <div className="flex-1 overflow-y-auto no-scrollbar">
              <div className="max-w-3xl mx-auto px-6 pt-6 pb-8 flex flex-col gap-5">

                {/* ── Parties Involved ── */}
                <div className="bg-[#111111] rounded-xl border border-[#2a2a2a] overflow-visible">
                  <div className="flex items-center gap-2 px-5 py-3.5 border-b border-[#2a2a2a]">
                    {sectionLabel('badge', 'Parties Involved')}
                  </div>
                  <div className="flex flex-col gap-1.5 px-5 pt-5">
                    <label htmlFor="ct-title" className="text-xs font-medium text-slate-400">Contract Title</label>
                    <input id="ct-title" className={inputClass} maxLength={120} placeholder="Freelance Service Agreement" value={contractTitle} onChange={e => setContractTitle(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#2a2a2a]">

                    {/* Freelancer column */}
                    <div className="flex flex-col gap-4 p-5">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Freelancer</p>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-freelancer-name" className="text-xs font-medium text-slate-400">Name / Entity</label>
                        <input id="ct-freelancer-name" className={inputClass} placeholder="e.g. Jane Doe Designs" value={freelancerName} onChange={e => setFreelancerName(e.target.value)} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-freelancer-email" className="text-xs font-medium text-slate-400">Email</label>
                        <input id="ct-freelancer-email" className={inputClass} type="email" value={freelancerEmail} onChange={e => setFreelancerEmail(e.target.value)} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-effective-date" className="text-xs font-medium text-slate-400">Effective Date</label>
                        <input id="ct-effective-date" className={inputClass + ' [color-scheme:dark]'} type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} />
                      </div>
                    </div>

                    {/* Client column */}
                    <div className="flex flex-col gap-4 p-5">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Client</p>

                      {/* Search with dropdown */}
                      <div className="flex flex-col gap-1.5 relative z-20" ref={searchRef}>
                        <label htmlFor="ct-client-search" className="text-xs font-medium text-slate-400">Find a saved client</label>
                        <div className="relative">
                          <input
                            id="ct-client-search"
                            className={inputClass}
                            placeholder="Search by name or email…"
                            type="text"
                            value={clientSearch}
                            onChange={e => { setClientSearch(e.target.value); setShowDropdown(true) }}
                            onFocus={() => setShowDropdown(true)}
                          />
                          <div className="absolute right-3 top-2.5 text-slate-500 pointer-events-none">
                            <span aria-hidden="true" className="material-symbols-outlined text-lg">search</span>
                          </div>
                          {showDropdown && (
                            <div className="absolute top-full left-0 w-full mt-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg shadow-xl z-50 max-h-48 overflow-y-auto">
                              <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-black/20 border-b border-[#2a2a2a] sticky top-0 backdrop-blur-sm">
                                Existing Clients
                              </div>
                              {(clientSearch.trim() ? allClients.filter(c => c.name.toLowerCase().includes(clientSearch.toLowerCase()) || c.email.toLowerCase().includes(clientSearch.toLowerCase())) : allClients).map((c, i) => (
                                <button
                                  key={i}
                                  className="w-full text-left px-4 py-3 hover:bg-[#252525] flex items-center justify-between group/item transition-colors border-b border-[#2a2a2a]/50 last:border-b-0"
                                  onMouseDown={() => selectClient(c)}
                                >
                                  <div className="flex flex-col gap-0.5">
                                    <span className="text-sm font-medium text-white group-hover/item:text-[#22c55e] transition-colors">{c.name}</span>
                                    <span className="text-xs text-slate-400">{c.email}</span>
                                  </div>
                                  <span aria-hidden="true" className="material-symbols-outlined text-[#22c55e] text-sm opacity-0 -translate-x-2 group-hover/item:opacity-100 group-hover/item:translate-x-0 transition duration-200">check_circle</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-client-name" className="text-xs font-medium text-slate-400">Contact Name</label>
                        <input id="ct-client-name" className={inputClass} placeholder="e.g. John Smith" value={clientName} onChange={e => setClientName(e.target.value)} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-business-name" className="text-xs font-medium text-slate-400">Business Name</label>
                        <input id="ct-business-name" className={inputClass} placeholder="e.g. Acme Corp" value={businessName} onChange={e => setBusinessName(e.target.value)} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-client-email" className="text-xs font-medium text-slate-400">Email</label>
                        <input id="ct-client-email" className={inputClass} type="email" placeholder="e.g. john@acme.com" value={clientEmail} onChange={e => setClientEmail(e.target.value)} />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="ct-client-phone" className="text-xs font-medium text-slate-400">Phone</label>
                          <input id="ct-client-phone" className={inputClass} type="tel" placeholder="+1 (555) 000-0000" value={clientPhone} onChange={e => setClientPhone(e.target.value)} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <span className="text-xs font-medium text-slate-400">Business Type</span>
                          <CustomSelect
                            value={businessType}
                            onChange={setBusinessType}
                            placeholder="Select..."
                            options={ENTITY_TYPE_OPTIONS}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ── Scope of Work ── */}
                <div className="bg-[#111111] rounded-xl border border-[#2a2a2a] overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a2a2a]">
                    {sectionLabel('list_alt', 'Scope of Work')}
                    <button onClick={addItem} className="text-xs font-bold text-[#22c55e] hover:text-green-400 flex items-center gap-1 transition-colors">
                      <span aria-hidden="true" className="material-symbols-outlined text-sm">add</span> Add Item
                    </button>
                  </div>
                  <table className="w-full text-left text-sm">
                    <thead className="text-slate-500 border-b border-[#2a2a2a] bg-[#0d0d0d]">
                      <tr>
                        <th className="px-5 py-2.5 font-medium text-xs uppercase tracking-wider">Description</th>
                        <th className="px-5 py-2.5 font-medium text-xs uppercase tracking-wider w-24">Rate</th>
                        <th className="px-5 py-2.5 font-medium text-xs uppercase tracking-wider w-16 text-center">Qty</th>
                        <th className="px-5 py-2.5 font-medium text-xs uppercase tracking-wider text-right w-28">Total</th>
                        <th className="px-3 py-2.5 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2a2a2a]">
                      {items.map((it, i) => (
                        <tr key={i} className="group hover:bg-[#0a0a0a]/60 transition-colors">
                          <td className="px-5 py-3">
                            <input
                              className="w-full bg-transparent border-none p-0 text-[#f5f5f5] focus:ring-0 outline-none placeholder:text-slate-600 text-sm"
                              placeholder="Item description"
                              type="text"
                              value={it.desc}
                              onChange={e => updateItem(i, 'desc', e.target.value)}
                            />
                          </td>
                          <td className="px-5 py-3">
                            <input
                              className="w-full bg-transparent border-none p-0 text-slate-300 focus:ring-0 outline-none text-right text-sm"
                              type="number"
                              min="0"
                              step="any"
                              aria-label={`Item ${i + 1} rate`}
                              value={it.rate}
                              onChange={e => updateItem(i, 'rate', e.target.value)}
                            />
                          </td>
                          <td className="px-5 py-3">
                            <input
                              className="w-full bg-transparent border-none p-0 text-slate-300 focus:ring-0 outline-none text-center text-sm"
                              type="number"
                              min="0"
                              step="1"
                              aria-label={`Item ${i + 1} quantity`}
                              value={it.qty}
                              onChange={e => updateItem(i, 'qty', e.target.value)}
                            />
                          </td>
                          <td className="px-5 py-3 text-right text-[#f5f5f5] font-medium text-sm">
                            {fmtMoney((parseFloat(it.rate) || 0) * (parseInt(it.qty) || 0))}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <button
                              onClick={() => removeItem(i)}
                              aria-label={`Remove line item ${i + 1}`}
                              className="text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity size-11 inline-flex items-center justify-center rounded"
                            >
                              <span aria-hidden="true" className="material-symbols-outlined text-base">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-[#2a2a2a] bg-[#0d0d0d]">
                      <tr>
                        <td className="px-5 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider" colSpan={3}>Total Project Value</td>
                        <td className="px-5 py-3 text-right font-bold text-[#22c55e] text-base">{fmtMoney(total)}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* ── Payment Terms ── */}
                <div className="bg-[#111111] rounded-xl border border-[#2a2a2a] overflow-hidden">
                  <div className="flex items-center gap-2 px-5 py-3.5 border-b border-[#2a2a2a]">
                    {sectionLabel('payments', 'Payment Terms')}
                  </div>
                  <div className="p-5 flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="ct-deposit" className="text-xs font-medium text-slate-400">Deposit Required (%)</label>
                        <div className="relative">
                          <input
                            id="ct-deposit"
                            className={inputClass}
                            type="number"
                            min="0"
                            max="100"
                            value={deposit}
                            onChange={e => setDeposit(e.target.value)}
                          />
                          <span className="absolute right-4 top-2.5 text-slate-500 text-sm pointer-events-none">%</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-slate-400">Payment Due Date</label>
                        <CustomSelect
                          value={dueDate}
                          onChange={setDueDate}
                          options={[
                            { value: 'Net 15', label: 'Net 15' },
                            { value: 'Net 30', label: 'Net 30' },
                            { value: 'Due on Receipt', label: 'Due on Receipt' },
                          ]}
                        />
                      </div>
                    </div>
                    <div className="h-px bg-[#2a2a2a]" />
                    <div className="pt-2">
                      <Checkbox
                        id="milestones"
                        checked={milestones}
                        onChange={setMilestones}
                        label="Split remaining balance into milestones"
                        labelClassName="text-slate-300"
                      />
                    </div>
                  </div>
                </div>

                {/* ── Optional Clauses ── */}
                <div className="bg-[#111111] rounded-xl border border-[#2a2a2a] overflow-hidden">
                  <div className="flex items-center gap-2 px-5 py-3.5 border-b border-[#2a2a2a]">
                    {sectionLabel('gavel', 'Optional Clauses')}
                  </div>
                  <div className="divide-y divide-[#2a2a2a]">
                    {[
                      { label: 'Late Payment Fee', desc: 'Include a 5% monthly fee for overdue invoices.', checked: lateFee, set: setLateFee },
                      { label: 'Intellectual Property Transfer', desc: 'Transfer copyright ownership upon full payment.', checked: ipTransfer, set: setIpTransfer },
                      { label: 'Portfolio Rights', desc: 'Retain right to display work in portfolio.', checked: portfolio, set: setPortfolio },
                    ].map(({ label, desc, checked, set }) => (
                      <div key={label} className="flex items-center justify-between px-5 py-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-sm font-semibold text-[#f5f5f5]">{label}</span>
                          <span className="text-xs text-slate-500">{desc}</span>
                        </div>
                        <Toggle checked={checked} onChange={set} />
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>

            {/* Bottom action bar — always visible, never scrolls away */}
            <div className="shrink-0 bg-[#111111] border-t border-[#2a2a2a] px-6 py-3.5 flex items-center justify-between">
              <span className="text-xs text-slate-500">{recordId ? 'Saved in My Generations' : 'Not saved yet'}</span>
              <div className="flex items-center gap-3">
                <button
                  className="flex items-center gap-2 rounded-lg h-9 px-4 border border-[#2a2a2a] text-[#f5f5f5] text-sm font-semibold bg-transparent hover:bg-white/5 transition-colors disabled:opacity-60"
                  onClick={() => handleDownload('word')}
                  disabled={busy !== null}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-base">description</span>
                  {busy === 'word' ? 'Generating…' : 'Word'}
                </button>
                {contractError && (
                  <span className="text-xs text-red-400">{contractError}</span>
                )}
                <button
                  className="flex items-center gap-2 rounded-lg h-9 px-5 bg-[#22c55e] text-[#0a0a0a] text-sm font-bold hover:bg-green-400 shadow-lg shadow-[#22c55e]/20 transition active:scale-95 disabled:opacity-60"
                  onClick={() => handleDownload('pdf')}
                  disabled={busy !== null}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-base">download</span>
                  {busy === 'pdf' ? 'Generating…' : 'Download PDF'}
                </button>
              </div>
            </div>

          </section>

          {/* ── Right: Live Preview ── */}
          <section
            className="hidden xl:flex overflow-hidden bg-[#0c1610] items-center justify-center relative transition-[width,padding] duration-300 ease-in-out"
            style={{ width: previewOpen ? '50%' : '0', padding: previewOpen ? '2rem' : '0' }}
          >
            <div className="absolute top-6 right-6 z-10 bg-[#111111]/80 backdrop-blur rounded-full px-4 py-2 border border-[#2a2a2a] flex items-center gap-2 shadow-none">
              <div className="size-2 rounded-full bg-[#22c55e] animate-pulse" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">Live Preview</span>
            </div>
            <div className="h-full w-full overflow-y-auto no-scrollbar flex justify-center">
              <ContractPreview data={buildContractPayload()} />
            </div>
          </section>

        </main>
      </div>
    </div>
  )
}
