// The grocery list, priced: a receipt grouped by store, with the savings that
// are real enough to act on.
//
// Plan: docs/GROCERY_LIST_PLAN.md. The decisions this file implements, and why
// they are not negotiable here:
//
//   D1  A line is (retailer, sku, qty) where qty counts THAT size. Cost is
//       qty x shelf price. Shelf price is present on every row; per-kg is not
//       (92.8% at Woolworths, 99.6% at Coles), so pricing on the unit rate
//       would leave lines unpriceable for no gain.
//   D2  The receipt is grouped by store, one subtotal each. Lines keep the
//       retailer they were added from.
//   D3  A saving is the cost of the REAL swap: enough of the counterpart to get
//       at least as much, packs rounded up. Never a modelled rate difference,
//       because that is not a number anyone can pay at a till.
//   D5  A line that has left the shelf is kept, flagged, and left OUT of the
//       subtotal, which states how many lines it covers.
//   D8  No retailer is named in this file. Sections come from the lines.
//
// WHAT THIS FILE IS NOT ALLOWED TO DO
// -----------------------------------
// It never decides whether two products may be compared, and never computes a
// percentage delta. Both belong to matching/index.js, whose `delta` carries the
// comment "a client that can derive it can derive it for a pair that must not
// be compared" — and this module is, for that purpose, a client. It reads
// `match.comparable` as a permission and stops if it is false. Everything it
// adds on top is arithmetic about pack counts and money.
import { bestBasisOf, priceOn, basisLabel } from '../basis.js'
import { netAmount, amountLabel } from '../size.js'

// A swap may not force you to buy half again as much as you wanted. 1.5 is not
// a new number: meat/weights.js already pairs SKUs within a 1.5x size band, and
// a second, different size tolerance in the same codebase would be a bug
// waiting to happen.
export const OVERSHOOT_BAND = 1.5

// One cent. The point is not the threshold, it is that a zero saving is not a
// saving: a third of comparable pairs in the archive are priced identically at
// both retailers (46 of 146 produce, 125 of 288 meat on 2026-11-14), so without
// this floor the receipt would recommend a trip across town to save nothing.
export const SAVING_FLOOR_CENTS = 1

// Money is integer cents everywhere inside this module and is converted once,
// at the edge, by the caller that formats it. A float cent error that renders a
// $0.00 saving as "SAVE $0.01" is exactly the class of wrongness this project
// treats as a bug rather than a rounding detail.
export const toCents = (aud) => {
  const n = Number(aud)
  return aud == null || !Number.isFinite(n) ? null : Math.round(n * 100)
}

const STATUS = {
  priced: 'priced',
  notOnShelf: 'not-on-shelf',
  noPrice: 'no-price',
  unknown: 'unknown',
  invalid: 'invalid',
}

/**
 * Why this line carries no comparison, taken verbatim from the matcher.
 *
 * The string is NOT rewritten here or in the client. It is written next to the
 * rule that produced it ("priced per ea here and per kg there — only comparable
 * through an approximate weight, which we do not measure"), and a paraphrase
 * three layers away would drift from the rule it describes.
 *
 * `matchesFor` already returns matches sorted by retailer and has already chosen
 * which of a match's own failures to explain, so taking the first match with a
 * reason is deterministic.
 */
function notComparableReason(matches) {
  if (!matches?.length) return 'no counterpart found at another retailer'
  return matches.find((m) => m.notComparableReason)?.notComparableReason ?? null
}

/**
 * The real swap for one line against one match, or null when there is not one.
 *
 * `want` and `unit` are normalised g / mL / count (size.js), so this is integer
 * arithmetic: `Math.ceil` on floats would occasionally buy an extra pack for no
 * reason, and a receipt that disagrees with itself between reloads is worse
 * than one that shows no saving.
 */
