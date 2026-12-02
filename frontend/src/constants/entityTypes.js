// Client legal entity types offered in the contract editor (stored by value).
// Mirrors ENTITY_TYPES in backend/src/documents/format.js.
export const ENTITY_TYPE_OPTIONS = [
  { value: 'corporation',         label: 'Corporation' },
  { value: 'llc',                 label: 'LLC' },
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'non_profit',          label: 'Non-Profit' },
  { value: 'partnership',         label: 'Partnership' },
]

/** 'llc' → 'LLC'; unknown (older free text) values are shown as they are. */
export function entityTypeLabel(value) {
  return ENTITY_TYPE_OPTIONS.find(o => o.value === value)?.label || String(value || '')
}
