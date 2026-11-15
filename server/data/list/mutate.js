// Changing a list, as pure functions.
//
// Every one of these takes a list and returns a new list. Nothing here prices
// anything, reads the archive, or mutates its argument: the caller re-prices
// afterwards with `priceList`. That split is what lets the whole feature be
// tested without an archive, and it is also what makes the same functions
// usable later against rows read from Postgres instead of from localStorage.
//
// THE LINE ID IS DERIVED, NOT GENERATED
// -------------------------------------
// `id` is `${retailer}:${sku}` — the same convention the products map already
// uses. Three things follow, all of them wanted:
//
//   * merging a duplicate add is an id lookup, not a scan with a tuple compare;
//   * a list serialises and round-trips through storage with no id allocator
//     and no risk of two devices minting the same id for different lines;
//   * the same list always produces the same receipt, which §4.4 of the plan
//     needs and the tests assert.
//
// The cost is that one SKU cannot appear twice in a list as two separate lines.
// That is the intended behaviour (D-add: a duplicate add sums the quantity),
// not a limitation worked around elsewhere.

/** The id for a line. Derived from what was clicked, so it is stable. */
export const lineId = ({ retailer, sku }) => `${retailer}:${sku}`

const clean = (lines) => (Array.isArray(lines) ? lines : [])

/** A whole number of one or more, or null when the input is not usable. */
function wholeQty(qty) {
  const n = Number(qty)
  return Number.isFinite(n) && Math.floor(n) >= 1 ? Math.floor(n) : null
}

/**
 * Add a line, or add to the one already there.
 *
 * A second add of the same SKU sums the quantity rather than creating a second
 * line: two "Brushed Potatoes 2 kg" lines on one receipt is not what anyone
 * means by adding it twice, and it would double the same recommendation.
 */
export function addLine(lines, { retailer, sku, qty = 1 }) {
  const n = wholeQty(qty)
  if (!retailer || !sku || n == null) return clean(lines)
  const id = lineId({ retailer, sku })
  const existing = clean(lines).find((l) => l.id === id)
  if (existing) {
    return clean(lines).map((l) => (l.id === id ? { ...l, qty: l.qty + n } : l))
  }
  return [...clean(lines), { id, retailer, sku, qty: n }]
}

/** Set a line's quantity. Zero or less removes it, which is what a stepper does. */
export function setQty(lines, id, qty) {
  const n = wholeQty(qty)
  if (n == null) return removeLine(lines, id)
  return clean(lines).map((l) => (l.id === id ? { ...l, qty: n } : l))
}

export function removeLine(lines, id) {
  return clean(lines).filter((l) => l.id !== id)
}

/**
 * Accept a recommendation (D6): re-point the line at the cheaper retailer's SKU.
 *
 * The quantity becomes `buyQty` — the number of the other retailer's packs the
 * swap actually costed. Keeping the old quantity would show a saving that was
 * calculated for a different shop: the whole point of D3 is that the figure is
 * the real cost of the real packs.
 *
 * `receipt` is passed in because the recommendation lives on the priced
 * receipt, not on the stored list. Re-pointing onto a SKU already in the list
 * merges, exactly as a duplicate add does.
 */
export function applyRecommendation(lines, id, receipt) {
  const rec = receipt?.recommendations?.find((r) => r.lineId === id)
  if (!rec) return clean(lines)
  const without = removeLine(lines, id)
  return addLine(without, { retailer: rec.toRetailer, sku: rec.toSku, qty: rec.buyQty })
}

/**
 * Accept every recommendation on a receipt, best saving first.
 *
 * Applied in the receipt's own order, which is saving descending — so if two
 * lines would land on the same counterpart SKU, the result is the same whatever
 * order the caller iterated in.
 */
export function applyAllRecommendations(lines, receipt) {
  return (receipt?.recommendations ?? []).reduce(
    (acc, rec) => applyRecommendation(acc, rec.lineId, receipt),
    clean(lines),
  )
}
