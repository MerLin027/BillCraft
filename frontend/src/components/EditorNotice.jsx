import { Link } from 'react-router-dom'
import Sidebar from './Sidebar'

// Shown in place of an editor opened with ?edit=<id> while the user's data is
// still loading, or when that record no longer exists.
export default function EditorNotice({ active, loading, what, backTo, backLabel }) {
  return (
    <div className="bg-[#0a0a0a] text-[#f5f5f5] font-display antialiased overflow-hidden flex h-screen w-full flex-row">
      <Sidebar active={active} />
      <main className="app-main flex-1 flex items-center justify-center px-8">
        {loading ? (
          <p role="status" className="text-sm text-slate-400 flex items-center gap-2">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
            Loading {what}…
          </p>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <span aria-hidden="true" className="material-symbols-outlined text-4xl text-slate-600">search_off</span>
            <h1 className="text-xl font-bold">This {what} could not be found</h1>
            <p className="text-sm text-slate-400">It may have been deleted.</p>
            <Link
              to={backTo}
              className="mt-2 rounded-lg h-10 px-5 flex items-center bg-[#22c55e] text-[#0a0a0a] text-sm font-bold hover:bg-green-400 transition-colors"
            >
              {backLabel}
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}
