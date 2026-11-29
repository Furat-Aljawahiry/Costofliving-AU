// Canned & pantry: the parser, the key and the pack guard.
//
// Two halves, as the snack and meat suites are:
//   1. the adversarial fixture (fixtures/adversarial.json) driven as a table —
//      every row is a real listing from the 29 Nov discovery crawl, or the
//      ruling it forced, with its reason in `why`;
//   2. named tests for the rules that a single row cannot express (a pair must
//      not compare, a tier must not reach another tier).
//
// No I/O against data/out: fixtures only, so the suite does not change meaning
// when a new crawl lands.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import { parsePantryName, tierOf, norm } from './names.js'
import { pantryKeyFor } from './key.js'
import { pantryWeight, samePack, pantryPackCompatible, pantryBasis, pantryPairOrder, fmtPantryG } from './weights.js'
import { HOUSE_TIERS, IGNORABLE, PHRASES } from './lexicon.js'

const FIX = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures/adversarial.json'), 'utf8'))

// A fixture row -> the product shape the matcher consumes, as observations.js
// builds it for a `pantry` row.
function productOf(row) {
  const pantry = parsePantryName(row.name, {
    retailer: row.retailer, brand: row.brand,
    packageSize: row.packageSize, subcategory: row.subcategory,
  })
  return {
    key: `${row.retailer}:${row.sku}`, retailer: row.retailer, sku: row.sku,
    brand: row.brand, name: row.name, displayName: row.name,
    domain: 'pantry', pantry, kind: pantry.kind,
    isOrganic: !!row.isOrganic, packageSize: row.packageSize,
    latest: {
      runId: 'r1', price: row.price, capturedAt: '2026-11-29T01:00:00Z',
      isAvailable: true, pricePerKg: null, pricePerL: null,
    },
    isLive: true,
  }
}
const byId = new Map(FIX.map((r) => [r.sku, r]))
const product = (sku) => productOf(byId.get(sku))
const keyOf = (sku) => pantryKeyFor(product(sku)).key

// ---------------------------------------------------------------- 1. the fixture

test('the adversarial fixture', async (t) => {
  for (const row of FIX) {
    await t.test(`[${row.retailer}] ${row.name} -> ${row.key ?? 'NO KEY'}`, () => {
      const p = productOf(row)
      const m = pantryKeyFor(p)
      assert.equal(m.key, row.key, row.why)
      if (row.kind) assert.equal(m.kind, row.kind, row.why)
      // Where the fixture states a parse fact, hold the parser to it too.
      if ('tier' in row) assert.equal(p.pantry.tier, row.tier, `tier: ${row.why}`)
      if (row.form) assert.equal(p.pantry.form, row.form, `form: ${row.why}`)
      if ('grams' in row) assert.equal(pantryWeight(p).grams, row.grams, `grams: ${row.why}`)
      if ('count' in row) assert.equal(pantryWeight(p).count, row.count, `count: ${row.why}`)
    })
  }
})

test('the fixture is substantial, and its null keys stay null', () => {
  const keyed = FIX.filter((r) => r.key)
  assert.ok(keyed.length >= 20, `expected a substantial fixture, got ${keyed.length} keyed rows`)
  for (const r of FIX.filter((x) => !x.key)) assert.equal(keyOf(r.sku), null, r.why)
})

test('every fixture row carries its reason', () => {
  for (const r of FIX) assert.ok(r.why && r.why.length > 20, `${r.sku} needs a why`)
})

// ---------------------------------------------------------------- 2. the ruling

test('the two retailers\' own labels share a key — the 15 Nov ruling', () => {
  assert.equal(keyOf('C1'), keyOf('W1'))
  assert.ok(keyOf('C1').startsWith('pantry:house:'), 'own label is keyed by tier, not by retailer')
  assert.ok(!keyOf('C1').includes('coles') && !keyOf('C1').includes('woolworths'),
    'no retailer name may appear in an own-label key, or the two can never meet')
})

