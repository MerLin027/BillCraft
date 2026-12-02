// POST /api/invoices/download (PDF) and /api/invoices/word (.docx); public, rate limited in server.js.
const { makeDocumentRouter } = require('../documents/router')
const { parseInvoice } = require('../documents/input')
const { buildInvoice } = require('../documents/model')

module.exports = makeDocumentRouter({ name: 'invoice', parse: parseInvoice, build: buildInvoice })
