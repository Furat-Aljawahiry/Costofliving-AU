// Pack size for canned & pantry goods, and whether two packs are the same.
//
// WHAT THE 29 NOV DISCOVERY CRAWL SHOWED (data/PANTRY_DISCOVERY.md §5.2)
// ---------------------------------------------------------------------
// The shelf price is the price of a fixed pack on both sides, as it is for
// snacks, so a pair in the same pack is compared on what you pay at the till.
//
//   Coles   "400g"             the total weight, on 864 of 874 canned rows.
//           "4 Pack"           a count and NO weight (net_size_uom is `ea`).
//   Woolies "400g"             the total weight.
//           "425g 5 pack"      the total weight and a count.
//           "125g x 4 pack"    a UNIT weight and a count — the pack is 500 g.
//           "4 pack"           a count only; the weight has to be implied.
//
// THE TRAP THIS MODULE EXISTS FOR
// ------------------------------
// `net_size_value` is present on 100% of rows at both retailers, and on a
// Woolworths multipack it is ONE UNIT, not the pack: all 46 `125g x 4 pack`
// rows in the canned sample carry net_size_value 0.125 kg. Coles states the
// total instead. Compared on net size, Woolworths' 4-pack of corn kernels
// ($2.80, really 500 g) matched Coles' single 125 g can ($0.85) and read as a
// 229% price difference. So the pack is read from `package_size_raw` here, and
// net size is never consulted. It is the same shape of bug as produce's
// "1kg priced per each" and meat's per-pack lines: the structured column looks
// authoritative and is not.
//
// The format strings are the retailers' own, and they are the same strings the
// snack shelves use, so the pack STRING is parsed by the snack parser rather
// than by a second copy of the same regexes — one parser, one bug surface.
import { parseSnackPack } from '../snacks/names.js'
import { CUP_OK, CUP_REFUSE } from '../meat/weights.js'

// 1%, as for snacks: a weight implied from the cup price is only as exact as
// the cent the cup price is rounded to. Two STATED weights must be equal.
export const IMPLIED_TOLERANCE = 0.01
const SAME_G = 0.5

/** `parseSnackPack`, kept behind a pantry name so callers do not import snacks. */
export const parsePantryPack = parseSnackPack

/**
 * Grams in the pack, where they came from, the count, and whether the three
 * numbers (price, grams, per-kg price) agree. Memoised per latest run.
 */
export function pantryWeight(p) {
  const latest = p.latest || {}
  const memo = p._pantryWeight
  if (memo && memo.runId === latest.runId) return memo
  const s = p.pantry || {}
  const price = latest.price > 0 ? latest.price : null
  const cupKg = latest.pricePerKg > 0 ? latest.pricePerKg : latest.pricePerL > 0 ? latest.pricePerL : cupFromUnit(latest)
  let grams = s.sizeG ?? null
  let source = s.sizeSource ?? null
  // A count-only pack ("4 Pack") states no weight anywhere. The cup price is
  // the one statement of weight the listing makes, so the pack is implied from
  // it — and an implied weight only ever compares within IMPLIED_TOLERANCE.
  if (grams == null && price && cupKg) {
    grams = (price / cupKg) * 1000
    source = 'implied'
  }
  const flags = []
  let mismatch = null
  if (source !== 'implied' && grams && price && cupKg) {
    const derived = price / (grams / 1000)
    mismatch = Math.abs(derived - cupKg) / cupKg
    if (mismatch > CUP_REFUSE) flags.push('CUP_MISMATCH')
    else if (mismatch > CUP_OK) flags.push('CUP_DRIFT')
  }
  if (grams == null) flags.push('NO_WEIGHT')
  const info = {
    runId: latest.runId,
    grams: grams != null ? Math.round(grams * 10) / 10 : null,
    source, count: s.count ?? null, unitG: s.unitG ?? null,
    cupKg, mismatchPct: mismatch != null ? Math.round(mismatch * 1000) / 10 : null, flags,
  }
  Object.defineProperty(p, '_pantryWeight', { value: info, writable: true, configurable: true, enumerable: false })
  return info
}

// The retailer's own cup price as $/kg where the crawler did not normalise it.
// Woolworths' count-only packs carry "$3.85 / 1KG" and no price_per_kg_aud,
// flagged CUP_PRICE_BASIS_MISMATCH because the package says "pack" and the cup
// says kilos.
const PER_KG = { '10G': 100, '100G': 10, '1KG': 1, '100ML': 10, '1L': 1 }
function cupFromUnit(o) {
  const f = PER_KG[String(o?.unitMeasure || '').toUpperCase().replace(/\s+/g, '')]
  return f && o.unitPrice > 0 ? o.unitPrice * f : null
}

