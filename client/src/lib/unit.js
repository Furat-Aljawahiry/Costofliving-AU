// Comparing unit prices honestly.
//
// The crawlers record a unit price against whatever basis the retailer printed
// on the shelf label: "$4.50/1kg", "$0.21/10g", "$1.90/100mL", "$0.36/1ea".
// Across one aisle those bases are mixed — in Canned & pantry a single aisle
// carries 1kg, 100g, 10g, 1L, 100mL, 10mL, 1ea AND 100ea, in both letter cases
// (`100G` and `100g` are the same basis spelled twice).
//
// So a raw `unitPrice` comparison is meaningless: $0.21/10g minced ginger is
// $21.00/kg and sorts "cheaper" than $1.33/kg carrots. Every ordering that
// claims to be per-unit goes through here first.
//
// Two numbers never compare across families — a price per kilo and a price per
// each answer different questions — so a family rank orders the groups and the
// normalised price orders within them. `lib/cheapest.js` applies the same idea
// to the crawler's own `unitBasis` field via `basisFamily`.

// How many of the label's unit make up one canonical unit (kg, L, each).
const PER_CANONICAL = {
  KG: 1, G: 1000,          // grams per kilogram
  L: 1, ML: 1000,          // millilitres per litre
  EA: 1,
};
const FAMILY_OF = { KG: "kg", G: "kg", L: "l", ML: "l", EA: "ea" };

// Families in the order a mixed list should read: by weight, then by volume,
// then by the piece, then anything we could not parse.
export const FAMILY_RANK = { kg: 0, l: 1, ea: 2, "": 3 };
export const FAMILY_LABEL = { kg: "per kilo", l: "per litre", ea: "each", "": "unpriced" };

/**
 * Normalise one observation's unit price onto its canonical basis.
 * "$0.21/10g" -> { family: "kg", value: 21, basis: "kg" }
 * "$4.50/1kg" -> { family: "kg", value: 4.5, basis: "kg" }
 * "$1.90/100mL" -> { family: "l", value: 19, basis: "L" }
 * Returns family "" when there is nothing comparable to sort on.
 */
export function normaliseUnitPrice(obs) {
  if (!obs) return { family: "", value: null, basis: null };

  // The server already derives these where it can; they are canonical by name.
  if (obs.pricePerKg != null) return { family: "kg", value: obs.pricePerKg, basis: "kg" };
  if (obs.pricePerL != null) return { family: "l", value: obs.pricePerL, basis: "L" };
  if (obs.pricePerEach != null) return { family: "ea", value: obs.pricePerEach, basis: "ea" };

  // Otherwise parse the shelf label: a count, then a unit, in either case.
  const price = obs.unitPrice;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(kg|g|l|ml|ea)\s*$/i.exec(obs.unitMeasure || "");
  if (price == null || !m) return { family: "", value: null, basis: null };

  const count = Number(m[1]);
  const unit = m[2].toUpperCase();
  const family = FAMILY_OF[unit];
  if (!family || !count) return { family: "", value: null, basis: null };

  // price is per `count` of `unit`; scale to one canonical unit.
  const value = price * (PER_CANONICAL[unit] / count);
  return { family, value, basis: family === "l" ? "L" : family };
}

/**
 * Comparator for "cheapest per unit": weight first, then volume, then each,
 * cheapest within the family, unparseable last. Pass an accessor that returns
 * the observation to compare.
 */
export function byUnitPrice(obsOf) {
  return (a, b) => {
    const x = normaliseUnitPrice(obsOf(a));
    const y = normaliseUnitPrice(obsOf(b));
    const fr = FAMILY_RANK[x.family] - FAMILY_RANK[y.family];
    if (fr !== 0) return fr;
    if (x.value == null) return y.value == null ? 0 : 1;
    if (y.value == null) return -1;
    return x.value - y.value;
  };
}

/** The crawler's own `unitBasis` ("kg" | "l" | "ea") mapped to a family. */
export const basisFamily = (basis) => {
  const b = (basis || "").toLowerCase();
  return b === "kg" || b === "l" || b === "ea" ? b : "";
};

/** Comparator for rows that already carry a canonical `unitBasis`/`unitPrice`. */
export function byBasisUnitPrice(rowOf) {
  return (a, b) => {
    const x = rowOf(a), y = rowOf(b);
    const fr = FAMILY_RANK[basisFamily(x?.unitBasis)] - FAMILY_RANK[basisFamily(y?.unitBasis)];
    if (fr !== 0) return fr;
    return (x?.unitPrice ?? Infinity) - (y?.unitPrice ?? Infinity);
  };
}

/** Which families a set of rows actually spans, in reading order. */
export function familiesPresent(items, obsOf) {
  const seen = new Set();
  for (const it of items) seen.add(normaliseUnitPrice(obsOf(it)).family);
  return [...seen].sort((a, b) => FAMILY_RANK[a] - FAMILY_RANK[b]);
}
