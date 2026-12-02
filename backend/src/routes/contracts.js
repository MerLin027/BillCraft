// POST /api/contracts/download (PDF) and /api/contracts/word (.docx); public, rate limited in server.js.
const { makeDocumentRouter } = require('../documents/router')
const { parseContract } = require('../documents/input')
const { buildContract } = require('../documents/model')

module.exports = makeDocumentRouter({ name: 'contract', parse: parseContract, build: buildContract })