export function swapFor(line, product, match) {
  if (!match?.comparable || !match.comparison) return null   // a permission, not a preference
  const other = match.comparison.other
  if (!other) return null

  const mine = netAmount(product)
  const theirs = netAmount(other)
  // Never seen in the archive — net size is present on both sides of all 434
  // comparable pairs — but a listing with no size cannot be swapped, and
  // guessing one would be an estimate presented as a measurement.
  if (!mine || !theirs || mine.unit !== theirs.unit) return null

  const want = mine.value * line.qty
  const buyQty = Math.ceil(want / theirs.value)          // you cannot buy half a pack
  const got = theirs.value * buyQty
  if (got > want * OVERSHOOT_BAND) return null           // would force too much extra

  const buyUnitPrice = toCents(other.latest?.price)
  if (buyUnitPrice == null || line.lineCost == null) return null

  const swapCost = buyUnitPrice * buyQty
  const saving = line.lineCost - swapCost
  if (saving < SAVING_FLOOR_CENTS) return null

  const overshoot = got - want
  return {
    toRetailer: match.retailer,
    toSku: other.sku,
    toName: other.displayName || other.name || null,
    toSize: other.packageSize || amountLabel(theirs),
    buyQty,
    buyUnitPrice,
    swapCost,
    saving,
    // Disclosed on screen, always. A saving that requires buying more than you
    // wanted is still a saving, but not a silent one.
    overshoot,
    overshootLabel: overshoot > 0 ? amountLabel({ value: overshoot, unit: mine.unit }) : null,
    basis: match.comparison.basis,
  }
}

// Every line carries the same keys whatever its status, so a consumer never has
// to tell `undefined` from `null` to know whether a line has a price. The page
// reads `status` and formats; it does not probe for missing fields.
const NOTHING_TO_OFFER = { compared: false, recommendation: null, alternativeSwaps: [] }
const UNPRICED = { unitPrice: null, lineCost: null, ...NOTHING_TO_OFFER }

/** One line, priced, with its comparison and any swap worth offering. */
function priceLine(line, getProduct) {
  const base = { id: line.id, retailer: line.retailer, sku: line.sku, qty: line.qty }

  if (!Number.isInteger(line.qty) || line.qty < 1) {
    return { ...base, ...UNPRICED, status: STATUS.invalid, reason: 'quantity must be a whole number of one or more' }
  }

  const p = getProduct(line.retailer, line.sku)
  if (!p) {
    return { ...base, ...UNPRICED, status: STATUS.unknown, reason: 'we have no record of this product' }
  }

  const amount = netAmount(p)
  const basis = bestBasisOf(p.latest)
  const descriptive = {
    name: p.displayName || p.name || null,
    size: p.packageSize || amountLabel(amount),
    imageUrl: p.imageUrl ?? null,
    category: p.crawlCategory ?? null,
    unitRate: basis ? toCents(priceOn(p.latest, basis)) : null,
    unitRateBasis: basis ? basisLabel(basis) : null,
    capturedAt: p.latest?.capturedAt ?? null,
  }

  // D5. `isLive === false` means this SKU was not in its retailer's newest
  // usable run — it has not been seen on that shelf today. `isLive === null`
  // means the loader had no run to judge against, which is not the same claim,
  // so it is not treated as absent.
  if (p.isLive === false || p.latest?.isAvailable === false) {
    return {
      ...base, ...descriptive,
      status: STATUS.notOnShelf,
      unitPrice: toCents(p.latest?.price),
      lineCost: null,
      lastSeen: p.lastSeen ?? p.latest?.capturedAt ?? null,
      reason: p.isLive === false ? 'not on the shelf in the latest capture' : 'listed as unavailable at capture',
      ...NOTHING_TO_OFFER,
    }
  }

  const unitPrice = toCents(p.latest?.price)
  if (unitPrice == null) {
    return {
      ...base, ...descriptive, ...UNPRICED,
      status: STATUS.noPrice,
      reason: 'the capture recorded no shelf price for this line',
    }
  }

  const priced = { ...base, ...descriptive, status: STATUS.priced, unitPrice, lineCost: unitPrice * line.qty }
  const matches = p.matches ?? []
  const comparable = matches.filter((m) => m.comparable && m.comparison)

  // Every comparable match is costed, and the best saving wins. Ties break on
  // retailer name so the same list always produces the same receipt.
  const swaps = comparable
    .map((m) => swapFor(priced, p, m))
    .filter(Boolean)
    .sort((a, b) => b.saving - a.saving || a.toRetailer.localeCompare(b.toRetailer))

  if (!comparable.length) {
    return { ...priced, ...NOTHING_TO_OFFER, notComparableReason: notComparableReason(matches) }
  }

  // Compared, and nothing to offer: either we are already the cheapest, the
  // prices are identical, or the only cheaper pack would overshoot. Saying
  // which is the difference between "we checked" and "we said nothing".
  if (!swaps.length) {
    const dearer = comparable.some((m) => m.comparison.delta?.cheaper === m.retailer)
    return {
      ...priced, compared: true, recommendation: null, alternativeSwaps: [],
      verdict: dearer ? 'no-better-swap' : comparable.some((m) => m.comparison.delta?.cheaper === null) ? 'same-price' : 'cheapest-here',
    }
  }

  return { ...priced, compared: true, recommendation: swaps[0], alternativeSwaps: swaps.slice(1) }
}

