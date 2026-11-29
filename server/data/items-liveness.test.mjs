// `getItems` serves what is on the shelf today (docs/GROCERY_LIST_PLAN.md 0b).
//
// The archive is the union of every SKU ever captured, and this query used to
// serve all of it. Measured on the 14 Nov capture, that meant the category grid
// listed 161 produce items and 137 meat items that were not in their retailer's
// newest run — priced at a figure nobody could pay, dragging measured match
// coverage down (18.8% against 22.7% of what is actually stocked), and
// available to be added to a grocery list as a line that can never be bought.
//
// THE FIXTURE. `fixtures/out-delisted` is `fixtures/out`'s two Woolworths runs
// with three rows missing from the newer one, chosen to exercise both shapes
// this has to get right:
//
//   115330  Fresh Packham Pear              only size -> the item disappears
//   116277  Macro Organic Beetroot Punnet   only size -> the item disappears
//   101638  Red Washed Potatoes Bag 2kg     one of two sizes -> the item stays,
//                                           with the loose SKU only
//
// The boundary that matters is `isLive === false`, which is the only claim of
// absence. `null` means the loader had no run to judge against — a statement
// about our bookkeeping, not about the shop — and counts as present. That is
// the same rule list/price.js applies to a line, and it is why unit tests that
// build products without runs do not all blank out.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
process.env.DATA_DIR = path.join(HERE, 'fixtures', 'out-delisted')
process.env.DATA_SYNC = 'off'

const { loadObservations, getItems, getProduct } = await import('./observations.js')
const { priceList } = await import('./list/price.js')

loadObservations({ force: true, sync: false })

const onShelf = () => getItems({ includeNonProduce: true })
const everything = () => getItems({ includeNonProduce: true, includeOffShelf: true })
const byId = (res, id) => res.items.find((i) => i.id === id)

const GONE = ['woolworths:packham|pear', 'woolworths:organic:beetroot']
const TRIMMED = 'woolworths:potato|red|washed'

test('off-shelf items are not served, and includeOffShelf brings them back', () => {
  assert.equal(onShelf().total, 9)
  assert.equal(everything().total, 11)
})

test('an item whose only size has left the shelf disappears entirely', () => {
  for (const id of GONE) {
    assert.equal(byId(onShelf(), id), undefined, id)
    assert.ok(byId(everything(), id), `${id} should still be reachable with includeOffShelf`)
  }
})

test('an item with one live size keeps it and says how many were left out', () => {
  const it = byId(onShelf(), TRIMMED)
  assert.deepEqual(it.sizes.map((s) => s.sku), ['111670'])
  assert.equal(it.offShelfSizes, 1)
  // 101638 is the 2 kg bag and would have been the cheapest per kg. Choosing it
  // would have put a SKU nobody can buy behind the grid's "cheapest size" — and
  // behind the + List button.
  assert.equal(it.bestSku, '111670')
})

test('nothing served by default is flagged as absent', () => {
  for (const it of onShelf().items) {
    for (const s of it.sizes) assert.notEqual(s.isLive, false, `${it.id} / ${s.sku}`)
    // bestSku has to be one of the sizes actually served, or the client reads
    // a price off a row that is not in the list it was given.
    assert.ok(it.sizes.some((s) => s.sku === it.bestSku), `${it.id} bestSku not among its sizes`)
  }
})

test("the item's own fields come from a size that is on the shelf", () => {
  // `lead` used to be `skus[0]` unconditionally, so a live item could be
  // captioned from a delisted row and have its `matchedRetailers` read off a
  // key nobody can buy.
  const it = byId(onShelf(), TRIMMED)
  const live = getProduct('woolworths', '111670')
  assert.equal(it.subcategory, live.subcategory)
  assert.equal(it.matchKey, live.matchKey)
  assert.equal(it.group, live.matchGroup)
})

test('includeOffShelf restores every size, and reports none trimmed', () => {
  const it = byId(everything(), TRIMMED)
  assert.deepEqual(it.sizes.map((s) => s.sku).sort(), ['101638', '111670'])
  assert.equal(it.offShelfSizes, 0)
})

// ----------------------------------------------- the list still prices the past

test('a delisted SKU is still served by getProduct', () => {
  // Deliberate, and the reason this filter went in `getItems` alone. Someone's
  // list may already hold a line for a SKU that has since gone. The list has to
  // be able to say "not on the shelf today" about it (D5) — which it can only do
  // if the product is still readable. Hiding it here too would turn that line
  // into "we have no record of this product", which is a different and false
  // claim.
  const p = getProduct('woolworths', '115330')
  assert.ok(p)
  assert.equal(p.isLive, false)
})

test('a list line for a delisted SKU is flagged, not disowned', () => {
  const receipt = priceList(
    [{ id: 'woolworths:115330', retailer: 'woolworths', sku: '115330', qty: 2 },
      { id: 'woolworths:111670', retailer: 'woolworths', sku: '111670', qty: 1 }],
    { getProduct },
  )
  const [gone, here] = receipt.sections[0].lines
  assert.equal(gone.status, 'not-on-shelf')
  assert.equal(gone.reason, 'not on the shelf in the latest capture')
  assert.equal(gone.lineCost, null)
  assert.ok(gone.unitPrice > 0, 'the last price we saw is still shown')
  assert.equal(here.status, 'priced')
  assert.equal(receipt.sections[0].subtotal, here.lineCost)
  assert.equal(receipt.sections[0].pricedLines, 1)
  assert.equal(receipt.sections[0].totalLines, 2)
})
