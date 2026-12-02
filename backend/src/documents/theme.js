/**
 * Visual identity shared by every generated document (invoice and contract,
 * PDF and Word). Light mode only, matching the web app's brand:
 *  - Manrope for all text, Pacifico for the "BillCraft" wordmark (same as the site);
 *  - brand green #22c55e for the wordmark and accent rules, and a darker green
 *    for small green text so it stays readable on white.
 *
 * Measurements are in PDF points (1/72 in). The Word renderer converts them.
 */
const fs   = require('fs')
const path = require('path')

const ASSETS = path.join(__dirname, '..', '..', 'assets')
const read = (...p) => fs.readFileSync(path.join(ASSETS, ...p))

// Static Manrope instances. In Word each weight is its own font family
// ("Manrope Medium", ...), which is how the TTF name tables declare them.
const FONTS = {
  regular:  { word: 'Manrope',          data: read('fonts', 'Manrope-Regular.ttf') },
  medium:   { word: 'Manrope Medium',   data: read('fonts', 'Manrope-Medium.ttf') },
  semibold: { word: 'Manrope SemiBold', data: read('fonts', 'Manrope-SemiBold.ttf') },
  logo:     { word: 'Pacifico',         data: read('fonts', 'Pacifico-Regular.ttf') },
}

// Pacifico "BillCraft" rendered by scripts/make-wordmark.py (used in Word only).
const WORDMARK_PNG = read('brand', 'billcraft-wordmark.png')
const WORDMARK_ASPECT = WORDMARK_PNG.readUInt32BE(16) / WORDMARK_PNG.readUInt32BE(20)

const COLORS = {
  ink:        '#0a0a0a',  // headings, names, amounts (the app's background colour)
  text:       '#262626',  // body copy
  muted:      '#6b7280',  // secondary text
  faint:      '#9ca3af',  // footer, placeholders
  line:       '#e5e7eb',  // hairlines between rows
  lineStrong: '#d1d5db',  // table header rule, signature lines
  surface:    '#f7f8f7',  // details panel
  accent:     '#22c55e',  // brand green: wordmark, accent rule
  accentText: '#15803d',  // green for small text (readable on white)
  accentSoft: '#f0fdf4',  // total-due highlight
}

// Status dot colours (light-mode versions of the app's status pills).
const STATUS = {
  paid:    { label: 'Paid',    color: '#16a34a' },
  pending: { label: 'Pending', color: '#d97706' },
  overdue: { label: 'Overdue', color: '#dc2626' },
  draft:   { label: 'Draft',   color: '#6b7280' },
}

const PAGE = {
  size: 'A4',
  width: 595.28,
  height: 841.89,
  marginX: 56,
  firstTop: 42,       // first page: where the header starts
  contentTop: 88,     // later pages: below the continuation header
  marginBottom: 72,   // the footer sits inside this
}

const TYPE = {
  label: 7.5,     // small uppercase labels
  small: 8.5,     // footer, secondary lines
  body: 9.5,      // paragraphs, table cells
  value: 10.5,    // details-panel values
  name: 11.5,     // party names
  title: 15,      // contract title in the header
  number: 21,     // invoice number in the header
  total: 15,      // total due
  logo: 28,       // wordmark, first page
  logoSmall: 16,  // wordmark, continuation header
}

module.exports = { FONTS, WORDMARK_PNG, WORDMARK_ASPECT, COLORS, STATUS, PAGE, TYPE }
