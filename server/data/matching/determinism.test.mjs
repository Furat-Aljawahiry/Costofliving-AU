// Loading the same archive twice must produce the same answers.
//
// WHY THIS FILE EXISTS
// --------------------
// While the grocery list was being planned (docs/GROCERY_LIST_PLAN.md §10) one
// probe of the real archive reported 146 comparable produce matches and every
// later probe reported 173, against what looked like the same inputs. The
// recorded hypothesis was that `buildSubcategoryMap` resolves ambiguous
// subcategories by file load order, so the group a row lands in — and therefore
// whether it has a counterpart — would depend on the order the loader happened
// to read the CSVs in.
//
// Re-checked on 2026-11-29 over five cold loads of the real archive: the counts
// were identical every time, and `matchingStatus().ambiguousSubcategories` is
// now empty, so there is nothing for load order to resolve differently. The
// hypothesis is not supported, and the original discrepancy is better explained
// by the inputs changing between those two probes — the variety lexicon was
// being edited that week — than by the index being unstable.
//
// That makes this a guard rather than a fix. It matters because the receipt
// promises determinism (plan §4.4: stable sections, stable lines, stable
// recommendations), and a saving that appears and disappears between reloads is
// exactly the wrongness this project refuses to ship. If an ambiguous mapping,
// a Map iteration order or a sort without a tie-break ever makes the index
// order-dependent again, this says so here instead of on someone's receipt.
//
// `POST /api/reload` rebuilds the whole index in place, so "twice in one
// process" is the real production path, not a contrived one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
// out-mixed is the richest fixture: two retailers, three crawled categories and
// one hidden one, so group assignment, the per-retailer:category live run and
// the publish gate are all exercised.
process.env.DATA_DIR = path.join(HERE, '..', 'fixtures', 'out-mixed')
process.env.DATA_SYNC = 'off'

const { loadObservations, getItems, getProduct } = await import('../observations.js')
const { priceList } = await import('../list/price.js')

/** Everything about the match index that a comparison depends on. */
function indexShape(idx) {
  return {
    products: [...idx.products.keys()].sort(),
    items: [...idx.items.keys()].sort(),
    byKey: [...idx.matching.byKey.entries()]
      .map(([key, byRetailer]) => [
        key,
        [...byRetailer.entries()]
          .map(([retailer, ps]) => [retailer, ps.map((p) => p.sku).sort()])
          .sort(([a], [b]) => a.localeCompare(b)),
      ])
      .sort(([a], [b]) => a.localeCompare(b)),
    // The group a row landed in, and the variety it parsed to, are the two
    // judgements the load-order hypothesis was about.
    assignments: [...idx.products.values()]
      .map((p) => `${p.retailer}:${p.sku} -> ${p.matchGroup ?? '-'} / ${p.matchVariety ?? '-'} / ${p.kind}`)
      .sort(),
  }
}

/** A receipt for every public product, which is the user-facing promise. */
function receiptForEverything() {
  const lines = [...getItems({ includeNonProduce: true }).items]
    .map((it) => ({ id: `${it.retailer}:${it.bestSku}`, retailer: it.retailer, sku: it.bestSku, qty: 2 }))
    .sort((a, b) => a.id.localeCompare(b.id))
  return priceList(lines, { getProduct })
}

const first = indexShape(loadObservations({ force: true, sync: false }))
const firstReceipt = receiptForEverything()
const second = indexShape(loadObservations({ force: true, sync: false }))
const secondReceipt = receiptForEverything()

test('the fixture has something to be non-deterministic about', () => {
  // Without this, a later change to the fixtures could quietly turn every
  // assertion below into a comparison of two empty lists.
  assert.ok(first.products.length >= 20, `only ${first.products.length} products loaded`)
  assert.ok(first.byKey.some(([, byRetailer]) => byRetailer.length > 1), 'no key is held by two retailers')
  assert.ok(firstReceipt.sections.length >= 2, 'fewer than two store sections')
  assert.ok(firstReceipt.coverage.priced > 0, 'nothing was priced')
  assert.ok(firstReceipt.coverage.compared > 0, 'nothing was compared')
})

test('a second load of the same archive builds the identical match index', () => {
  assert.deepEqual(second.byKey, first.byKey)
})

test('a second load assigns every row to the same group, variety and kind', () => {
  assert.deepEqual(second.assignments, first.assignments)
})

test('a second load holds the same products and items', () => {
  assert.deepEqual(second.products, first.products)
  assert.deepEqual(second.items, first.items)
})

test('the same list prices to the identical receipt after a reload', () => {
  // The whole point: totals, subtotals, section order, recommendations and the
  // not-compared reasons all have to survive a rebuild unchanged.
  assert.deepEqual(secondReceipt, firstReceipt)
})

test('getItems is byte-identical across a reload', () => {
  const a = getItems({ category: 'meatAndPoultry' })
  loadObservations({ force: true, sync: false })
  const b = getItems({ category: 'meatAndPoultry' })
  assert.deepEqual(b, a)
})
