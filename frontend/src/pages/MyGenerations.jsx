import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import Sidebar from '../components/Sidebar'
import StatusMenu from '../components/StatusMenu'
import useDialog from '../hooks/useDialog'
import { downloadDocument, documentPayload, generationKind } from '../services/documents'

function toAmountFromPayload(g) {
  if (g.amount && g.amount !== '-') return g.amount
  const items = g.downloadPayload?.items
  if (!Array.isArray(items)) return '-'
  const total = items.reduce((sum, it) => sum + (Number(it.rate) || 0) * (Number(it.qty) || 0), 0)
  if (total <= 0) return '-'
  return `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// ── Main component ────────────────────────────────────────────────────────────
export default function MyGenerations() {
  const { generations, updateGenerationStatus, deleteGeneration } = useApp()
  const [downloadError, setDownloadError] = useState('')
  const [busyDownloadId, setBusyDownloadId] = useState('')
  // Row waiting for delete confirmation (null = dialog closed)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const deleteDialogRef = useDialog(Boolean(toDelete), () => setToDelete(null))

  // Map saved generations to table rows (keyed by MongoDB _id)
  const allRows = generations.map(g => ({
    _id:           g._id,
    id:            g.invoiceNumber || '—',  // contracts have no number
    title:         g.title,
    subtitle:      g.subtitle || g.type || 'Invoice',
    type:          g.type || 'Invoice',
    typeIcon:      g.typeIcon || 'receipt_long',
    date:          g.date || (g.createdAt ? new Date(g.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'),
    dateRed:       false,
    amount:        toAmountFromPayload(g),
    kind:          generationKind(g),
    status:        g.status,
  }))
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const PER_PAGE = 8

  const filteredRows = allRows.filter(r =>
    r.title.toLowerCase().includes(search.toLowerCase())
  )
  const totalPages  = Math.max(1, Math.ceil(filteredRows.length / PER_PAGE))
  // Stay on a real page when rows disappear (delete, search).
  const page        = Math.min(currentPage, totalPages)
  const pageStart   = Math.min((page - 1) * PER_PAGE + 1, filteredRows.length || 1)
  const pageEnd     = Math.min(page * PER_PAGE, filteredRows.length)
  const pagedRows   = filteredRows.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  // Update the status through the API using the MongoDB _id
  async function handleStatusChange(row, newStatus) {
    setDownloadError('')
    const result = await updateGenerationStatus(row._id, newStatus)
    if (!result.ok) {
      setDownloadError(result.isNetworkError ? 'Server offline — status not saved.' : `Status not saved: ${result.error}`)
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    setDownloadError('')
    const result = await deleteGeneration(toDelete._id)
    setDeleting(false)
    setToDelete(null)
    if (!result.ok) {
      setDownloadError(result.isNetworkError ? 'Server offline — nothing was deleted.' : `Could not delete: ${result.error}`)
    }
  }

  // Re-renders the saved document; the record's own number and status are used.
  async function handleDownload(row, format) {
    const generation = generations.find(g => g._id === row._id)
    const payload = documentPayload(generation)
    if (!payload) {
      setDownloadError('This document was saved without its details, so it can\'t be downloaded. Create it again to download it.')
      return
    }
    setDownloadError('')
    setBusyDownloadId(`${row._id}:${format}`)
    try {
      await downloadDocument(generationKind(generation), format, payload)
    } catch (err) {
      setDownloadError(`Download failed: ${err.message}`)
    } finally {
      setBusyDownloadId('')
    }
  }

  return (
    <div className="bg-[#0a0a0a] text-[#f5f5f5] font-display antialiased overflow-hidden flex h-screen w-full flex-row">

      {/* ── Sidebar ── */}
      <Sidebar active="my-generations" />

      {/* ── Main ── */}
      <main className="app-main flex-1 flex flex-col h-full relative bg-[#0a0a0a]">

        {/* ── Header — exact match to ClientScreen ── */}
        <header className="px-8 pt-10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-6 bg-[#0a0a0a]/80 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-[#f5f5f5]">My Generations</h1>
            <p className="text-slate-400">Manage your past invoices and contracts.</p>
            <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[#a3a3a3]">
              <span aria-hidden="true" className="material-symbols-outlined text-sm">info</span>
              <span>
                Auto-update: Status flips to{' '}
                <span className="text-[#ef4444] font-semibold">Overdue</span>{' '}
                if date passes due.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative group w-full md:w-80">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span aria-hidden="true" className="material-symbols-outlined text-[#a3a3a3] group-focus-within:text-[#22c55e] transition-colors">search</span>
              </div>
              <input
                className="block w-full pl-10 pr-3 py-2.5 border border-[#2a2a2a] rounded-lg leading-5 bg-[#1a1a1a] text-white placeholder-[#a3a3a3] focus:outline-none focus:ring-1 focus:ring-[#22c55e] focus:border-[#22c55e] sm:text-sm transition"
                aria-label="Search generations"
                placeholder="Search generations..."
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
        </header>
        {downloadError && (
          <div className="mx-8 mt-0 mb-2 flex items-center gap-2 bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-lg px-4 py-2.5">
            <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-[#ef4444]">error</span>
            <p className="text-xs text-[#ef4444] font-medium">{downloadError}</p>
          </div>
        )}

        {/* ── Table area — exact match to ClientScreen ── */}
        <div className="flex-1 overflow-y-auto p-4 md:px-8 md:pt-5 md:pb-8">
          <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">

                {/* ── Table header — green text + green/10 bg, exact ClientScreen style ── */}
                <thead>
                  <tr className="bg-[#22c55e]/10 border-b border-[#2a2a2a] text-[#a3a3a3] text-xs uppercase tracking-wider">
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">#ID</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Client / Title</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Type</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Date</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Amount</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Status</th>
                    <th className="px-6 py-4 font-semibold text-right text-[#22c55e]">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#2a2a2a] text-sm">
                  {filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-16 text-center text-[#888888] text-sm">No generations found.</td>
                    </tr>
                  )}
                  {pagedRows.map((row) => (
                    <tr key={row._id} className="group hover:bg-[#22c55e]/5 transition-colors">

                      {/* ID */}
                      <td className="px-6 py-4 font-mono text-[#a3a3a3]">{row.id}</td>

                      {/* Client / Title */}
                      <td className="px-6 py-4">
                        <div className="font-bold text-white">{row.title}</div>
                        <div className="text-xs text-[#a3a3a3] mt-0.5">{row.subtitle}</div>
                      </td>

                      {/* Type */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span aria-hidden="true" className="material-symbols-outlined text-[#a3a3a3] text-[20px]">
                            {row.typeIcon}
                          </span>
                          <span className="text-white font-medium">{row.type}</span>
                        </div>
                      </td>

                      {/* Date */}
                      <td
                        className={`px-6 py-4 ${
                          row.dateRed ? 'text-[#ef4444] font-semibold' : 'text-[#a3a3a3]'
                        }`}
                      >
                        {row.date}
                      </td>

                      {/* Amount */}
                      <td className="px-6 py-4 font-mono text-white font-medium">{row.amount}</td>

                      {/* Status */}
                      <td className="px-6 py-4">
                        <StatusMenu
                          kind={row.kind}
                          status={row.status}
                          onChange={newStatus => handleStatusChange(row, newStatus)}
                        />
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={row.type === 'Contract' ? `/contract-builder?edit=${row._id}` : `/invoice-generator?edit=${row._id}`}
                            className="px-3 py-1.5 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#22c55e] hover:border-[#22c55e] text-xs font-medium transition-colors flex items-center gap-1"
                            aria-label={`Edit ${row.title}`}
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-sm">edit</span>
                            Edit
                          </Link>
                          <button
                            className="px-3 py-1.5 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#22c55e] hover:border-[#22c55e] text-xs font-medium transition-colors flex items-center gap-1"
                            title="Download PDF"
                            onClick={() => handleDownload(row, 'pdf')}
                            disabled={busyDownloadId === `${row._id}:pdf`}
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-sm">picture_as_pdf</span>
                            {busyDownloadId === `${row._id}:pdf` ? '...' : 'PDF'}
                          </button>
                          <button
                            className="px-3 py-1.5 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#22c55e] hover:border-[#22c55e] text-xs font-medium transition-colors flex items-center gap-1"
                            title="Download Word"
                            onClick={() => handleDownload(row, 'word')}
                            disabled={busyDownloadId === `${row._id}:word`}
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-sm">description</span>
                            {busyDownloadId === `${row._id}:word` ? '...' : 'Word'}
                          </button>
                          <button
                            className="size-8 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#ef4444] hover:border-[#ef4444] transition-colors flex items-center justify-center"
                            aria-label={`Delete ${row.title}`}
                            title="Delete"
                            onClick={() => setToDelete(row)}
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ── Pagination ── */}
            <div className="border-t border-[#2a2a2a] px-6 py-4 flex items-center justify-between bg-[#1a1a1a]">
              <div className="text-xs text-[#a3a3a3]">
                Showing <span className="text-white font-semibold">{filteredRows.length === 0 ? 0 : pageStart}</span> to{' '}
                <span className="text-white font-semibold">{pageEnd}</span> of{' '}
                <span className="text-white font-semibold">{filteredRows.length}</span> results
              </div>
              <div className="flex items-center gap-2">
                <button
                  aria-label="Previous page"
                  disabled={page === 1}
                  onClick={() => setCurrentPage(Math.max(1, page - 1))}
                  className="size-11 md:size-8 flex items-center justify-center rounded-lg border border-[#2a2a2a] text-[#a3a3a3] hover:bg-[#2a2a2a] hover:text-white transition-colors disabled:opacity-50"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-sm">chevron_left</span>
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    aria-label={`Page ${p}`}
                    aria-current={p === page ? "page" : undefined}
                    className={`size-11 md:size-8 flex items-center justify-center rounded-lg text-sm font-bold ${
                      p === page
                        ? 'bg-[#22c55e] text-white border border-[#22c55e]'
                        : 'border border-[#2a2a2a] text-[#a3a3a3] hover:bg-[#2a2a2a] hover:text-white transition-colors'
                    }`}
                  >{p}</button>
                ))}
                <button
                  aria-label="Next page"
                  disabled={page === totalPages}
                  onClick={() => setCurrentPage(Math.min(totalPages, page + 1))}
                  className="size-11 md:size-8 flex items-center justify-center rounded-lg border border-[#2a2a2a] text-[#a3a3a3] hover:bg-[#2a2a2a] hover:text-white transition-colors disabled:opacity-50"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-sm">chevron_right</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── Delete confirmation ── */}
      {toDelete && (
        <div className="fixed inset-0 flex items-center justify-center z-50">
          <div aria-hidden="true" className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => !deleting && setToDelete(null)} />
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-generation-title"
            aria-describedby="delete-generation-desc"
            tabIndex={-1}
            className="relative bg-[#1a1a1a] w-[calc(100%-2rem)] md:max-w-md mx-auto rounded-xl shadow-2xl border border-[#2a2a2a] p-6 text-center"
          >
            <div className="w-14 h-14 rounded-full bg-red-900/20 flex items-center justify-center mx-auto mb-4 border border-red-900/30">
              <span aria-hidden="true" className="material-symbols-outlined text-3xl text-red-500">delete</span>
            </div>
            <h2 id="delete-generation-title" className="text-xl font-bold text-white mb-2">
              Delete this {toDelete.kind}?
            </h2>
            <p id="delete-generation-desc" className="text-[#a3a3a3] text-sm mb-6">
              <span className="text-white font-semibold">{toDelete.id !== '—' ? `${toDelete.id} · ` : ''}{toDelete.title}</span> will be
              permanently deleted. {toDelete.kind === 'invoice' ? 'Its invoice number will not be reused. ' : ''}This can't be undone.
            </p>
            <div className="flex justify-center gap-3">
              <button
                className="px-4 py-2 bg-transparent border border-[#2a2a2a] text-[#a3a3a3] rounded-lg text-sm font-semibold hover:bg-[#0a0a0a] hover:text-white transition-colors w-28"
                onClick={() => setToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                className="px-4 py-2 bg-[#ef4444] text-white rounded-lg text-sm font-semibold hover:bg-red-600 transition-colors shadow-md shadow-red-500/20 w-28 disabled:opacity-70"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