/**
 * Price a whole list.
 *
 * `getProduct(retailer, sku)` is injected rather than imported so this stays a
 * pure function of its inputs: the tests drive it with hand-built products and
 * never load the archive, and the same module will later be handed rows read
 * from Postgres instead of from the in-memory index.
 */
export function priceList(lines, { getProduct }) {
  const all = (Array.isArray(lines) ? lines : []).map((line) => priceLine(line, getProduct))

  // D2. Sections come from the lines present, never from a list of retailers:
  // a third retailer appears here the day its crawler does, with no change to
  // this file. Order is most lines first, then retailer name, so the shop you
  // are mainly doing leads and the order never wobbles.
  const byRetailer = new Map()
  for (const l of all) {
    if (!byRetailer.has(l.retailer)) byRetailer.set(l.retailer, [])
    byRetailer.get(l.retailer).push(l)
  }
  const sections = [...byRetailer.entries()]
    .map(([retailer, ls]) => {
      const pricedLines = ls.filter((l) => l.status === STATUS.priced)
      return {
        retailer,
        lines: ls,
        subtotal: pricedLines.reduce((s, l) => s + l.lineCost, 0),
        pricedLines: pricedLines.length,
        totalLines: ls.length,
      }
    })
    .sort((a, b) => b.totalLines - a.totalLines || a.retailer.localeCompare(b.retailer))

  const recommendations = all
    .filter((l) => l.recommendation)
    .map((l) => ({ lineId: l.id, from: l.retailer, ...l.recommendation }))
    .sort((a, b) => b.saving - a.saving || String(a.lineId).localeCompare(String(b.lineId)))

  const notComparedLines = all.filter((l) => l.status === STATUS.priced && l.compared === false)
  const byReason = new Map()
  for (const l of notComparedLines) {
    const r = l.notComparableReason ?? 'not compared'
    byReason.set(r, (byReason.get(r) ?? 0) + 1)
  }

  // The newest capture any line on this receipt was priced from. The page shows
  // it because a total is only as current as the run behind it.
  const capturedAt = all
    .map((l) => l.capturedAt ?? l.lastSeen ?? null)
    .filter(Boolean)
    .sort()
    .pop() ?? null

  return {
    sections,
    total: sections.reduce((s, x) => s + x.subtotal, 0),
    recommendations,
    savingsTotal: recommendations.reduce((s, r) => s + r.saving, 0),
    notCompared: {
      count: notComparedLines.length,
      byReason: [...byReason.entries()]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)),
    },
    coverage: {
      lines: all.length,
      priced: all.filter((l) => l.status === STATUS.priced).length,
      notOnShelf: all.filter((l) => l.status === STATUS.notOnShelf).length,
      unpriceable: all.filter((l) => l.status === STATUS.noPrice || l.status === STATUS.unknown || l.status === STATUS.invalid).length,
      compared: all.filter((l) => l.compared === true).length,
      withSaving: recommendations.length,
    },
    capturedAt,
  }
}

export { STATUS }
