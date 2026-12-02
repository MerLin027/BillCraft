/**
 * One-time migration: rewrites every generation's status into the single
 * vocabulary in src/utils/statuses.js.
 *
 *   Invoices:  Pending/pending/draft → pending, Paid → paid, Overdue → overdue
 *   Contracts: pending → draft, active → sent, paid → signed, expired → expired
 *
 * Safe to run more than once (already-canonical records are left alone).
 *
 * Usage (from backend/, uses MONGO_URI from backend/.env or the environment):
 *   node scripts/migrate-statuses.js            # dry run: report only
 *   node scripts/migrate-statuses.js --apply    # write the changes
 */
const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true })
const mongoose = require('mongoose')
const Generation = require('../src/models/Generation')
const { normalizeStatus } = require('../src/utils/statuses')

const apply = process.argv.includes('--apply')
const uri = process.env.MONGO_URI
if (!uri) {
  console.error('MONGO_URI is not set.')
  process.exit(1)
}

async function main() {
  await mongoose.connect(uri)
  const { host, name } = mongoose.connection
  console.log(`Database: ${name} on ${host}${apply ? '' : '  (dry run — nothing will be written)'}`)

  const docs = await Generation.find({}, { type: 1, status: 1 }).lean()
  const changes = new Map()
  const ops = []
  for (const d of docs) {
    const next = normalizeStatus(d.type, d.status)
    if (next === d.status) continue
    const key = `${d.type}: ${JSON.stringify(d.status ?? null)} → ${next}`
    changes.set(key, (changes.get(key) || 0) + 1)
    // Match the old value too, so a status changed meanwhile isn't overwritten.
    ops.push({ updateOne: { filter: { _id: d._id, status: d.status }, update: { $set: { status: next } } } })
  }

  console.log(`${docs.length} generations checked, ${ops.length} need a new status.`)
  for (const [key, n] of changes) console.log(`  ${key}: ${n}`)

  if (apply && ops.length) {
    const result = await Generation.bulkWrite(ops, { ordered: false })
    console.log(`Updated ${result.modifiedCount} generations.`)
  } else if (ops.length) {
    console.log('Run again with --apply to write these changes.')
  }
}

main()
  .catch(err => { console.error('Migration failed:', err.message); process.exitCode = 1 })
  .finally(() => mongoose.disconnect())
