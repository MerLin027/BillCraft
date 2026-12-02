/**
 * Express router factory for a document type. Both formats share one parser
 * and one model, so a PDF and a Word file of the same data always match.
 *
 *   POST /download → PDF
 *   POST /word     → .docx
 *
 * Input is fully validated before rendering (400 on bad input), and the whole
 * file is rendered into memory before anything is sent, so a rendering error
 * becomes a clean 500 instead of a half-written download.
 */
const express = require('express')
const { DocInputError, safeFilename } = require('../utils/docInput')
const { renderPdf } = require('./pdf')
const { renderDocx } = require('./word')

const FORMATS = {
  download: { render: renderPdf,  ext: 'pdf',  type: 'application/pdf' },
  word:     { render: renderDocx, ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
}

function makeDocumentRouter({ name, parse, build }) {
  const router = express.Router()

  for (const [route, format] of Object.entries(FORMATS)) {
    router.post(`/${route}`, async (req, res) => {
      let model
      try {
        model = build(parse(req.body))
      } catch (err) {
        if (err instanceof DocInputError) return res.status(400).json({ error: err.message })
        console.error(`[${name} ${format.ext}] invalid input`, err)
        return res.status(500).json({ error: 'Server error.' })
      }

      try {
        const file = await format.render(model)
        res.setHeader('Content-Type', format.type)
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(model.filename, format.ext)}"`)
        res.setHeader('Content-Length', file.length)
        res.end(file)
      } catch (err) {
        console.error(`[${name} ${format.ext}] render failed`, err)
        res.status(500).json({ error: `Could not generate the ${format.ext === 'pdf' ? 'PDF' : 'Word'} document.` })
      }
    })
  }

  return router
}

module.exports = { makeDocumentRouter }
