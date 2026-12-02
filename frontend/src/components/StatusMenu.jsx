import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { STATUS_OPTIONS, STATUS_STYLES, normalizeStatus } from '../constants/statuses'

// Status pill that opens a menu of the statuses valid for this document type.
// The menu renders in a portal so table overflow can't clip it.
// kind: 'invoice' | 'contract'; status: the stored value (normalized here).
export default function StatusMenu({ kind, status, onChange }) {
  const current = normalizeStatus(kind, status)
  const cfg = STATUS_STYLES[current]
  const [open, setOpen] = useState(false)
  const [dropPos, setDropPos] = useState({ top: 0, left: 0 })
  const btnRef  = useRef(null)
  const dropRef = useRef(null)

  function handleOpen() {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect()
      setDropPos({ top: rect.bottom + 4, left: rect.left })
    }
    setOpen(v => !v)
  }

  // Close only when clicking outside both the trigger and the portal panel.
  useEffect(() => {
    if (!open) return
    function handleMouseDown(e) {
      if (dropRef.current?.contains(e.target)) return
      if (btnRef.current?.contains(e.target))  return
      setOpen(false)
    }
    function handleKey(e) {
      if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus() }
    }
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKey)
    // Keyboard users land on the current option
    dropRef.current?.querySelector('[aria-checked="true"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div className="relative inline-block">
      <button
        ref={btnRef}
        type="button"
        onClick={handleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Status: ${cfg.label}. Change status`}
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${cfg.pill}`}
      >
        <span>{cfg.label}</span>
        <span aria-hidden="true" className={`material-symbols-outlined leading-none ${cfg.text}`} style={{ fontSize: '12px' }}>expand_more</span>
      </button>

      {open && createPortal(
        <div
          ref={dropRef}
          role="menu"
          style={{ top: dropPos.top, left: dropPos.left }}
          className="fixed z-[9999] min-w-[120px] bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg shadow-xl py-1 overflow-hidden"
        >
          {STATUS_OPTIONS[kind].map(opt => {
            const oc = STATUS_STYLES[opt]
            const checked = opt === current
            return (
              <button
                key={opt}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                onMouseDown={e => e.stopPropagation()}   // keep the document listener from closing first
                onClick={() => { if (!checked) onChange(opt); setOpen(false); btnRef.current?.focus() }}
                className={`w-full text-left px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[#2a2a2a] flex items-center gap-2 ${oc.text} ${checked ? 'bg-[#22c55e]/5' : ''}`}
              >
                {checked
                  ? <span aria-hidden="true" className="material-symbols-outlined text-[12px]">check</span>
                  : <span aria-hidden="true" className="w-[12px]" />}
                {oc.label}
              </button>
            )
          })}
        </div>,
        document.body
      )}
    </div>
  )
}