test('an own label never reaches another tier', () => {
  const keys = ['C1', 'C3', 'C4', 'W20'].map(keyOf)
  assert.equal(new Set(keys).size, keys.length, 'standard, value, premium and organic are four keys')
  for (const k of keys) assert.ok(/^pantry:house(_\w+)?:/.test(k))
})

test('an own label never reaches a branded line, and a brand only finds itself', () => {
  assert.notEqual(keyOf('C1'), keyOf('C5'))
  assert.ok(keyOf('C5').startsWith('pantry:ardmona:'))
  // Same product words, same form, same pack — only the maker differs.
  assert.equal(product('C5').pantry.tokens.join('.'), 'diced.tomato')
  assert.equal(product('W3').pantry.tokens.join('.'), 'diced.tomato')
  assert.notEqual(keyOf('C5'), keyOf('W3'))
})

test('the Italian line stays separate, though a one-sided "Australian" no longer blocks a match', () => {
  assert.notEqual(keyOf('W1'), keyOf('W2'))
})

test('a bag of dried chickpeas is not a can of them — by the word, not the shelf', () => {
  // The form left the key on 29 Nov: the two retailers' shelf taxonomies
  // disagree about jar/bottle/dry often enough to block real matches (key.js).
  // What separates these two is `dried`, a word the product's own name carries.
  assert.notEqual(keyOf('C7'), keyOf('C8'))
  assert.ok(product('C8').pantry.tokens.includes('dried'))
  assert.ok(!product('C7').pantry.tokens.includes('dried'))
})

test('the form has no say in the key, so the two shelf taxonomies cannot block a match', () => {
  // Coles files its olive oil under "Olive" and Woolworths under "COOKING
  // OILS"; golden syrup is "Syrups & Toppings" at one and "SUGAR" at the
  // other. Same words, same pack, same own-label tier -> one key.
  assert.equal(keyOf('C22'), keyOf('W22'))
  assert.notEqual(product('C22').pantry.form, product('W22').pantry.form,
    'the fixture is only meaningful while the two shelves still disagree')
  for (const sku of ['C1', 'C7', 'C22', 'W20']) {
    const parts = keyOf(sku).split(':')
    assert.ok(!['can', 'jar', 'bottle', 'pouch', 'dry'].includes(parts[2]),
      `${sku}: no form segment belongs in the key (${keyOf(sku)})`)
  }
})

test('a can word is dropped, because the form carries it', () => {
  assert.equal(keyOf('W9'), keyOf('C9'))
  for (const w of ['can', 'cans', 'tin', 'tins', 'canned', 'tinned']) assert.ok(IGNORABLE.has(w))
})

test('the packing medium is never dropped', () => {
  assert.notEqual(keyOf('C10'), keyOf('C11'))
})

test('a salt claim is never dropped', () => {
  assert.notEqual(keyOf('C12'), keyOf('C13'))
  assert.ok(keyOf('C12').includes('no_added_salt'))
})

test('a trailing duplicate word from the variety field cannot change the key', () => {
  // "Woolworths Apricot Halves In Juice Apricot" — the key is a Set.
  const toks = product('W6').pantry.tokens
  assert.deepEqual(toks, [...new Set(toks)])
  assert.deepEqual(toks, ['apricot', 'half', 'juice'])
})

test('the brand phrase is cut before singularising, or no Woolworths own label ever keys', () => {
  // singular('woolworths') is 'woolworth'; the discovery prototype scored zero
  // own-label pairs because of exactly this (PANTRY_DISCOVERY §5.6).
  for (const sku of ['W1', 'W2', 'W3', 'W9']) {
    const toks = product(sku).pantry.tokens
    assert.ok(!toks.some((t) => t.startsWith('woolworth')), `${sku} kept a brand word: ${toks}`)
  }
})

test('a parent company gives way to the sub-brand the name opens with', () => {
  assert.equal(keyOf('C21'), keyOf('W21'))
  assert.ok(keyOf('C21').startsWith('pantry:edgell:'))
})

