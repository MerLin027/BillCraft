import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import Sidebar from '../components/Sidebar'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000'

const inputUnderline =
  'w-full bg-transparent border-0 border-b border-[#2a2a2a] focus:border-[#22c55e] px-0 py-2 text-[#f5f5f5] placeholder-[#888888] focus:ring-0 outline-none transition-colors text-sm'

export default function InvoiceGenerator() {
  const navigate = useNavigate()
  // F-8: added `generations` to fix crash; F-18: `addGeneration` now returns server response
  const { user, addGeneration, clients, generations } = useApp()

  // F-9 for invoice: only real API clients — no static demo data
  const allClients = clients.map(c => ({
    name:    c.name     || '',
    email:   c.email    || '',
    company: c.business || c.name || '',
    phone:   c.phone    || '',
    type:    c.industry || '',
    address: '', city: '', zip: '',
  }))

  // Invoice meta
  const [dateIssued, setDateIssued] = useState(new Date().toISOString().split('T')[0])
  const [dateDue,    setDateDue]    = useState('')
  const invoiceCount = generations.filter(g => g.type === 'Invoice').length
  const defaultInvoiceNum = 'INV-' + String(invoiceCount + 1).padStart(4, '0')
  const [invoiceNumber, setInvoiceNumber] = useState(defaultInvoiceNum)

  // Bill From
  const [fromName,   setFromName]   = useState('')
  const [fromEmail,  setFromEmail]  = useState('')
  const [fromStreet, setFromStreet] = useState('')
  const [fromCity,   setFromCity]   = useState('')
  const [fromZip,    setFromZip]    = useState('')

  // Bill To
  const [clientSearch, setClientSearch] = useState('')
  const [showDropdown, setShowDropdown] = useState(false)
  const [toName,       setToName]       = useState('')   // F-8: was missing — caused crash
  const [toCompany,    setToCompany]    = useState('')
  const [toPhone,      setToPhone]      = useState('')
  const [toType,       setToType]       = useState('')
  const [toStreet,     setToStreet]     = useState('')
  const [toCity,       setToCity]       = useState('')
  const [toZip,        setToZip]        = useState('')
  const searchRef = useRef(null)

  // Line items
  const [items, setItems] = useState([
    { desc: '', rate: '', qty: '' },
  ])

  // Notes & tax
  const [notes,   setNotes]   = useState('')
  const [taxRate, setTaxRate] = useState(10)

  // Computed totals
  const subtotal = items.reduce((s, it) => s + (parseFloat(it.rate) || 0) * (parseInt(it.qty) || 0), 0)
  const taxAmt   = (subtotal * (parseFloat(taxRate) || 0)) / 100
  const totalDue = subtotal + taxAmt
  const fmt = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2 })

  function updateItem(i, field, val) {
    setItems(prev => prev.map((it, idx) => idx === i ? { ...it, [field]: val } : it))
  }
  function removeItem(i) { setItems(prev => prev.filter((_, idx) => idx !== i)) }
  function addItem()     { setItems(prev => [...prev, { desc: '', rate: '', qty: '' }]) }

  // Validation
  const [invoiceErrors, setInvoiceErrors] = useState([])
  const [savedToast,    setSavedToast]    = useState(false)
  const [downloading,     setDownloading]   = useState(false)
  const [downloadingWord,  setDownloadingWord] = useState(false)

  function buildInvoicePayload() {
    return {
      invoiceNumber,
      dateIssued,
      dateDue,
      fromName,
      fromEmail,
      fromStreet,
      fromCity,
      fromZip,
      toName,
      toEmail: clientSearch,
      toCompany,
      toPhone,
      toStreet,
      toCity,
      toZip,
      items,
      taxRate,
      notes,
    }
  }

  function validateInvoice() {
    const errs = []
    if (!clientSearch.trim()) errs.push('Client name / email is required.')
    if (!items.some(it => it.desc.trim())) errs.push('At least one line item description is required.')
    if (!dateDue) errs.push('Due date is required.')
    setInvoiceErrors(errs)
    return errs.length === 0
  }

  // F-18: await addGeneration so we can read the server-assigned invoiceNumber
  async function handleSaveDraft() {
    if (!clientSearch.trim() && !toCompany.trim()) {
      setInvoiceErrors(['Client name / email is required to save a draft.'])
      return
    }
    setInvoiceErrors([])
    const title = toName.trim() || toCompany.trim() || clientSearch.trim() || 'Untitled Invoice'
    const result = await addGeneration({
      title,
      subtitle: toType || 'Invoice',
      type: 'Invoice',
      typeIcon: 'receipt_long',
      amount: fmt(totalDue),
      status: 'Pending',
      downloadKind: 'invoice',
      downloadPayload: buildInvoicePayload(),
    })
    if (!result.ok) {
      setInvoiceErrors([
        result.isNetworkError
          ? 'Server offline — draft not saved to database.'
          : result.error || 'Failed to save draft.',
      ])
      return
    }
    if (result.generation?.invoiceNumber) {
      setInvoiceNumber(result.generation.invoiceNumber)  // F-18: update display
    }
    setSavedToast(true)
    setTimeout(() => setSavedToast(false), 2000)
  }

  async function handleDownloadPDF() {
    if (!validateInvoice()) return
    setDownloading(true)
    try {
      const payload = buildInvoicePayload()
      const res = await fetch(`${API_BASE}/api/invoices/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`Server returned ${res.status}`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoiceNumber}-${toCompany || clientSearch || 'invoice'}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      // F-18: save generation and read back server-assigned invoiceNumber
      const result = await addGeneration({
        title: toName || toCompany || clientSearch || 'Invoice',
        subtitle: toType || 'Invoice',
        type: 'Invoice',
        typeIcon: 'receipt_long',
        amount: fmt(totalDue),
        status: 'Pending',
        downloadKind: 'invoice-pdf',
        downloadPayload: buildInvoicePayload(),
      })
      if (result?.ok && result.generation?.invoiceNumber) {
        setInvoiceNumber(result.generation.invoiceNumber)
      }
    } catch (err) {
      setInvoiceErrors([`Download failed. ${err?.message || 'Please ensure backend is running.'}`])
    } finally {
      setDownloading(false)
    }
  }

  async function handleSaveWord() {
    if (!validateInvoice()) return
    setDownloadingWord(true)
    try {
      const payload = buildInvoicePayload()
      const res = await fetch(`${API_BASE}/api/invoices/word`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`Server returned ${res.status}`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoiceNumber}-${toCompany || clientSearch || 'invoice'}.docx`
      a.click()
      URL.revokeObjectURL(url)
      const result = await addGeneration({
        title: toName || toCompany || clientSearch || 'Invoice',
        subtitle: toType || 'Invoice',
        type: 'Invoice',
        typeIcon: 'receipt_long',
        amount: fmt(totalDue),
        status: 'Pending',
        downloadKind: 'invoice-word',
        downloadPayload: buildInvoicePayload(),
      })
      if (result?.ok && result.generation?.invoiceNumber) {
        setInvoiceNumber(result.generation.invoiceNumber)
      }
    } catch (err) {
      setInvoiceErrors([`Download failed. ${err?.message || 'Please ensure backend is running.'}`])
    } finally {
      setDownloadingWord(false)
    }
  }

  function selectClient(c) {
    setClientSearch(c.email)
    setToName(c.name)
    setToCompany(c.company)
    setToPhone(c.phone)
    setToType(c.type)
    setToStreet(c.address)
    setToCity(c.city)
    setToZip(c.zip)
    setShowDropdown(false)
  }

  useEffect(() => {
    function handler(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowDropdown(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const filteredClients = allClients.filter(c =>
    clientSearch === '' ? false :
    c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
    c.email.toLowerCase().includes(clientSearch.toLowerCase())
  )

  return (
    <div className="bg-[#0a0a0a] text-[#f5f5f5] font-display antialiased min-h-screen flex overflow-hidden">
      <Sidebar active="invoice-generator" />

      <div className="app-main flex-1 flex flex-col h-screen overflow-hidden">

        {/* ── Header ── */}
        <header className="px-8 pt-10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-6 bg-[#0a0a0a]/80 backdrop-blur-sm sticky top-0 z-10 shrink-0">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-[#f5f5f5]">Invoice Generator</h1>
            <p className="text-slate-400">Generate and send professional invoices.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg min-h-11 md:min-h-9 px-3 border border-[#2a2a2a] text-[#a3a3a3] hover:text-white hover:border-[#3a3a3a] text-sm font-medium transition-colors bg-transparent"
              onClick={handleSaveDraft}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-lg">save</span>
              <span>Save Draft</span>
            </button>
            <button
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg min-h-11 md:min-h-9 px-4 md:px-5 bg-[#22c55e] text-[#0a0a0a] text-sm font-bold hover:bg-green-400 transition-colors shadow-lg shadow-[#22c55e]/20"
              onClick={handleSaveWord}
              disabled={downloadingWord}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-lg">description</span>
              <span>{downloadingWord ? 'Generating…' : 'Save as Word'}</span>
            </button>
            <button
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg min-h-11 md:min-h-9 px-4 md:px-5 bg-[#22c55e] text-[#0a0a0a] text-sm font-bold hover:bg-green-400 transition-colors shadow-lg shadow-[#22c55e]/20"
              onClick={handleDownloadPDF}
              disabled={downloading}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-lg">download</span>
              <span>{downloading ? 'Generating…' : 'Download as PDF'}</span>
            </button>
          </div>
        </header>
        {invoiceErrors.length > 0 && (
          <div className="mx-8 mt-0 mb-2 flex flex-col gap-1 bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-lg px-4 py-2.5">
            {invoiceErrors.map((e, i) => (
              <p key={i} className="text-xs text-[#ef4444] flex items-center gap-1.5">
                <span aria-hidden="true" className="material-symbols-outlined text-[14px]">error</span>{e}
              </p>
            ))}
          </div>
        )}
        {savedToast && (
          <div className="mx-8 mt-0 mb-2 flex items-center gap-2 bg-[#22c55e]/10 border border-[#22c55e]/30 rounded-lg px-4 py-2.5">
            <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-[#22c55e]">check_circle</span>
            <p className="text-xs text-[#22c55e] font-medium">Draft saved! Redirecting to My Generations…</p>
          </div>
        )}

        {/* ── Scrollable body ── */}
        <main className="flex-1 overflow-y-auto no-scrollbar px-8 pb-10 bg-[#0a0a0a]">
          <div className="max-w-[1000px] mx-auto pb-20">

            {/* ── Main card ── */}
            <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl p-6 md:p-10 mb-8 shadow-2xl">

              {/* ── Invoice meta ── */}
              <div className="mb-12 border-b border-[#2a2a2a] pb-10">
                <div className="w-full lg:w-auto flex flex-col gap-4 min-w-[300px]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="inv-number" className="text-xs font-bold text-[#888888] uppercase tracking-wider">Invoice #</label>
                      <div className="relative">
                        <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888] material-symbols-outlined text-[18px]">tag</span>
                        <input
                          className="w-full bg-[#0a0a0a] border border-[#2a2a2a] rounded-lg h-10 pl-9 pr-3 text-[#f5f5f5] font-mono text-sm focus:ring-1 focus:ring-[#22c55e] focus:border-[#22c55e] outline-none"
                          id="inv-number"
                          type="text"
                          value={invoiceNumber}
                          onChange={e => setInvoiceNumber(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold text-[#888888] uppercase tracking-wider">Status</span>
                      <div className="h-10 flex items-center px-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-sm font-bold">
                        <span className="w-2 h-2 rounded-full bg-yellow-500 mr-2 shrink-0" />
                        Pending
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="inv-date-issued" className="text-xs font-bold text-[#888888] uppercase tracking-wider">Date Issued</label>
                      <input
                        className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg h-10 px-3 text-[#f5f5f5] text-sm focus:ring-1 focus:ring-[#22c55e] focus:border-[#22c55e] outline-none appearance-none [color-scheme:dark]"
                        id="inv-date-issued"
                        type="date"
                        value={dateIssued}
                        onChange={e => setDateIssued(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="inv-date-due" className="text-xs font-bold text-[#888888] uppercase tracking-wider">Due Date</label>
                      <input
                        className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg h-10 px-3 text-[#f5f5f5] text-sm focus:ring-1 focus:ring-[#22c55e] focus:border-[#22c55e] outline-none appearance-none [color-scheme:dark]"
                        id="inv-date-due"
                        type="date"
                        value={dateDue}
                        onChange={e => setDateDue(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Bill From / Bill To ── */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10 mb-12">

                {/* Bill From */}
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span aria-hidden="true" className="material-symbols-outlined text-[#22c55e] text-[20px]">person</span>
                    <h3 className="text-lg font-bold text-[#f5f5f5]">Bill From</h3>
                  </div>
                  <div className="space-y-3">
                    <input className={inputUnderline} aria-label="Your business name" placeholder="Your Business Name" type="text"  value={fromName}   onChange={e => setFromName(e.target.value)} />
                    <input className={inputUnderline} aria-label="Your email address" placeholder="Email Address"      type="email" value={fromEmail}  onChange={e => setFromEmail(e.target.value)} />
                    <input className={inputUnderline} aria-label="Your street address" placeholder="Street Address"     type="text"  value={fromStreet} onChange={e => setFromStreet(e.target.value)} />
                    <div className="grid grid-cols-2 gap-4">
                      <input className={inputUnderline} aria-label="Your city" placeholder="City"     type="text" value={fromCity} onChange={e => setFromCity(e.target.value)} />
                      <input className={inputUnderline} aria-label="Your zip code" placeholder="Zip Code" type="text" value={fromZip}  onChange={e => setFromZip(e.target.value)} />
                    </div>
                  </div>
                </div>

                {/* Bill To */}
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span aria-hidden="true" className="material-symbols-outlined text-[#22c55e] text-[20px]">business</span>
                    <h3 className="text-lg font-bold text-[#f5f5f5]">Bill To</h3>
                  </div>
                  <div className="space-y-3">

                    {/* Client email search */}
                    <div className="relative" ref={searchRef}>
                      <input
                        className={inputUnderline}
                        aria-label="Client email (type to search saved clients)"
                        placeholder="Client Email (Type to search)"
                        type="email"
                        value={clientSearch}
                        onChange={e => { setClientSearch(e.target.value); setShowDropdown(true) }}
                        onFocus={() => setShowDropdown(true)}
                      />
                      {showDropdown && filteredClients.length > 0 && (
                        <div className="absolute z-30 w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg shadow-xl mt-1">
                          <ul className="py-1 text-sm text-[#f5f5f5]">
                            {filteredClients.map((c, i) => (
                              <li
                                key={i}
                                className="px-4 py-2 hover:bg-[#2a2a2a]/50 cursor-pointer flex items-center justify-between group/item transition-colors"
                                onMouseDown={() => selectClient(c)}
                              >
                                <div className="flex flex-col">
                                  <span className="font-bold text-[#f5f5f5]">{c.name}</span>
                                  <span className="text-xs text-[#888888]">{c.email}</span>
                                </div>
                                <span className="text-xs px-2 py-0.5 rounded bg-blue-900/30 text-blue-300 border border-blue-900/50">Select</span>
                              </li>
                            ))}
                          </ul>
                          <div
                            className="border-t border-[#2a2a2a] px-4 py-2 bg-[#2a2a2a]/20 text-xs text-[#888888] rounded-b-lg flex items-center gap-1 cursor-pointer hover:text-[#22c55e] transition-colors"
                            onMouseDown={() => navigate('/clients')}
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[14px]">add</span>
                            Create new client
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-2">
                      <input className={inputUnderline} aria-label="Client company name" placeholder="Client Company Name" type="text" value={toCompany} onChange={e => setToCompany(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <input className={inputUnderline} aria-label="Client phone" placeholder="Client Phone"  type="tel"  value={toPhone} onChange={e => setToPhone(e.target.value)} />
                      <input className={inputUnderline} aria-label="Client business type" placeholder="Business Type" type="text" value={toType}  onChange={e => setToType(e.target.value)} />
                    </div>
                    <input className={inputUnderline} aria-label="Client street address" placeholder="Street Address" type="text" value={toStreet} onChange={e => setToStreet(e.target.value)} />
                    <div className="grid grid-cols-2 gap-4">
                      <input className={inputUnderline} aria-label="Client city" placeholder="City"     type="text" value={toCity} onChange={e => setToCity(e.target.value)} />
                      <input className={inputUnderline} aria-label="Client zip code" placeholder="Zip Code" type="text" value={toZip}  onChange={e => setToZip(e.target.value)} />
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Line Items Table ── */}
              <div className="mb-12">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[#888888] border-b border-[#2a2a2a] text-xs font-bold uppercase tracking-wider">
                      <th className="py-3 pl-4 rounded-tl-lg w-[45%]">Item Description</th>
                      <th className="py-3 text-right w-[15%]">Rate</th>
                      <th className="py-3 text-right w-[10%]">Qty</th>
                      <th className="py-3 text-right w-[20%]">Amount</th>
                      <th className="py-3 pr-4 rounded-tr-lg text-center w-[10%]"></th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {items.map((it, i) => (
                      <tr key={i} className="group border-b border-[#2a2a2a]/50 hover:bg-[#2a2a2a]/20 transition-colors">
                        <td className="py-3 pl-4">
                          <input
                            className="w-full bg-transparent border-0 p-0 text-[#f5f5f5] placeholder-[#888888] focus:ring-0 outline-none font-medium text-sm"
                            aria-label={`Item ${i + 1} description`}
                            placeholder="Description of service..."
                            type="text"
                            value={it.desc}
                            onChange={e => updateItem(i, 'desc', e.target.value)}
                          />
                        </td>
                        <td className="py-3 text-right">
                          <input
                            className="w-full bg-transparent border-0 p-0 text-right text-[#888888] focus:ring-0 outline-none font-mono text-sm"
                            type="text"
                            inputMode="decimal"
                            aria-label={`Item ${i + 1} rate`}
                            placeholder="0.00"
                            value={it.rate}
                            onChange={e => updateItem(i, 'rate', e.target.value)}
                            onKeyDown={e => {
                              if (!/[0-9.]/.test(e.key) && !['Backspace','Delete','Tab','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) e.preventDefault()
                            }}
                          />
                        </td>
                        <td className="py-3 text-right">
                          <input
                            className="w-full bg-transparent border-0 p-0 text-right text-[#888888] focus:ring-0 outline-none font-mono text-sm"
                            type="text"
                            inputMode="numeric"
                            aria-label={`Item ${i + 1} quantity`}
                            placeholder="1"
                            value={it.qty}
                            onChange={e => updateItem(i, 'qty', e.target.value)}
                            onKeyDown={e => {
                              if (!/[0-9]/.test(e.key) && !['Backspace','Delete','Tab','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) e.preventDefault()
                            }}
                          />
                        </td>
                        <td className="py-3 text-right font-mono text-[#f5f5f5] text-sm">
                          {fmt((parseFloat(it.rate) || 0) * (parseInt(it.qty) || 0))}
                        </td>
                        <td className="py-3 pr-4 text-center">
                          <button
                            onClick={() => removeItem(i)}
                            aria-label={`Remove line item ${i + 1}`}
                            className="text-[#888888] hover:text-[#ef4444] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity size-11 inline-flex items-center justify-center rounded"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">delete</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-4 pl-4">
                  <button
                    onClick={addItem}
                    className="flex items-center gap-2 text-[#22c55e] font-bold text-sm hover:text-green-500 transition-colors"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add_circle</span>
                    Add Line Item
                  </button>
                </div>
              </div>

              {/* ── Notes + Totals ── */}
              <div className="flex flex-col lg:flex-row gap-10">

                {/* Notes & Terms */}
                <div className="flex-1">
                  <label htmlFor="inv-notes" className="block text-sm font-semibold text-[#888888] mb-2">Notes &amp; Terms</label>
                  <textarea
                    id="inv-notes"
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-4 text-sm text-[#f5f5f5] placeholder-[#888888] focus:ring-1 focus:ring-[#22c55e] focus:border-[#22c55e] outline-none resize-none h-32"
                    placeholder="Thank you for your business! Payment is due within 14 days. Please include the invoice number on your check."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                  />
                </div>

                {/* Summary */}
                <div className="w-full lg:w-[400px] flex flex-col gap-3">
                  <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-6">
                    <div className="flex justify-between items-center py-2 text-[#888888]">
                      <span className="text-sm font-medium">Subtotal</span>
                      <span className="font-mono text-[#f5f5f5]">{fmt(subtotal)}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 text-[#888888] border-b border-[#2a2a2a] pb-4 mb-4">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">Tax</span>
                        <div className="flex items-center bg-[#0a0a0a] border border-[#2a2a2a] rounded px-2 py-0.5">
                          <input
                            className="w-8 bg-transparent border-0 p-0 text-right text-xs text-[#f5f5f5] focus:ring-0 outline-none"
                            type="number"
                            aria-label="Tax rate percent"
                            value={taxRate}
                            onChange={e => setTaxRate(e.target.value)}
                          />
                          <span className="text-xs text-[#888888] ml-0.5">%</span>
                        </div>
                      </div>
                      <span className="font-mono text-[#f5f5f5]">{fmt(taxAmt)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-bold text-[#f5f5f5]">Total Due</span>
                      <span className="text-3xl font-extrabold text-[#22c55e] font-mono tracking-tight">{fmt(totalDue)}</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>



          </div>
        </main>
      </div>
    </div>
  )
}
