// The grocery list as the browser holds it.
//
// Storage only. Not one price, not one comparison, not one saving is computed
// here: the list is POSTed to /api/list/price and the server answers with the
// receipt. That is the whole point of the split — see docs/GROCERY_LIST_PLAN.md
// §7 — because the same pricing has to run later for a digest email with no
// browser in the loop, and two copies of it would drift.
//
// KNOWN DUPLICATION, deliberately small
// -------------------------------------
// `server/data/list/mutate.js` holds the tested versions of add / setQty /
// remove / accept. The browser needs to change a list before it can send it, so
// the same four rules are restated here. They are bookkeeping on a keyed array
// — merge on `retailer:sku`, sum the quantity, accept at `buyQty` — and none of
// them touches money. When accounts land the list moves server-side and this
// file becomes a cache, at which point the duplication goes away rather than
// being maintained.
//
// EVERY ACCESS IS GUARDED. localStorage throws in a private window, comes back
// empty with site data cleared, and is absent in some embedded webviews. A
// shopping list that takes the page down with it when storage is unavailable
// would be a worse bug than losing the list.

const KEY = 'costofliving-au.list.v1'

const listeners = new Set()

/** The stored lines, or an empty list if anything at all is wrong with them. */
export function readList() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    // Validate on the way out, not on the way in: the payload may predate a
    // change, or have been edited by hand in devtools.
    return parsed.filter((l) => l && typeof l.retailer === 'string' && typeof l.sku === 'string'
      && Number.isInteger(l.qty) && l.qty >= 1)
      .map((l) => ({ id: `${l.retailer}:${l.sku}`, retailer: l.retailer, sku: l.sku, qty: l.qty }))
  } catch {
    return []
  }
}

export function writeList(lines) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines))
  } catch {
    // Out of quota, or storage denied. The list stays live in memory for this
    // page view; it just will not survive a reload.
  }
  for (const fn of listeners) fn(lines)
  return lines
}

/** Called whenever the list changes, so the masthead count and the page agree. */
export function onListChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const lineId = (retailer, sku) => `${retailer}:${sku}`

export const listCount = (lines = readList()) => lines.reduce((n, l) => n + l.qty, 0)

export const inList = (lines, retailer, sku) => lines.some((l) => l.id === lineId(retailer, sku))

/** Add, or add to what is already there. Mirrors mutate.js `addLine`. */
export function addToList(retailer, sku, qty = 1) {
  const lines = readList()
  const id = lineId(retailer, sku)
  const existing = lines.find((l) => l.id === id)
  return writeList(existing
    ? lines.map((l) => (l.id === id ? { ...l, qty: l.qty + qty } : l))
    : [...lines, { id, retailer, sku, qty }])
}

export function setListQty(id, qty) {
  const n = Math.floor(Number(qty))
  const lines = readList()
  return writeList(Number.isFinite(n) && n >= 1
    ? lines.map((l) => (l.id === id ? { ...l, qty: n } : l))
    : lines.filter((l) => l.id !== id))
}

export const removeFromList = (id) => writeList(readList().filter((l) => l.id !== id))

export const clearList = () => writeList([])

/**
 * Accept a recommendation: the line moves to the cheaper retailer's SKU at the
 * quantity the swap was costed for. Mirrors mutate.js `applyRecommendation`.
 *
 * `buyQty` and not the old quantity, because the saving on screen is the cost of
 * those packs. Carrying the old number over would bank a figure that was
 * calculated for a different shop.
 */
export function acceptRecommendation(id, rec) {
  if (!rec) return readList()
  const kept = readList().filter((l) => l.id !== id)
  const newId = lineId(rec.toRetailer, rec.toSku)
  const existing = kept.find((l) => l.id === newId)
  return writeList(existing
    ? kept.map((l) => (l.id === newId ? { ...l, qty: l.qty + rec.buyQty } : l))
    : [...kept, { id: newId, retailer: rec.toRetailer, sku: rec.toSku, qty: rec.buyQty }])
}