export const fmtPantryG = (g) => (g == null ? 'no weight' : g >= 1000 ? `${Math.round(g / 10) / 100}kg` : `${Math.round(g)}g`)

/** Pantry goods are compared on the shelf price of an identical pack. */
export function pantryBasis(a, b) {
  return a?.price > 0 && b?.price > 0 ? 'pack' : null
}

/**
 * Is `b` the same pack as `a`?
 *
 * Two stated weights must be equal: 400 g, 410 g, 420 g and 425 g are all
 * standard can sizes on this shelf, so "close" is never good enough. A count
 * stated on both sides must agree. Two count-only packs of the same count ARE
 * the same pack, which is the one case snacks does not have.
 */
export function samePack(a, b) {
  const wa = pantryWeight(a), wb = pantryWeight(b)
  if (wa.count && wb.count && wa.count !== wb.count) return false
  if (wa.grams == null || wb.grams == null) {
    return !!(wa.count && wb.count && wa.count === wb.count)
  }
  if (wa.source !== 'implied' && wb.source !== 'implied') return Math.abs(wa.grams - wb.grams) < SAME_G
  return Math.abs(wa.grams - wb.grams) / Math.max(wa.grams, wb.grams) <= IMPLIED_TOLERANCE
}

/**
 * May these two listings be compared? The key has already said brand, tier,
 * form and every product word agree; this checks the numbers and the pack.
 */
export function pantryPackCompatible(a, b) {
  for (const [x, label] of [[a, 'this'], [b, 'the other']]) {
    const w = pantryWeight(x)
    if (w.flags.includes('CUP_MISMATCH')) {
      return { ok: false, reason: `${label} listing's unit price disagrees with its price ÷ pack weight by ${w.mismatchPct}% — not compared` }
    }
  }
  const wa = pantryWeight(a), wb = pantryWeight(b)
  if (wa.count && wb.count && wa.count !== wb.count) {
    return { ok: false, reason: `${wa.count}-pack vs ${wb.count}-pack — a different pack of the same product; shown, not compared` }
  }
  // One side a multipack, the other a single can, at the same weight: the 4 ×
  // 125 g corn kernels against one 125 g can is this pair, and it is the one
  // that read as 229% cheaper. Equal total weight does not make them one pack.
  if ((wa.count ?? 1) > 1 !== ((wb.count ?? 1) > 1)) {
    const say = (w) => (w.count > 1 ? `a ${w.count}-pack` : 'a single pack')
    return { ok: false, reason: `${say(wa)} vs ${say(wb)} — a different pack of the same product; shown, not compared` }
  }
  if (wa.grams == null || wb.grams == null) {
    if (wa.count && wb.count && wa.count === wb.count) return { ok: true, reason: null }
    return { ok: false, reason: 'no pack weight on one side, and no count to compare on — not compared' }
  }
  if (!samePack(a, b)) {
    return { ok: false, reason: `${fmtPantryG(wa.grams)} vs ${fmtPantryG(wb.grams)} — a different pack size of the same product; shown, not compared` }
  }
  return { ok: true, reason: null }
}

/** Partner order: the same pack first, then the cheaper, then stable by SKU. */
export function pantryPairOrder(product, x, y) {
  const mine = pantryWeight(product).grams ?? 0
  const d = (o) => Math.abs((pantryWeight(o).grams ?? 1e9) - mine)
  return d(x) - d(y) || (x.latest?.price ?? 1e9) - (y.latest?.price ?? 1e9) || String(x.sku).localeCompare(String(y.sku))
}

/** The measurement slot on a card: "400g", "4 × 125g", "5 pack · 425g". */
export function pantrySizeLabel(packageSizeRaw) {
  const p = parsePantryPack(packageSizeRaw)
  const unit = p.liquid ? 'mL' : 'g'
  const fmt = (g) => (g >= 1000 ? `${Math.round(g / 10) / 100}${p.liquid ? 'L' : 'kg'}` : `${Math.round(g)}${unit}`)
  if (p.unitG && p.count) return `${p.count} × ${fmt(p.unitG)}`
  if (p.count && p.grams) return `${p.count} pack · ${fmt(p.grams)}`
  if (p.count) return `${p.count} pack`
  if (p.grams) return fmt(p.grams)
  return String(packageSizeRaw || '').trim() || null
}
