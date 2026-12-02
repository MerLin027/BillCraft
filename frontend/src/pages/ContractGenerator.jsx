import { useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApp } from '../context/useApp'
import Sidebar from '../components/Sidebar'
import useDialog from '../hooks/useDialog'
import ContractBuilderEditor from './ContractBuilderEditor'
import EditorNotice from '../components/EditorNotice'
import StatusMenu from '../components/StatusMenu'
import { entityTypeLabel } from '../constants/entityTypes'
import { downloadDocument, documentPayload } from '../services/documents'

export default function ContractGenerator() {
  const { generations, dataLoaded, updateGenerationStatus, deleteGeneration } = useApp()

  // ?edit=<id> opens that saved contract in the full editor (also used by My Generations).
  const [searchParams, setSearchParams] = useSearchParams()
  const editId = searchParams.get('edit')

  const [creating,    setCreating]    = useState(false)  // editor open for a new contract
  const [deleteOpen,  setDeleteOpen]  = useState(false)
  const deleteDialogRef = useDialog(deleteOpen, () => setDeleteOpen(false))
  const [selectedId,  setSelectedId]  = useState(null)   // MongoDB _id of the contract to delete
  const [search,      setSearch]      = useState('')
  const [fading,      setFading]      = useState(false)
  const [downloading, setDownloading] = useState(null)
  const [actionError, setActionError] = useState('')

  // Pull only 'Contract' type generations from the real DB
  const contractList = useMemo(
    () => generations.filter(g => (g.type || '').toLowerCase() === 'contract'),
    [generations]
  )

  const filteredContracts = useMemo(() => {
    const q = search.toLowerCase()
    return contractList.filter(c =>
      [c.downloadPayload?.contractTitle, c.title, c.subtitle].some(v => String(v || '').toLowerCase().includes(q))
    )
  }, [contractList, search])

  async function handleStatusChange(contractId, status) {
    setActionError('')
    const result = await updateGenerationStatus(contractId, status)
    if (!result.ok) setActionError(result.isNetworkError ? 'Server offline — status not saved.' : result.error)
  }

  async function handleDelete() {
    if (!selectedId) return
    setActionError('')
    const result = await deleteGeneration(selectedId)
    if (!result.ok) setActionError(result.isNetworkError ? 'Server offline — could not delete.' : result.error)
    setDeleteOpen(false)
    setSelectedId(null)
  }

  async function handleDownload(c, format) {
    const payload = documentPayload(c)
    if (!payload) {
      setActionError('This contract was saved without its details, so it can\'t be downloaded. Create it again to download it.')
      return
    }
    setDownloading(`${c._id}:${format}`)
    setActionError('')
    try {
      await downloadDocument('contract', format, payload)
    } catch (err) {
      setActionError(`Download failed: ${err.message}`)
    } finally {
      setDownloading(null)
    }
  }

  function transitionTo(cb) {
    setFading(true)
    setTimeout(() => {
      cb()
      requestAnimationFrame(() => requestAnimationFrame(() => setFading(false)))
    }, 220)
  }

  function openNew()          { transitionTo(() => setCreating(true)) }
  function openEdit(id)       { transitionTo(() => setSearchParams({ edit: id })) }
  function closeEditor()      { transitionTo(() => { setCreating(false); setSearchParams({}) }) }

  const editing = editId ? contractList.find(c => c._id === editId) : null
  let editor = null
  if (editId && editing) editor = <ContractBuilderEditor key={editId} initial={editing} onBack={closeEditor} />
  else if (editId) editor = <EditorNotice active="contract-builder" loading={!dataLoaded} what="contract" backTo="/contract-builder" backLabel="Back to Contracts" />
  else if (creating) editor = <ContractBuilderEditor key="new" onBack={closeEditor} />

  return (
    <>
      {/* Persistent fade overlay — stays mounted in both views */}
      <div
        className="fixed inset-0 bg-[#0a0a0a] z-[200] pointer-events-none"
        style={{ opacity: fading ? 1 : 0, transition: 'opacity 220ms ease-in-out' }}
      />

      {editor || (
    <div className="bg-[#0a0a0a] text-[#f5f5f5] font-display antialiased overflow-hidden flex h-screen w-full flex-row">

      {/* Sidebar */}
      <Sidebar active="contract-builder" />

      {/* Main */}
      <main className="app-main flex-1 flex flex-col h-full bg-[#0a0a0a]">

        {/* Header */}
        <header className="px-8 pt-10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-6 bg-[#0a0a0a]/80 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-[#f5f5f5]">Contract Builder</h1>
            <p className="text-slate-400">Create and manage your client contracts.</p>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative group w-full md:w-80">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span aria-hidden="true" className="material-symbols-outlined text-[#a3a3a3] group-focus-within:text-[#22c55e] transition-colors">search</span>
              </div>
              <input
                className="block w-full pl-10 pr-3 py-2.5 border border-[#2a2a2a] rounded-lg leading-5 bg-[#1a1a1a] text-white placeholder-[#a3a3a3] focus:outline-none focus:ring-1 focus:ring-[#22c55e] focus:border-[#22c55e] sm:text-sm transition"
                aria-label="Search contracts"
                placeholder="Search contracts..."
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <button
              aria-label="New contract"
              onClick={openNew}
              className="h-11 px-5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#0a0a0a] font-bold transition-colors flex items-center gap-2 shadow-[0_0_15px_rgba(34,197,94,0.3)]"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-xl">add</span>
              <span className="hidden md:inline">New Contract</span>
            </button>
          </div>
        </header>

        {/* Table area */}
        <div className="flex-1 overflow-y-auto px-8 pt-5 pb-8">
          <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#22c55e]/10 border-b border-[#2a2a2a] text-[#a3a3a3] text-xs uppercase tracking-wider">
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Contract Title</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Client</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Type</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Status</th>
                    <th className="px-6 py-4 font-semibold text-[#22c55e]">Date Created</th>
                    <th className="px-6 py-4 font-semibold text-right text-[#22c55e]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2a2a2a] text-sm">
                  {filteredContracts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-16 text-center">
                        <div className="flex flex-col items-center gap-3 text-slate-500">
                          <span aria-hidden="true" className="material-symbols-outlined text-4xl text-slate-600">gavel</span>
                          <p className="text-sm font-medium">No contracts yet</p>
                          <p className="text-xs">Click "New Contract" to build your first contract.</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredContracts.map((c) => {
                    return (
                    <tr key={c._id} className="group hover:bg-[#22c55e]/5 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg bg-[#22c55e]/10 border border-[#22c55e]/20 flex items-center justify-center shrink-0">
                            <span aria-hidden="true" className="material-symbols-outlined text-[#22c55e] text-[18px]">gavel</span>
                          </div>
                          <div className="font-bold text-white">{c.downloadPayload?.contractTitle || 'Freelance Service Agreement'}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-xs border border-purple-500/30">
                            {(c.title || 'U').charAt(0).toUpperCase()}
                          </div>
                          <span className="text-[#a3a3a3]">{c.title}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-900/30 text-blue-300 border border-blue-800/50">
                          {entityTypeLabel(c.downloadPayload?.businessType) || 'Contract'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <StatusMenu
                          kind="contract"
                          status={c.status}
                          onChange={val => handleStatusChange(c._id, val)}
                        />
                      </td>
                      <td className="px-6 py-4 text-[#a3a3a3]">{c.date || new Date(c.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            className="px-3 py-1.5 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#22c55e] hover:border-[#22c55e] text-xs font-medium transition-colors"
                            onClick={() => openEdit(c._id)}
                          >
                            Edit
                          </button>
                          <button
                            className="px-3 py-1.5 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#ef4444] hover:border-[#ef4444] text-xs font-medium transition-colors"
                            onClick={() => { setSelectedId(c._id); setDeleteOpen(true) }}
                          >
                            Delete
                          </button>
                          {['pdf', 'word'].map(format => (
                            <button
                              key={format}
                              className="px-3 py-1.5 rounded-md bg-transparent border border-[#2a2a2a] text-[#a3a3a3] hover:text-[#22c55e] hover:border-[#22c55e] text-xs font-medium transition-colors flex items-center gap-1 disabled:opacity-50"
                              onClick={() => handleDownload(c, format)}
                              disabled={downloading === `${c._id}:${format}`}
                              aria-label={`Download ${c.title} as ${format === 'pdf' ? 'PDF' : 'Word'}`}
                            >
                              <span aria-hidden="true" className="material-symbols-outlined text-[14px] text-[#22c55e]">{format === 'pdf' ? 'picture_as_pdf' : 'description'}</span>
                              <span>{downloading === `${c._id}:${format}` ? '…' : format === 'pdf' ? 'PDF' : 'Word'}</span>
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="border-t border-[#2a2a2a] px-6 py-4 flex items-center justify-between bg-[#1a1a1a]">
              <div className="text-xs text-[#a3a3a3]">
                Showing <span className="text-white font-semibold">{filteredContracts.length}</span> contract{filteredContracts.length !== 1 ? 's' : ''}
              </div>
              {actionError && (
                <div className="flex items-center gap-1.5 text-xs text-amber-400">
                  <span aria-hidden="true" className="material-symbols-outlined text-[14px]">warning</span>
                  {actionError}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* ── Delete Modal ── */}
      {deleteOpen && (
        <div className="fixed w-full h-full top-0 left-0 flex items-center justify-center z-50">
          <div
            aria-hidden="true"
            className="absolute w-full h-full bg-black/80 backdrop-blur-sm"
            onClick={() => setDeleteOpen(false)}
          />
          <div ref={deleteDialogRef} role="dialog" aria-modal="true" aria-labelledby="delete-contract-title" tabIndex={-1} className="relative bg-[#1a1a1a] w-[calc(100%-2rem)] md:max-w-md mx-auto rounded-xl shadow-2xl z-50 border border-[#2a2a2a]">
            <div className="p-6 text-center">
              <div className="w-14 h-14 rounded-full bg-red-900/20 flex items-center justify-center mx-auto mb-4 border border-red-900/30">
                <span aria-hidden="true" className="material-symbols-outlined text-3xl text-red-500">warning</span>
              </div>
              <h2 id="delete-contract-title" className="text-xl font-bold text-white mb-2">Are you sure?</h2>
              <p className="text-[#a3a3a3] text-sm mb-6">This will permanently delete the contract. This action cannot be undone.</p>
              <div className="flex justify-center gap-3">
                <button
                  className="px-4 py-2 bg-transparent border border-[#2a2a2a] text-[#a3a3a3] rounded-lg text-sm font-semibold hover:bg-[#0a0a0a] hover:text-white transition-colors w-28"
                  onClick={() => setDeleteOpen(false)}
                >
                  Cancel
                </button>
                <button
                  className="px-4 py-2 bg-[#ef4444] text-white rounded-lg text-sm font-semibold hover:bg-red-600 transition-colors shadow-md shadow-red-500/20 w-28"
                  onClick={handleDelete}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
        )
      }
    </>
  )
}
