// The canned & pantry match key.
//
//   pantry:<brand>:<token.token...>
//
// e.g. pantry:house:australian.diced.tomato ·
//      pantry:ardmona:diced.rich.thick.tomato ·
//      pantry:house_value:brine.tuna
//
// `brand` is the maker — or, for an own label, its TIER (`house`,
// `house_value`, `house_premium`, `house_organic`, `house_freefrom`) rather
// than the retailer. That is the whole point of this shelf: Coles' own diced
// tomatoes and Woolworths' own diced tomatoes share a key, while Coles Finest
// and Woolworths Essentials do not. Branded lines still only ever find the
// same brand, as on the snack shelf.
//
// THE FORM IS NOT IN THE KEY, AND WAS TAKEN OUT ON 29 NOV
// ------------------------------------------------------
// It was: `pantry:<brand>:<form>:<words>`, where the packed form (can, jar,
// bottle, pouch, dry) separated a can of chickpeas from a bag of dried ones,
// which carry identical content words. The form came from the name when the
// name said it and from the retailer's shelf otherwise — and the two shelf
// taxonomies disagree far too often for that to be safe:
//
//   Coles "Olive"              -> jar     Woolworths "COOKING OILS"  -> bottle
//   Coles "Syrups & Toppings"  -> jar     Woolworths "SUGAR"         -> dry
//   Coles "Packet Seasonings"  -> dry     Woolworths "SAUCES"        -> bottle
//
// So "Woolworths Extra Virgin Olive Oil 500mL" and Coles' own "Extra Virgin
// Olive Oil 500mL" — the same words, the same pack, the same own-label tier —
// did not share a key, and neither did golden syrup, maple syrup, lemon juice
// or white vinegar. A field the retailers do not agree on cannot be part of
// what makes two listings the same product.
//
// The distinction it existed for is kept, by the ordinary rule that an unknown
// word stays in the key: `dried` and `dry` are no longer consumed as form
// words, so "Dried Chickpeas" carries `dried` and the can does not. That is a
// claim the product's own name makes, not one its shelf makes.
//
// `form` is still parsed and still shown on the page; it just has no say in
// what counts as the same product.
//
// The PACK is not in the key — one side may state only a count and the other
// only a weight — it is checked when a pair is compared (weights.js), and only
// an identical pack is compared.
//
// `organic` is appended, as it is for produce, so an organic line never
// price-compares with a conventional one whatever its brand.

export function pantryKeyFor(p) {
  const s = p.pantry
  if (!s || s.kind !== 'pantry') {
    return { key: null, group: null, variety: null, source: 'pantry', kind: s?.kind || 'unparsed' }
  }
  const body = s.tokens.length ? s.tokens.join('.') : 'plain'
  const parts = [`pantry:${s.brand}:${body}`]
  if (p.isOrganic) parts.push('organic')
  const key = parts.join(':')
  // The group is the key: "related products" on this shelf means the same
  // product in another pack, which is what the key already identifies.
  return { key, group: key, variety: body, source: 'pantry', kind: 'pantry' }
}
