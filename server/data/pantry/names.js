// A canned or pantry product name, pulled apart.
//
//   parsePantryName("Woolworths Diced Australian Tomatoes", {
//     retailer: 'woolworths', brand: 'Woolworths',
//     packageSize: '400g', subcategory: 'CANNED VEGETABLES' })
//     -> { brand: 'house', tier: 'house', form: 'can',
//          tokens: ['australian', 'diced', 'tomato'], kind: 'pantry', ... }
//
// and the Coles row it has to agree with:
//
//   parsePantryName("Australian Diced Tomatoes", {
//     retailer: 'coles', brand: 'Coles', packageSize: '400g',
//     subcategory: 'Canned Vegetables' })
//     -> { brand: 'house', form: 'can', tokens: ['australian','diced','tomato'] }
//
// The rules, in order:
//   1. Scope. A row from a shelf the ruling excludes — drinks, snacks,
//      supplements — is `out_of_scope` and is never keyed (lexicon.js).
//   2. Brand. The brand column, canonicalised, with a parent company replaced
//      by the sub-brand the name opens with. An own label becomes its TIER
//      (`house`, `house_value`, ...) and NOT `house-<retailer>`, which is the
//      one thing that makes this shelf's cross-retailer rule work. The brand
//      phrase is then cut from the front of the name: Woolworths repeats it
//      there, Coles does not.
//   3. Pack and count, from `package_size_raw` (weights.js). Never from
//      `net_size_value`, which on a Woolworths multipack is one unit.
//   4. Phrases to single tokens, then the packed form (can / jar / bottle /
//      pouch / dry) from the name, else from the retailer's subcategory.
//   5. Whatever is left, singular, packaging words out, deduplicated, sorted.
//      An unknown word is kept, so it can only cost a match.
//
// WHY THE BRAND IS CUT BEFORE SINGULARISING, AND NOT AFTER
// -------------------------------------------------------
// `singular('woolworths')` is `woolworth`, which no longer matches the brand
// column, so a token filter built from the brand lets the brand word through
// and EVERY Woolworths own-label row fails to key. The discovery prototype
// scored zero own-label pairs until this was fixed
// (data/PANTRY_DISCOVERY.md §5.6). The brand phrase is removed from the name
// string first, and the token filter is a second net, not the only one.
import {
  HOUSE_TIERS, OUT_OF_SCOPE_SUBCATEGORY, OUT_OF_SCOPE_NAME, BRAND_ALIASES, BRAND_WITH_LINE,
  PARENT_BRANDS, SUB_BRANDS, PHRASES, FORM_WORDS, FORM_ALIAS, FORM_FROM_SUBCATEGORY, FORM_FROM_TOKEN,
  SHELF_FROM_SUBCATEGORY,
  IGNORABLE, DEFAULT_WORDS, REDUNDANT_IN_FORM, REDUNDANT_WITH, BRAND_WORDS,
} from './lexicon.js'
import { parsePantryPack } from './weights.js'

