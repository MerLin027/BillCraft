/**
 * Map Mongoose errors to the right HTTP status instead of a blanket 500.
 *  - ValidationError (bad enum value, missing required field) → 400
 *  - CastError (malformed ObjectId in the URL)              → 404, same as a record that doesn't exist
 *  - anything else                                          → 500
 */
module.exports = function sendDbError(res, err, label, notFoundMessage = 'Not found.') {
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map(e => e.message)
    return res.status(400).json({ error: details[0] || 'Invalid data.' })
  }
  if (err?.name === 'CastError') {
    return res.status(404).json({ error: notFoundMessage })
  }
  console.error(label, err)
  return res.status(500).json({ error: 'Server error.' })
}
