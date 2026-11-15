// How much is in the pack, normalised so two listings can be compared by size.
//
// This exists for one caller: the grocery list's swap arithmetic
// (`list/price.js`), which has to answer "how many of the other retailer's
// packs get me at least as much as the one I put on my list". That needs a
// single number per listing in a single unit, which `netSizeValue` +
// `netSizeUom` almost are.
//
// WHY NOT `packWeightGrams` (matching/index.js)
// ---------------------------------------------
// It looks like the same function and is not. It is load-bearing inside
// `packCompatible`: it reads the pack weight out of the product NAME first
// (`nameWeight`) because that is the only place a bulk-weight-priced-per-each
// line gives itself away, it deliberately returns null below PACK_GRAMS, and it
// answers only in grams. Widening it would change which pairs are comparable
// across the whole site. So this is a second, narrower function, and that one
// keeps its behaviour exactly.
//
// THE UNIT VOCABULARY IS SMALL, because the crawler already normalised it.
// Measured over the 2,630 products in the archive on 2026-11-15:
//
//   kg  2224     ea  395     L  10     (empty)  1
//
// `net_size_value` is already expressed in those units — a 500 g pack is
// `0.5 kg`, not `500 g` — so there is no gram/kilogram parsing to do here, and
// the 14 most common value+unit combinations are all `kg | 0.x` or `ea | 1`.

// The normalised unit each listing is reduced to. Grams and millilitres rather
// than kilograms and litres so the arithmetic stays in integers for the common
// case (0.35 kg -> 350 g), which keeps `ceil` honest: in floats,
// `Math.ceil(0.35 / 0.05)` is not reliably 7.
const TO = {
  kg: { unit: 'g', factor: 1000 },
  g: { unit: 'g', factor: 1 },
  l: { unit: 'ml', factor: 1000 },
  ml: { unit: 'ml', factor: 1 },
  ea: { unit: 'ct', factor: 1 },
  each: { unit: 'ct', factor: 1 },
}

/**
 * The net amount of one listing, or null when the capture did not record one.
 *
 * Returns `{ value, unit }` where unit is 'g' | 'ml' | 'ct'. Null is a real
 * answer and the caller must handle it: one row in the archive carries an empty
 * `net_size_uom`, and a listing with no size cannot take part in a swap.
 *
 * `value` is rounded to the nearest whole g/ml/count. Pack sizes in this data
 * are given to at most two decimal places of a kilogram (10 g), so rounding
 * cannot lose a real distinction, and it removes the float noise that would
 * otherwise reach `Math.ceil`.
 */
export function netAmount(p) {
  if (!p) return null
  const raw = Number(p.netSizeValue)
  if (!Number.isFinite(raw) || raw <= 0) return null
  const t = TO[String(p.netSizeUom ?? '').trim().toLowerCase()]
  if (!t) return null
  const value = Math.round(raw * t.factor)
  return value > 0 ? { value, unit: t.unit } : null
}

/** Are two listings measured on the same normalised unit? */
export function sameUnit(a, b) {
  const x = netAmount(a), y = netAmount(b)
  return !!x && !!y && x.unit === y.unit
}

/** "500 g" / "1.5 L" / "2 ea" — how a normalised amount is written on screen. */
export function amountLabel(amount) {
  if (!amount) return null
  const { value, unit } = amount
  if (unit === 'ct') return `${value} ea`
  if (unit === 'g') return value >= 1000 ? `${+(value / 1000).toFixed(2)} kg` : `${value} g`
  return value >= 1000 ? `${+(value / 1000).toFixed(2)} L` : `${value} mL`
}