test('every own-label tier is spelled for both retailers, or it can never pair', () => {
  for (const [tier, brands] of Object.entries(HOUSE_TIERS)) {
    const c = brands.filter((b) => b.startsWith('coles') || b === 'free from')
    const w = brands.filter((b) => b.startsWith('woolworths') || ['macro', 'macro organic', 'essentials', 'homebrand', 'free from'].includes(b))
    assert.ok(c.length, `${tier} has no Coles spelling`)
    assert.ok(w.length, `${tier} has no Woolworths spelling`)
  }
})

test('tierOf reads the brand column, normalised', () => {
  assert.equal(tierOf(norm('Coles')), 'house')
  assert.equal(tierOf(norm("Coles I'm Free From")), 'house_freefrom')
  assert.equal(tierOf(norm('Macro')), 'house_organic')
  assert.equal(tierOf(norm('Ardmona')), null)
})

// ---------------------------------------------------------------- 3. the pack

test('THE PACK TRAP: a 4-pack is not a single can of the unit weight', () => {
  const w = product('W14'), c = product('C14')
  // The pack is read from package_size_raw, so the 4 x 125 g is 500 g...
  assert.equal(pantryWeight(w).grams, 500)
  assert.equal(pantryWeight(w).count, 4)
  // ...and the single can is 125 g, which is the row it must not compare with.
  assert.equal(pantryWeight(c).grams, 125)
  assert.equal(keyOf('W14'), keyOf('C14'), 'they do share a key — it is the pack that separates them')
  assert.equal(samePack(w, c), false)
  const verdict = pantryPackCompatible(w, c)
  assert.equal(verdict.ok, false)
  assert.match(verdict.reason, /pack/)
})

test('the same product in the same 4-pack IS compared, whichever way it is stated', () => {
  const w = product('W14'), c = product('C15')
  assert.equal(pantryWeight(c).grams, 500)
  assert.equal(samePack(w, c), true)
  assert.equal(pantryPackCompatible(w, c).ok, true)
  assert.equal(pantryBasis(w.latest, c.latest), 'pack')
})

test('a stated weight is compared exactly: 400 g is not 410 g', () => {
  const a = productOf({ ...byId.get('C1'), sku: 'X1' })
  const b = productOf({ ...byId.get('C1'), sku: 'X2', packageSize: '410g' })
  assert.equal(samePack(a, b), false)
  assert.match(pantryPackCompatible(a, b).reason, /400g vs 410g/)
})

test('a total-weight multipack parses to the total, not the unit', () => {
  const p = product('W16')
  assert.equal(pantryWeight(p).grams, 425)
  assert.equal(pantryWeight(p).count, 5)
})

test('no price on one side is not a comparison', () => {
  const a = product('C1')
  const b = productOf({ ...byId.get('W1'), price: null })
  assert.equal(pantryBasis(a.latest, b.latest), null)
})

test('the partner chosen is the same pack first, then the cheaper', () => {
  const mine = product('W14')                       // 500 g 4-pack
  const same = product('C15')                       // 500 g 4-pack
  const other = product('C14')                      // 125 g single
  assert.ok(pantryPairOrder(mine, same, other) < 0)
})

test('organic is a key segment, so it never price-compares with conventional', () => {
  const organic = product('W20')
  const conventional = productOf({ ...byId.get('W20'), sku: 'W20C', isOrganic: false })
  assert.notEqual(pantryKeyFor(organic).key, pantryKeyFor(conventional).key)
  assert.ok(pantryKeyFor(organic).key.endsWith(':organic'))
})

// ---------------------------------------------------------------- 4. scope

test('drinks and snacks on a pantry shelf are out of scope, never keyed', () => {
  for (const sku of ['W17', 'W18', 'W19']) {
    const p = product(sku)
    assert.equal(p.pantry.kind, 'out_of_scope', byId.get(sku).why)
    assert.equal(pantryKeyFor(p).key, null)
  }
})

test('fmtPantryG says what it means', () => {
  assert.equal(fmtPantryG(400), '400g')
  assert.equal(fmtPantryG(1200), '1.2kg')
  assert.equal(fmtPantryG(null), 'no weight')
})

test('every phrase rule is a regex with the global flag, or it only fires once', () => {
  for (const [re] of PHRASES) assert.ok(re.flags.includes('g'), `${re} needs /g`)
})
