/**
 * Parses and validates the JSON bodies of the public document routes.
 * PDF and Word share these, so both formats always accept the same fields.
 * Throws DocInputError (answered with 400) on any invalid field.
 */
const { DocInputError, text, number, bool, items, MAX_NOTES } = require('../utils/docInput')
const { normalizeStatus } = require('../utils/statuses')

function bodyOf(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DocInputError('Request body must be a JSON object.')
  }
  return body
}

function parseInvoice(raw) {
  const b = bodyOf(raw)
  const taxRate = number(b, 'taxRate', 0)
  if (taxRate < 0 || taxRate > 100) throw new DocInputError('The tax rate must be between 0 and 100%.')
  return {
    invoiceNumber: text(b, 'invoiceNumber', 'INV-0001', 40).trim() || 'INV-0001',
    dateIssued: text(b, 'dateIssued'),
    dateDue:    text(b, 'dateDue'),
    fromName:   text(b, 'fromName'),
    fromEmail:  text(b, 'fromEmail'),
    fromStreet: text(b, 'fromStreet'),
    fromCity:   text(b, 'fromCity'),
    fromZip:    text(b, 'fromZip'),
    toName:     text(b, 'toName'),
    toEmail:    text(b, 'toEmail'),
    toCompany:  text(b, 'toCompany'),
    toPhone:    text(b, 'toPhone'),
    toStreet:   text(b, 'toStreet'),
    toCity:     text(b, 'toCity'),
    toZip:      text(b, 'toZip'),
    items:      items(b),
    taxRate,
    notes:      text(b, 'notes', '', MAX_NOTES),
    // Optional: the saved record's status (utils/statuses.js). Unknown values print as Pending.
    status:     normalizeStatus('Invoice', text(b, 'status', '', 20)),
  }
}

function parseContract(raw) {
  const b = bodyOf(raw)
  return {
    contractTitle:   text(b, 'contractTitle', 'Freelance Service Agreement', 120).trim() || 'Freelance Service Agreement',
    freelancerName:  text(b, 'freelancerName'),
    freelancerEmail: text(b, 'freelancerEmail'),
    effectiveDate:   text(b, 'effectiveDate'),
    clientName:      text(b, 'clientName'),
    businessName:    text(b, 'businessName'),
    clientEmail:     text(b, 'clientEmail'),
    clientPhone:     text(b, 'clientPhone'),
    businessType:    text(b, 'businessType'),
    items:           items(b),
    deposit:         Math.min(100, Math.max(0, number(b, 'deposit', 50))),
    dueDate:         text(b, 'dueDate', 'Net 30', 60),
    milestones:      bool(b, 'milestones', false),
    lateFee:         bool(b, 'lateFee', true),
    ipTransfer:      bool(b, 'ipTransfer', true),
    portfolio:       bool(b, 'portfolio', false),
  }
}

module.exports = { parseInvoice, parseContract }