export const norm = (s) => String(s || '')
  .toLowerCase()
  .replace(/[’'`]/g, '')
  .replace(/[éè]/g, 'e')
  .replace(/&/g, ' and ')
  .replace(/(\d)\s*%/g, '$1pct ')
  .replace(/[^a-z0-9.\s]/g, ' ')
  .replace(/(^|\s)\.|\.(\s|$)/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const compactBrand = (s) => norm(s).split(' ').filter((w) => w && w !== 'and').join('')

const IRREGULAR = {
  tomatoes: 'tomato', potatoes: 'potato', peaches: 'peach', cherries: 'cherry', berries: 'berry',
  strawberries: 'strawberry', raspberries: 'raspberry', cranberries: 'cranberry', lychees: 'lychee',
  beans: 'bean', peas: 'pea', lentils: 'lentil', kernels: 'kernel', pieces: 'piece', slices: 'slice',
  halves: 'half', chunks: 'chunk', noodles: 'noodle', soups: 'soup', leaves: 'leaf', loaves: 'loaf',
  anchovies: 'anchovy', olives: 'olive', chillies: 'chilli', chilies: 'chilli', herbs: 'herb',
  spices: 'spice', mangoes: 'mango', tunas: 'tuna', sardines: 'sardine', mussels: 'mussel',
  oysters: 'oyster', segments: 'segment', spears: 'spear', shoots: 'shoot', sprouts: 'sprout',
}
function singular(t) {
  if (IRREGULAR[t]) return IRREGULAR[t]
  if (t.includes('_') || /\d/.test(t)) return t
  if (t.length >= 4 && /s$/.test(t) && !/(ss|us|is|ous)$/.test(t)) return t.slice(0, -1)
  return t
}

const FORM_LIST = Object.entries(FORM_WORDS)
  .flatMap(([form, words]) => words.map((w) => [FORM_ALIAS[form] || form, w]))
  .sort((a, b) => b[1].length - a[1].length)

/** The own-label tier for a brand, or null for a branded line. */
export function tierOf(brandNorm) {
  for (const [tier, brands] of Object.entries(HOUSE_TIERS)) {
    if (brands.includes(brandNorm)) return tier
  }
  return null
}

// Cut `brand` from the front of `s` (both normalised), word by word on the
// compacted text, so "john west" in the name removes brand "johnwest".
function stripLeading(s, compact) {
  if (!compact) return s
  const words = s.split(' ')
  let acc = ''
  for (let i = 0; i < words.length && acc.length < compact.length; i++) {
    if (words[i] === 'and') continue
    acc += words[i]
    if (acc === compact) return words.slice(i + 1).join(' ')
  }
  return s
}

const inScope = (subcategory, name) =>
  !OUT_OF_SCOPE_SUBCATEGORY.some((re) => re.test(subcategory)) && !OUT_OF_SCOPE_NAME.some((re) => re.test(name))

export function parsePantryName(rawName, ctx = {}) {
  let s = norm(rawName)
  const sub = norm(ctx.subcategory)
  const brandNorm = norm(ctx.brand)
  let compact = compactBrand(ctx.brand)
  const line = []
  const brandWords = new Set(brandNorm.split(' ').filter((w) => w.length > 1))

  // 1. Scope.
  const scoped = inScope(sub, s)

  // 2. Brand, and the tier for an own label.
  const tier = tierOf(brandNorm)
  s = stripLeading(s, compact)
  if (BRAND_WITH_LINE[compact]) {
    line.push(...BRAND_WITH_LINE[compact].line)
    for (const w of BRAND_WITH_LINE[compact].line) brandWords.delete(w)
    compact = compactBrand(BRAND_WITH_LINE[compact].brand)
    s = stripLeading(s, compact)
  }
  if (PARENT_BRANDS.includes(compact)) {
    for (const [phrase, subBrand] of Object.entries(SUB_BRANDS).sort((a, b) => b[0].length - a[0].length)) {
      if (s === phrase || s.startsWith(`${phrase} `)) {
        compact = subBrand
        s = s.slice(phrase.length).trim()
        for (const w of phrase.split(' ')) brandWords.add(w)
        break
      }
    }
  }
  // A second leading copy of the brand goes too: Woolworths sometimes writes
  // the brand twice around a sub-range.
  s = stripLeading(s, compact)
  const brand = tier || BRAND_ALIASES[compact] || compact || null
  const brandCompact = tier ? null : compact
  for (const w of BRAND_WORDS[brand] || []) brandWords.add(w)
  // Singular forms of the brand's words, so the filter in step 5 survives
  // singularisation (see the header).
  const brandStems = new Set([...brandWords].map(singular))

  // 3. Pack and count, from the package string, then from the name.
  const pack = parsePantryPack(ctx.packageSize)
  let nameWeight = null, nameCount = null, m
  // `mg` is here because saffron is sold in milligrams ("Pure Saffron 250mg"
  // at Woolworths against Coles' "Pure Saffron 0.25g"), and without it the
  // weight fell back to one implied from the cup price.
  const W = '(\\d+(?:\\.\\d+)?)\\s*(kg|mg|g|ml|l)\\b'
  const NAME_COUNT_X_UNIT = new RegExp(`\\b(\\d+)\\s*x\\s*${W}`)
  const NAME_UNIT_X_COUNT = new RegExp(`\\b${W}\\s*x\\s*(\\d+)\\b`)
  const NAME_WEIGHT = new RegExp(`\\b${W}`)
  const COUNT_RE = /\b(\d+)\s*(pack|pk|pieces|piece|pcs|pc|count|ct|sachets|serves|cups|tubs|cans|tins|pouches|pouch|pastries|pastry)\b/
  // Coles writes the count AFTER the word ("Cup A Soup … Soup Serves 4 75g"),
  // where Woolworths states only the weight. Without this the bare "4" stayed
  // in the key and blocked the pair.
  const COUNT_AFTER_RE = /\b(serves?|pack|pk|x)\s*(\d+)\b/
  const grams = (v, u) => Number(v) * (/^(kg|l)$/i.test(u) ? 1000 : /^mg$/i.test(u) ? 0.001 : 1)
  if ((m = s.match(NAME_COUNT_X_UNIT))) { nameCount = Number(m[1]); nameWeight = grams(m[2], m[3]) * nameCount; s = s.replace(m[0], ' ') }
  else if ((m = s.match(NAME_UNIT_X_COUNT))) { nameCount = Number(m[3]); nameWeight = grams(m[1], m[2]) * nameCount; s = s.replace(m[0], ' ') }
  while ((m = s.match(NAME_WEIGHT))) { nameWeight ??= grams(m[1], m[2]); s = s.replace(m[0], ' ') }
  while ((m = s.match(COUNT_RE))) { nameCount ??= Number(m[1]); s = s.replace(m[0], ' ') }
  while ((m = s.match(COUNT_AFTER_RE))) { nameCount ??= Number(m[2]); s = s.replace(m[0], ' ') }
  const count = pack.count ?? nameCount ?? null
  const sizeG = pack.grams ?? nameWeight ?? null
  const sizeSource = pack.grams != null ? 'package' : nameWeight != null ? 'name' : null

  // 4. Phrases, then the form.
  s = ` ${s.replace(/\s+/g, ' ').trim()} `
  for (const [re, to] of PHRASES) s = s.replace(re, to ? ` ${to} ` : ' ')
  let form = null, formSource = null, firstAt = Infinity
  for (const [f, w] of FORM_LIST) {
    const at = s.indexOf(` ${w} `)
    if (at >= 0 && at < firstAt) { firstAt = at; form = f; formSource = 'name' }
  }
  for (const [, w] of FORM_LIST) s = s.split(` ${w} `).join(' ')
  if (!form) {
    for (const [re, f] of FORM_FROM_SUBCATEGORY) if (re.test(sub)) { form = f; formSource = 'subcategory'; break }
  }

  // 5. Tokens. A Set, because Woolworths repeats a trailing word from its
  // variety field ("Apricot Halves In Juice Apricot", "Whole Baby Carrots
  // Baby") and a duplicate must not change the key.
  const raw = new Set([...line, ...s.split(' ')]
    .filter(Boolean)
    .filter((t) => !brandWords.has(t))
    .map(singular)
    .filter((t) => !IGNORABLE.has(t) && !DEFAULT_WORDS.has(t) && !brandStems.has(t)))
  for (const [word, drops] of Object.entries(REDUNDANT_WITH)) {
    if (raw.has(word)) for (const d of drops) raw.delete(d)
  }
  const tokens = [...raw]
    .filter((t) => line.includes(t) || !(t.length >= 3 && brandCompact && (brandCompact.startsWith(t) || brandCompact.endsWith(t))))
    .filter((t) => !REDUNDANT_IN_FORM[form]?.has(t))
    // "Organic" says nothing in the key body once the row is already keyed
    // organic — by the column or by its own-label range. Macro writes it into
    // the name ("Macro Organic Peeled Italian Tomatoes") and Coles Organic does
    // not ("Tomatoes Ita Diced"), so keeping it would stop the organic tier
    // pairing at all. It is dropped ONLY for a row that is organic anyway, so a
    // conventional line claiming the word can never lose it.
    .filter((t) => !(t === 'organic' && (ctx.isOrganic || tier === 'house_organic')))
    // The free-from range says "gluten free" in the Woolworths name and leaves
    // it to the brand at Coles ("Coles I'm Free From Banana Bread Mix" against
    // "Woolworths Free From Gluten Banana Bread Mix"). Inside that tier the
    // claim is what the whole range is, so it cannot distinguish two of its
    // products. Outside it, `gluten_free` is kept — it is a real attribute.
    .filter((t) => !(tier === 'house_freefrom' && ['gluten', 'gluten_free', 'free', 'from', 'dairy'].includes(t)))
    .sort()

  // Last resort for the form: the content itself (lexicon.js FORM_FROM_TOKEN).
  // Runs after the tokens, because it reads them.
  if (!form) {
    for (const [words, f] of FORM_FROM_TOKEN) {
      if (tokens.some((t) => words.includes(t))) { form = f; formSource = 'token'; break }
    }
  }

  // The shelf this item is browsed under, from the retailer's own shelf name
  // mapped to one vocabulary (lexicon.js SHELF_FROM_SUBCATEGORY). It is for the
  // aisle page only and plays no part in the key.
  let shelf = null
  for (const [re, s2] of SHELF_FROM_SUBCATEGORY) if (re.test(sub)) { shelf = s2; break }

  const kind = !scoped ? 'out_of_scope' : !brand ? 'unparsed' : !tokens.length ? 'unparsed' : 'pantry'
  // Same item, any pack: one retailer's sizes of one product on one card.
  const itemKey = brand ? [brand, form || 'unknown', ...tokens].join('|') : null
  return {
    brand, tier, isHouseBrand: !!tier, form, formSource, shelf, tokens,
    count: count && count > 1 ? count : null, sizeG, sizeSource, unitG: pack.unitG, liquid: pack.liquid,
    nameWeight, kind, itemKey, itemName: cleanItemName(rawName),
  }
}

// The name as shown on a size-grouped card: the retailer's own words, with the
// weight and count taken out because the size chips carry them.
function cleanItemName(raw) {
  return String(raw || '')
    .replace(/\b\d+(?:\.\d+)?\s*(kg|g|ml|l)\b(\s*x\s*\d+)?/gi, '')
    .replace(/\b\d+\s*(pack|pk)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
