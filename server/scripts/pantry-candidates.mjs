#!/usr/bin/env node
// Candidate pairs for HAND review: unmatched pantry items that are probably the
// same product, printed so a person can say yes or no to each one.
//
//   node server/scripts/pantry-candidates.mjs [--min 0.3] [--all] [--csv]
//
// The filter is deliberately tight on the facts a human cannot judge from a
// name, and loose on the words:
//
//   * same maker, or both own labels of the SAME TIER (that is the 15 Nov
//     ruling: Coles' own label may pair with Woolworths' own label);
//   * an IDENTICAL pack, by the real pack rule (pantry/weights.js samePack) —
//     a pair in two different packs is not a missed match, it is a different
//     pack, and the matcher already shows it;
//   * neither side already matched to the other retailer on this key.
//
// What is left differs only in words, which is exactly the judgement a person
// should make and a lexicon cannot. Each line prints both names, the pack, both
// prices, and the words each side has that the other does not.
//
// Decisions go into server/data/matching/overrides.js as `alias` entries (one
// per joined pair, dated, with a note) or into server/data/pantry/lexicon.js
// when the same word explains three or more pairs.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

process.env.DATA_SYNC = 'off'
const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..')

const { loadObservations } = await import('../data/observations.js')
const { pantryWeight, samePack, fmtPantryG } = await import('../data/pantry/weights.js')

const argv = process.argv.slice(2)
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d }
const MIN = Number(flag('--min', '0.3'))
const CSV = argv.includes('--csv')
const LIMIT = Number(flag('--limit', '0'))

const idx = loadObservations({ sync: false })
const rows = [...idx.products.values()].filter((p) => p.domain === 'pantry' && p.kind === 'pantry')
const live = (p) => p.isLive !== false && p.latest?.isAvailable !== false && p.latest?.price > 0
const C = rows.filter((p) => p.retailer === 'coles' && live(p))
const W = rows.filter((p) => p.retailer === 'woolworths' && live(p))

// Already matched across retailers on its own key: nothing to review.
const matched = (p) => {
  const sides = p.matchKey ? idx.matching.byKey.get(p.matchKey) : null
  return !!sides && sides.size > 1
}

const byBrand = new Map()
for (const p of W) {
  const k = p.pantry.brand
  if (!byBrand.has(k)) byBrand.set(k, [])
  byBrand.get(k).push(p)
}

const jaccard = (a, b) => {
  const A = new Set(a), B = new Set(b)
  const inter = [...A].filter((x) => B.has(x)).length
  const uni = new Set([...A, ...B]).size
  return uni ? inter / uni : 0
}

const out = []
for (const c of C) {
  if (matched(c)) continue
  for (const w of byBrand.get(c.pantry.brand) || []) {
    if (matched(w)) continue
    if (c.matchKey && c.matchKey === w.matchKey) continue      // same key already
    if (!samePack(c, w)) continue                               // a different pack is not a missed match
    const score = jaccard(c.pantry.tokens, w.pantry.tokens)
    if (score < MIN) continue
    const onlyC = c.pantry.tokens.filter((t) => !w.pantry.tokens.includes(t))
    const onlyW = w.pantry.tokens.filter((t) => !c.pantry.tokens.includes(t))
    out.push({ c, w, score, onlyC, onlyW })
  }
}

// Best candidate per Coles SKU first, then by how close it is: a person reading
// from the top is reading the most likely pairs.
const bestFor = new Map()
for (const r of out) {
  const prev = bestFor.get(r.c.key)
  if (!prev || r.score > prev.score) bestFor.set(r.c.key, r)
}
const list = [...bestFor.values()].sort((a, b) => b.score - a.score
  || a.c.pantry.brand.localeCompare(b.c.pantry.brand)
  || a.c.displayName.localeCompare(b.c.displayName))
const shown = LIMIT ? list.slice(0, LIMIT) : list

const money = (p) => `$${Number(p.latest.price).toFixed(2)}${p.latest.isOnSpecial ? '*' : ''}`
const pack = (p) => {
  const w = pantryWeight(p)
  return `${fmtPantryG(w.grams)}${w.count ? ` x${w.count}` : ''}${w.source === 'implied' ? '~' : ''}`
}

if (CSV) {
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
  console.log(['score', 'brand', 'tier', 'form', 'pack', 'coles_sku', 'coles_name', 'coles_price',
    'woolworths_sku', 'woolworths_name', 'woolworths_price', 'coles_only_words', 'woolworths_only_words',
    'coles_key', 'woolworths_key'].join(','))
  for (const r of shown) {
    console.log([r.score.toFixed(2), r.c.pantry.brand, r.c.pantry.tier || '', r.c.pantry.form || '',
      pack(r.c), r.c.sku, r.c.displayName, r.c.latest.price,
      r.w.sku, r.w.displayName, r.w.latest.price,
      r.onlyC.join('+'), r.onlyW.join('+'), r.c.matchKey, r.w.matchKey].map(cell).join(','))
  }
} else {
  console.log(`${list.length} candidate pairs (same maker or own-label tier, identical pack, words differ)`)
  console.log(`showing ${shown.length}; both sides live, priced and unmatched\n`)
  for (const r of shown) {
    console.log(`${r.score.toFixed(2)}  ${r.c.pantry.brand}${r.c.pantry.tier ? '' : ''}  [${pack(r.c)}] ${r.c.pantry.form || '?'}`)
    console.log(`      C ${r.c.sku.padEnd(9)} ${money(r.c).padEnd(8)} ${r.c.displayName}`)
    console.log(`      W ${r.w.sku.padEnd(9)} ${money(r.w).padEnd(8)} ${r.w.displayName}`)
    console.log(`        C-only ${JSON.stringify(r.onlyC)}  W-only ${JSON.stringify(r.onlyW)}`)
    console.log(`        keys  ${r.c.matchKey}  ||  ${r.w.matchKey}`)
  }
}
