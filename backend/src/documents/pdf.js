/**
 * Renders a document model (see model.js) to a PDF buffer with PDFKit.
 *
 * Layout rules:
 *  - everything is measured before it is drawn, and a block that would cross
 *    the bottom margin moves to a new page (table rows repeat the header);
 *  - pages after the first get a small continuation header (pageAdded hook);
 *  - every page gets a footer with "Page X of Y" once all pages exist.
 */
const PDFDocument = require('pdfkit')
const { FONTS, COLORS, PAGE, TYPE } = require('./theme')

const X = PAGE.marginX
const W = PAGE.width - PAGE.marginX * 2
const RIGHT = X + W

// Pacifico's text box starts above the ink: ink spans these fractions of the font size below y.
const LOGO_INK_BOTTOM = 1.62

function renderPdf(model) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: PAGE.size,
      bufferPages: true,
      margins: { top: PAGE.contentTop, bottom: PAGE.marginBottom, left: X, right: X },
      info: { Title: model.title, Author: 'BillCraft', Creator: 'BillCraft' },
    })
    const chunks = []
    doc.on('data', c => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    try {
      draw(doc, model)
      doc.end()
    } catch (err) {
      reject(err)
    }
  })
}

function draw(doc, model) {
  for (const [key, font] of Object.entries(FONTS)) doc.registerFont(key, font.data)

  // Current text style, so a page break in the middle of flowing text can restore it.
  let style = ['regular', TYPE.body, COLORS.text]
  const pen = (font, size, color) => {
    style = [font, size, color]
    return doc.font(font).fontSize(size).fillColor(color)
  }
  const bottom = () => doc.page.height - PAGE.marginBottom
  const ensureSpace = (h) => {
    if (doc.y + h > bottom()) { doc.addPage(); return true }
    return false
  }
  const rule = (x1, y, x2, color = COLORS.line, width = 0.6) =>
    doc.moveTo(x1, y).lineTo(x2, y).lineWidth(width).strokeColor(color).stroke()

  doc.on('pageAdded', () => {
    const saved = style
    pen('logo', TYPE.logoSmall, COLORS.accent).text('BillCraft', X, 30, { lineBreak: false })
    pen('regular', TYPE.small, COLORS.muted)
      .text(`${model.footerLabel} (continued)`, X + 120, 44, { width: W - 120, align: 'right', height: 12, ellipsis: true })
    rule(X, 70, RIGHT)
    pen(...saved)
    doc.x = X
    doc.y = PAGE.contentTop
  })

  // ── First-page header ──────────────────────────────────────────────────────
  {
    const top = PAGE.firstTop
    pen('logo', TYPE.logo, COLORS.accent).text('BillCraft', X, top, { lineBreak: false })
    const logoBottom = top + LOGO_INK_BOTTOM * TYPE.logo

    const rw = 270
    pen('semibold', TYPE.label, COLORS.muted)
      .text(model.docLabel.toUpperCase(), RIGHT - rw, top + 9, { width: rw, align: 'right', characterSpacing: 1.6 })
    const headingSize = model.headingStyle === 'number' ? TYPE.number : TYPE.title
    pen('semibold', headingSize, COLORS.ink)
      .text(model.heading, RIGHT - rw, doc.y + 2, { width: rw, align: 'right', lineGap: 1 })

    const y = Math.max(logoBottom, doc.y) + 14
    doc.rect(X, y, W, 2).fill(COLORS.accent)
    doc.y = y + 24
  }

  // ── Details panel ──────────────────────────────────────────────────────────
  {
    const pad = 14, gap = 16, n = model.meta.length
    const colW = (W - pad * 2 - gap * (n - 1)) / n
    const valueW = (it) => colW - (it.dot ? 11 : 0)
    const valueH = Math.max(...model.meta.map(it =>
      pen(it.strong ? 'semibold' : 'medium', TYPE.value, COLORS.ink).heightOfString(it.value, { width: valueW(it) })))
    const labelH = 10, labelGap = 6
    const h = pad + labelH + labelGap + valueH + pad
    const y0 = doc.y
    doc.roundedRect(X, y0, W, h, 5).fill(COLORS.surface)
    model.meta.forEach((it, i) => {
      const x = X + pad + i * (colW + gap)
      pen('semibold', TYPE.label, COLORS.muted)
        .text(it.label.toUpperCase(), x, y0 + pad, { width: colW, characterSpacing: 1, lineBreak: false })
      const vy = y0 + pad + labelH + labelGap
      let vx = x
      if (it.dot) {
        pen('medium', TYPE.value, COLORS.ink)
        doc.circle(x + 3, vy + doc.currentLineHeight(true) / 2, 3).fill(it.dot)
        vx += 11
      }
      pen(it.strong ? 'semibold' : 'medium', TYPE.value, COLORS.ink).text(it.value, vx, vy, { width: valueW(it) })
    })
    doc.y = y0 + h + 24
  }

  // ── Parties ────────────────────────────────────────────────────────────────
  {
    const gap = 32, colW = (W - gap) / 2
    const y0 = doc.y
    let maxY = y0
    model.parties.forEach((p, i) => {
      const x = X + i * (colW + gap)
      pen('semibold', TYPE.label, COLORS.accentText)
        .text(p.label.toUpperCase(), x, y0, { width: colW, characterSpacing: 1 })
      pen('semibold', TYPE.name, COLORS.ink).text(p.name, x, doc.y + 5, { width: colW })
      doc.y += 2
      pen('regular', TYPE.body, COLORS.muted)
      for (const line of p.lines) doc.text(line, x, doc.y + 1.5, { width: colW })
      maxY = Math.max(maxY, doc.y)
    })
    doc.y = maxY + 28
  }

  // ── Blocks ─────────────────────────────────────────────────────────────────
  const blockDrawers = {
    heading(b) {
      pen('semibold', TYPE.label, COLORS.accentText)
      ensureSpace(doc.currentLineHeight(true) + 70) // keep the heading with what follows
      doc.text(b.text.toUpperCase(), X, doc.y, { width: W, characterSpacing: 1.2 })
      doc.y += 8
    },

    paragraphs(b) {
      for (const p of b.items) {
        pen('regular', TYPE.body, COLORS.text)
        const h = doc.heightOfString(p, { width: W, lineGap: 3 })
        if (h < bottom() - PAGE.contentTop) ensureSpace(h) // longer ones just flow onto the next page
        doc.text(p, X, doc.y, { width: W, lineGap: 3 })
        doc.y += 6
      }
      doc.y += 16
    },

    bullets(b) {
      const indent = 14
      for (const t of b.items) {
        pen('regular', TYPE.body, COLORS.text)
        ensureSpace(doc.heightOfString(t, { width: W - indent, lineGap: 3 }))
        const y = doc.y
        const mid = y + doc.currentLineHeight(true) / 2
        doc.circle(X + 3, mid, 1.9).fill(COLORS.accent)
        pen('regular', TYPE.body, COLORS.text).text(t, X + indent, y, { width: W - indent, lineGap: 3 })
        doc.y += 5
      }
      doc.y += 17
    },

    clauses(b) {
      const indent = 18
      b.items.forEach((c, i) => {
        pen('semibold', TYPE.body, COLORS.ink)
        const h = doc.heightOfString(`${c.lead} ${c.text}`, { width: W - indent, lineGap: 3 }) + 2
        ensureSpace(h)
        const y = doc.y
        doc.text(`${i + 1}.`, X, y, { width: indent, lineBreak: false })
        doc.text(`${c.lead} `, X + indent, y, { width: W - indent, lineGap: 3, continued: true })
        pen('regular', TYPE.body, COLORS.text).text(c.text, { lineGap: 3 })
        doc.y += 7
      })
      doc.y += 16
    },

    table(b) {
      const padX = 8, padY = 8, headerH = 26
      const fixed = b.columns.reduce((s, c) => s + (c.width || 0), 0)
      let x = X
      const cols = b.columns.map(c => {
        const w = c.width || W - fixed
        const col = { ...c, x, w }
        x += w
        return col
      })
      const cellStyle = (c, i) => pen(c.strong ? 'semibold' : 'regular', TYPE.body, i === 0 || c.strong ? COLORS.ink : COLORS.text)

      const header = () => {
        const y = doc.y
        pen('semibold', TYPE.label, COLORS.muted)
        cols.forEach(c => doc.text(c.label.toUpperCase(), c.x + padX, y + 9,
          { width: c.w - padX * 2, align: c.align, characterSpacing: 0.8, lineBreak: false }))
        rule(X, y + headerH, RIGHT, COLORS.lineStrong, 0.9)
        doc.y = y + headerH
      }

      ensureSpace(headerH + 34)
      header()

      if (!b.rows.length) {
        const y = doc.y
        pen('regular', TYPE.body, COLORS.faint).text(b.empty, X + padX, y + padY, { width: W - padX * 2 })
        rule(X, doc.y + padY, RIGHT)
        doc.y += padY
      }

      for (const row of b.rows) {
        const h = Math.max(...row.map((cell, i) =>
          cellStyle(cols[i], i).heightOfString(cell, { width: cols[i].w - padX * 2 }))) + padY * 2
        if (ensureSpace(h)) header()
        const y = doc.y
        row.forEach((cell, i) => {
          const c = cols[i]
          cellStyle(c, i).text(cell, c.x + padX, y + padY, { width: c.w - padX * 2, align: c.align })
        })
        rule(X, y + h, RIGHT)
        doc.y = y + h
      }
      doc.y += 12
    },

    totals(b) {
      const w = 240, x = RIGHT - w, rowH = 21, emphH = 40, emphGap = 6, padX = 12
      const h = b.rows.reduce((s, r) => s + (r.emphasis ? emphH + emphGap : rowH), 0)
      ensureSpace(h)
      let y = doc.y
      for (const r of b.rows) {
        if (r.emphasis) {
          y += emphGap
          doc.roundedRect(x, y, w, emphH, 5).fill(COLORS.accentSoft)
          pen('semibold', TYPE.body, COLORS.accentText)
          doc.text(r.label, x + padX, y + (emphH - doc.currentLineHeight(true)) / 2, { width: 120, lineBreak: false })
          pen('semibold', TYPE.total, COLORS.ink)
          doc.text(r.value, x + padX, y + (emphH - doc.currentLineHeight(true)) / 2, { width: w - padX * 2, align: 'right', lineBreak: false })
          y += emphH
        } else {
          pen('regular', TYPE.body, COLORS.muted)
          doc.text(r.label, x + padX, y + 5, { width: 130, lineBreak: false })
          pen('medium', TYPE.body, COLORS.ink)
          doc.text(r.value, x + padX, y + 5, { width: w - padX * 2, align: 'right', lineBreak: false })
          y += rowH
        }
      }
      doc.y = y + 28
    },

    signatures(b) {
      const gap = 32, colW = (W - gap) / 2, h = 100
      ensureSpace(h)
      const y0 = doc.y
      const lineY = y0 + 52
      b.parties.forEach((p, i) => {
        const x = X + i * (colW + gap)
        const sigW = colW * 0.64, dateX = x + sigW + 14, dateW = colW - sigW - 14
        pen('semibold', TYPE.label, COLORS.muted)
          .text(p.role.toUpperCase(), x, y0, { width: colW, characterSpacing: 1 })
        rule(x, lineY, x + sigW, COLORS.lineStrong, 0.8)
        rule(dateX, lineY, x + colW, COLORS.lineStrong, 0.8)
        pen('semibold', TYPE.body, COLORS.ink)
          .text(p.name || ' ', x, lineY + 7, { width: sigW, height: 13, ellipsis: true })
        if (p.org) {
          pen('regular', TYPE.small, COLORS.muted)
            .text(p.org, x, lineY + 21, { width: sigW, height: 12, ellipsis: true })
        }
        pen('regular', TYPE.small, COLORS.muted).text('Date', dateX, lineY + 8, { width: dateW, lineBreak: false })
      })
      doc.y = y0 + h
    },
  }

  for (const block of model.blocks) blockDrawers[block.type](block)

  // ── Footer on every page ───────────────────────────────────────────────────
  const range = doc.bufferedPageRange()
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i)
    const keep = doc.page.margins.bottom
    doc.page.margins.bottom = 0 // the footer sits inside the bottom margin
    const y = PAGE.height - 44
    rule(X, y - 12, RIGHT)
    pen('regular', TYPE.small - 0.5, COLORS.faint)
    doc.text(model.footerLabel, X, y, { width: W * 0.38, height: 11, ellipsis: true })
    doc.text('Generated by BillCraft', X, y, { width: W, align: 'center', lineBreak: false })
    doc.text(`Page ${i + 1} of ${range.count}`, X, y, { width: W, align: 'right', lineBreak: false })
    doc.page.margins.bottom = keep
  }
}

module.exports = { renderPdf }
