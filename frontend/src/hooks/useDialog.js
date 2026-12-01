import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Modal dialog behaviour for a panel element:
 *  - moves focus into the dialog when it opens,
 *  - keeps Tab / Shift+Tab inside it,
 *  - closes on Escape,
 *  - returns focus to whatever opened it when it closes.
 *
 * Usage: const ref = useDialog(isOpen, close)
 *        <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="…" tabIndex={-1}>
 */
export default function useDialog(open, onClose) {
  const ref = useRef(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    const panel = ref.current
    const first = panel?.querySelector('input,select,textarea') || panel?.querySelector(FOCUSABLE) || panel
    first?.focus()

    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current?.(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const items = [...ref.current.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null)
      if (!items.length) { e.preventDefault(); return }
      const firstEl = items[0], lastEl = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus() }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus()
    }
  }, [open])

  return ref
}
