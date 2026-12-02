// ─────────────────────────────────────────────────────────────────────────────
// documents.js — downloading generated invoices and contracts
//
// One place for: which endpoint renders what, turning a saved generation into
// the payload to render, and saving the returned file under the server's
// filename. Every screen that downloads a document goes through here.
// ─────────────────────────────────────────────────────────────────────────────
import { API_BASE } from './api'
import { normalizeStatus } from '../constants/statuses'

const ENDPOINTS = {
  invoice:  { pdf: '/api/invoices/download',  word: '/api/invoices/word' },
  contract: { pdf: '/api/contracts/download', word: '/api/contracts/word' },
}
const EXTENSIONS = { pdf: 'pdf', word: 'docx' }

/** 'invoice' | 'contract' for a saved generation. */
export const generationKind = (g) => ((g?.type || '').toLowerCase() === 'contract' ? 'contract' : 'invoice')

/**
 * The payload to render for a saved generation. The record's own invoice number
 * and status win over anything stored in the form data (older records saved a
 * number the browser guessed).
 */
export function documentPayload(g) {
  const payload = g?.downloadPayload
  if (!payload || typeof payload !== 'object' || !Object.keys(payload).length) return null
  if (generationKind(g) === 'contract') return payload
  return {
    ...payload,
    ...(g.invoiceNumber ? { invoiceNumber: g.invoiceNumber } : {}),
    status: normalizeStatus('invoice', g.status),
  }
}

function filenameFrom(res, fallback) {
  const header = res.headers.get('Content-Disposition') || ''
  const match = /filename="?([^";]+)"?/i.exec(header)
  return match ? match[1] : fallback
}

/**
 * Renders a document on the server and saves it in the browser.
 * kind: 'invoice' | 'contract'; format: 'pdf' | 'word'.
 * Throws an Error with a user-facing message on failure.
 */
export async function downloadDocument(kind, format, payload) {
  const path = ENDPOINTS[kind]?.[format]
  if (!path) throw new Error('Unknown document type.')

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    const err = new Error('Cannot reach the BillCraft server. Please check your connection and try again.')
    err.isNetworkError = true
    throw err
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `The server could not generate the document (${res.status}).`)
  }

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filenameFrom(res, `${kind}.${EXTENSIONS[format]}`)
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoke after the click has been handled, or some browsers cancel the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
