// The grocery list, tested against hand-built products.
//
// Nothing here loads the archive. `priceList` takes its product lookup as an
// argument precisely so these cases can state the exact situation they are
// about — a 500 g pack against a 1 kg one, a counterpart that left the shelf,
// three retailers at once — instead of hunting the archive for a SKU that
// happens to be in that state today and breaking when tomorrow's capture is
// different.
//
// The not-comparable cases (§8.1–8.8 of docs/GROCERY_LIST_PLAN.md) assert
// PASSTHROUGH, not matching. Whether two products may be compared is decided in
// matching/index.js and tested in matching.test.mjs; what is tested here is that
// this module treats `comparable: false` as a veto, offers no saving, and
// reproduces the matcher's own reason string without rewording it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { priceList, swapFor, toCents, OVERSHOOT_BAND, SAVING_FLOOR_CENTS } from './price.js'
import { addLine, setQty, removeLine, applyRecommendation, applyAllRecommendations, lineId } from './mutate.js'

// ---------------------------------------------------------------- fixtures

const CAPTURE = '2026-11-14T18:00:00Z'

function product({
  retailer, sku, name = 'Thing', size = null,
  netSizeValue = 1, netSizeUom = 'kg',
  price = 5, available = true, isLive = true, lastSeen = null,
  perKg = null, perEach = null, capturedAt = CAPTURE,
  category = 'fruitAndVeg', matches = [],
}) {
  return {
    retailer, sku, name, displayName: name, packageSize: size, imageUrl: null,
    crawlCategory: category, netSizeValue, netSizeUom, isLive, lastSeen,
    latest: { price, isAvailable: available, capturedAt, pricePerKg: perKg, pricePerL: null, pricePerEach: perEach },
    matches,
  }
}

/** A comparable match whose counterpart is `other`. */
const comparable = (other, { basis = 'kg', cheaper = null } = {}) => ({
  retailer: other.retailer, level: 'exact', comparable: true, notComparableReason: null,
  matchedOn: 'thing:variety',
  comparison: { basis, other, delta: { pct: 0, cheaper }, captureSkewHours: 0 },
})

/** A match the matcher refused to compare, carrying its own reason. */
const refused = (retailer, reason) => ({
  retailer, level: 'strong', comparable: false, notComparableReason: reason,
  matchedOn: 'thing:variety', comparison: null,
})

/** Build the injected lookup from a set of products. */
function lookup(...products) {
  const map = new Map(products.map((p) => [`${p.retailer}:${p.sku}`, p]))
  return { getProduct: (retailer, sku) => map.get(`${retailer}:${sku}`) ?? null }
}

const line = (retailer, sku, qty = 1) => ({ id: lineId({ retailer, sku }), retailer, sku, qty })
const only = (receipt) => receipt.sections[0].lines[0]
/** A named line, wherever its store section ended up in the order. */
const lineOf = (receipt, id) => receipt.sections.flatMap((s) => s.lines).find((l) => l.id === id)

// ---------------------------------------------------------------- the money

test('a line costs quantity x shelf price, in whole cents', () => {
  const p = product({ retailer: 'woolworths', sku: 'W1', price: 2.75 })
  const r = priceList([line('woolworths', 'W1', 3)], lookup(p))
  assert.equal(only(r).unitPrice, 275)
  assert.equal(only(r).lineCost, 825)
  assert.equal(r.total, 825)
})

test('a price that is awkward in floats stays exact in cents', () => {
  // 0.1 + 0.2 in cents is 30, not 30.000000000000004. Three lines of $1.15 is
  // $3.45 and the receipt must not print $3.4499999999999997.
  const p = product({ retailer: 'woolworths', sku: 'W1', price: 1.15 })
  const r = priceList([line('woolworths', 'W1', 3)], lookup(p))
  assert.equal(r.total, 345)
  assert.equal(toCents(0.1) + toCents(0.2), 30)
})

test('subtotals are per store, and the total is their sum', () => {
  const r = priceList(
    [line('woolworths', 'W1', 2), line('woolworths', 'W2', 1), line('coles', 'C1', 1)],
    lookup(
      product({ retailer: 'woolworths', sku: 'W1', price: 3 }),
      product({ retailer: 'woolworths', sku: 'W2', price: 4.5 }),
      product({ retailer: 'coles', sku: 'C1', price: 2.2 }),
    ),
  )
  const ww = r.sections.find((s) => s.retailer === 'woolworths')
  const co = r.sections.find((s) => s.retailer === 'coles')
  assert.equal(ww.subtotal, 1050)
  assert.equal(co.subtotal, 220)
  assert.equal(r.total, 1270)
})

// ---------------------------------------------------------------- the swap

test('equal pack size: a dollar saving, one for one, no overshoot', () => {
  const co = product({ retailer: 'coles', sku: 'C1', price: 4.5, netSizeValue: 1, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 4.9, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  const rec = only(priceList([line('woolworths', 'W1')], lookup(ww, co))).recommendation
  assert.equal(rec.toRetailer, 'coles')
  assert.equal(rec.buyQty, 1)
  assert.equal(rec.swapCost, 450)
  assert.equal(rec.saving, 40)
  assert.equal(rec.overshoot, 0)
  assert.equal(rec.overshootLabel, null)
})

test('a smaller counterpart is rounded up, and the saving is costed after rounding', () => {
  // 1 kg at Woolworths for $15.00 against 500 g packs at Coles for $7.00:
  // two packs, $14.00, saving $1.00. Costing it on the rate alone would have
  // said $1.00 as well here, but only by luck — see the next case.
  const co = product({ retailer: 'coles', sku: 'C1', price: 7, netSizeValue: 0.5, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 15, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  const rec = only(priceList([line('woolworths', 'W1')], lookup(ww, co))).recommendation
  assert.equal(rec.buyQty, 2)
  assert.equal(rec.swapCost, 1400)
  assert.equal(rec.saving, 100)
  assert.equal(rec.overshoot, 0)
})

test('rounding up can wipe out a saving the per-kg rate claims', () => {
  // 1 kg for $10.00 against 600 g for $5.50. Per kg that is $9.17 — cheaper.
  // But you cannot buy 1 kg of it: two packs cost $11.00 for 1.2 kg. There is
  // no saving to be had, so none is offered. This is the whole argument for D3.
  const co = product({ retailer: 'coles', sku: 'C1', price: 5.5, netSizeValue: 0.6, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 10, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  const l = only(priceList([line('woolworths', 'W1')], lookup(ww, co)))
  assert.equal(l.recommendation, null)
  assert.equal(l.compared, true)
  assert.equal(l.verdict, 'no-better-swap')
})

test('a swap that buys more than wanted is offered, and says how much more', () => {
  // 1 kg for $20.00 against 750 g for $6.00: two packs is 1.5 kg for $12.00.
  // Exactly on the 1.5x band, so it is allowed, and the extra 500 g is named.
  const co = product({ retailer: 'coles', sku: 'C1', price: 6, netSizeValue: 0.75, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 20, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  const rec = only(priceList([line('woolworths', 'W1')], lookup(ww, co))).recommendation
  assert.equal(rec.buyQty, 2)
  assert.equal(rec.saving, 800)
  assert.equal(rec.overshoot, 500)
  assert.equal(rec.overshootLabel, '500 g')
})

test('a swap beyond the overshoot band is refused however cheap it is', () => {
  // 1 kg for $20.00 against 800 g for $1.00. Two packs is 1.6 kg — past 1.5x —
  // so despite a $18 saving on paper it is not a like-for-like swap.
  const co = product({ retailer: 'coles', sku: 'C1', price: 1, netSizeValue: 0.8, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 20, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  assert.equal(only(priceList([line('woolworths', 'W1')], lookup(ww, co))).recommendation, null)
  assert.equal(OVERSHOOT_BAND, 1.5)
})

test('quantity multiplies the amount wanted, so a bigger line can swap where one could not', () => {
  // One 1 kg line cannot take a 600 g pack (1.2 kg for 1 kg wanted). Three of
  // them want 3 kg, which is exactly five 600 g packs.
  const co = product({ retailer: 'coles', sku: 'C1', price: 5, netSizeValue: 0.6, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 10, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  const rec = only(priceList([line('woolworths', 'W1', 3)], lookup(ww, co))).recommendation
  assert.equal(rec.buyQty, 5)
  assert.equal(rec.swapCost, 2500)
  assert.equal(rec.saving, 500)
  assert.equal(rec.overshoot, 0)
})

test('an identically priced pair is not a saving', () => {
  // 46 of 146 comparable produce pairs and 125 of 288 meat pairs were priced
  // identically at both retailers on 2026-11-14. Without the floor the receipt
  // would send people across town for nothing.
  const co = product({ retailer: 'coles', sku: 'C1', price: 4.9 })
  const ww = product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [comparable(co, { cheaper: null })] })
  const l = only(priceList([line('woolworths', 'W1')], lookup(ww, co)))
  assert.equal(l.recommendation, null)
  assert.equal(l.verdict, 'same-price')
  assert.equal(SAVING_FLOOR_CENTS, 1)
})

test('a dearer counterpart earns no recommendation', () => {
  const co = product({ retailer: 'coles', sku: 'C1', price: 6 })
  const ww = product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [comparable(co, { cheaper: 'woolworths' })] })
  const l = only(priceList([line('woolworths', 'W1')], lookup(ww, co)))
  assert.equal(l.recommendation, null)
  assert.equal(l.verdict, 'cheapest-here')
})

// ------------------------------------------------- comparable: false is a veto

test('every reason the matcher refuses a pair passes through, and none offers a saving', () => {
  // The real strings, from matching/index.js and the domain weight modules. If
  // one of them is reworded there, this test says so — which is the point: the
  // receipt must not paraphrase a rule it does not own.
  const reasons = [
    'we cannot yet tell which variety this is, so it is not compared',
    'the capture recorded no unit price for one side',
    'priced per ea here and per kg there — only comparable through an approximate weight, which we do not measure',
    "not in coles's latest capture — last seen 2026-11-02",
    'captured 9 h apart — not a like-for-like comparison',
    'listed as unavailable at capture',
    'priced per each but one listing is 1kg and the other a single unit',
    'single vs 6-pack — pack sizes differ',
    'graded small vs large — different fruit size',
    'whole vs half — different portion',
  ]
  for (const reason of reasons) {
    const ww = product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [refused('coles', reason)] })
    const l = only(priceList([line('woolworths', 'W1')], lookup(ww)))
    assert.equal(l.recommendation, null, reason)
    assert.equal(l.compared, false, reason)
    assert.equal(l.notComparableReason, reason, reason)
    assert.equal(l.status, 'priced', reason)   // still priced: we know what it costs
  }
})

test('a comparison marked not comparable is ignored even when it carries one', () => {
  // Defence in depth. `comparable` is the permission; a `comparison` object
  // sitting next to `comparable: false` must never be costed.
  const co = product({ retailer: 'coles', sku: 'C1', price: 1 })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 20,
    matches: [{ ...comparable(co, { cheaper: 'coles' }), comparable: false, notComparableReason: 'pack sizes differ' }],
  })
  assert.equal(only(priceList([line('woolworths', 'W1')], lookup(ww, co))).recommendation, null)
  assert.equal(swapFor({ qty: 1, lineCost: 2000 }, ww, ww.matches[0]), null)
})

test('a line with no counterpart at all says so', () => {
  const ww = product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [] })
  const l = only(priceList([line('woolworths', 'W1')], lookup(ww)))
  assert.equal(l.compared, false)
  assert.equal(l.notComparableReason, 'no counterpart found at another retailer')
})

test('the not-compared footer counts by reason, commonest first', () => {
  const r = priceList(
    [line('woolworths', 'W1'), line('woolworths', 'W2'), line('woolworths', 'W3')],
    lookup(
      product({ retailer: 'woolworths', sku: 'W1', matches: [refused('coles', 'variety unknown')] }),
      product({ retailer: 'woolworths', sku: 'W2', matches: [refused('coles', 'variety unknown')] }),
      product({ retailer: 'woolworths', sku: 'W3', matches: [refused('coles', 'no unit price')] }),
    ),
  )
  assert.equal(r.notCompared.count, 3)
  assert.deepEqual(r.notCompared.byReason, [
    { reason: 'variety unknown', count: 2 },
    { reason: 'no unit price', count: 1 },
  ])
})

// ---------------------------------------------------------------- shelf state

test('a line that has left the shelf is kept, flagged, and left out of the subtotal', () => {
  const r = priceList(
    [line('woolworths', 'W1', 2), line('woolworths', 'W2')],
    lookup(
      product({ retailer: 'woolworths', sku: 'W1', price: 3.5, isLive: false, lastSeen: '2026-11-02T06:00:00Z' }),
      product({ retailer: 'woolworths', sku: 'W2', price: 4 }),
    ),
  )
  const [gone, here] = r.sections[0].lines
  assert.equal(gone.status, 'not-on-shelf')
  assert.equal(gone.lineCost, null)
  assert.equal(gone.unitPrice, 350)            // last seen price is still shown
  assert.equal(gone.lastSeen, '2026-11-02T06:00:00Z')
  assert.equal(here.lineCost, 400)
  assert.equal(r.sections[0].subtotal, 400)    // the missing line is not in it
  assert.equal(r.sections[0].pricedLines, 1)
  assert.equal(r.sections[0].totalLines, 2)
  assert.equal(r.total, 400)
})

test('unavailable at capture is also off the shelf', () => {
  const p = product({ retailer: 'woolworths', sku: 'W1', price: 3, available: false })
  const l = only(priceList([line('woolworths', 'W1')], lookup(p)))
  assert.equal(l.status, 'not-on-shelf')
  assert.equal(l.reason, 'listed as unavailable at capture')
})

test('isLive null is not a claim that the line is absent', () => {
  // The loader sets isLive null when it had no run to judge against. Treating
  // that as "not on the shelf" would blank a receipt for a reason that is about
  // our bookkeeping, not about the shop.
  const p = product({ retailer: 'woolworths', sku: 'W1', price: 3, isLive: null })
  assert.equal(only(priceList([line('woolworths', 'W1')], lookup(p))).status, 'priced')
})

test('a capture with no shelf price cannot be priced, and says which', () => {
  const p = product({ retailer: 'woolworths', sku: 'W1', price: null })
  const l = only(priceList([line('woolworths', 'W1')], lookup(p)))
  assert.equal(l.status, 'no-price')
  assert.equal(l.lineCost, null)
})

test('a SKU we do not have, and a quantity that is not a whole number', () => {
  const r = priceList(
    [line('woolworths', 'NOPE'), { id: 'x', retailer: 'woolworths', sku: 'W1', qty: 0 },
      { id: 'y', retailer: 'woolworths', sku: 'W1', qty: 1.5 }],
    lookup(product({ retailer: 'woolworths', sku: 'W1' })),
  )
  const [unknown, zero, fraction] = r.sections[0].lines
  assert.equal(unknown.status, 'unknown')
  assert.equal(zero.status, 'invalid')
  assert.equal(fraction.status, 'invalid')
  assert.equal(r.total, 0)
  assert.equal(r.coverage.unpriceable, 3)
})

test('a lookup that refuses a hidden row produces an unknown line, not a priced one', () => {
  // getProduct returns null for a row whose category is not public
  // (categories.js). The list must not route around that gate, so the contract
  // tested here is "null in, unknown out" — a hidden shelf cannot be priced
  // into a public receipt even if someone names the SKU directly.
  const hidden = { getProduct: () => null }
  const l = only(priceList([line('woolworths', 'SNACK1')], hidden))
  assert.equal(l.status, 'unknown')
  assert.equal(l.lineCost, null)
})

// ---------------------------------------------------------------- N retailers

test('three retailers: three sections, and the cheapest of the three wins', () => {
  // D8. Nothing in price.js names a retailer; this is the proof. Aldi has no
  // crawler yet, so this case is the one place the N-way behaviour is exercised
  // — which is exactly why it is written now rather than when the data arrives.
  const co = product({ retailer: 'coles', sku: 'C1', price: 4.5 })
  const al = product({ retailer: 'aldi', sku: 'A1', price: 3.9 })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 4.9,
    matches: [comparable(co, { cheaper: 'coles' }), comparable(al, { cheaper: 'aldi' })],
  })
  const r = priceList(
    [line('woolworths', 'W1'), line('coles', 'C1'), line('aldi', 'A1'), line('aldi', 'A2')],
    lookup(ww, co, al, product({ retailer: 'aldi', sku: 'A2', price: 1 })),
  )
  assert.deepEqual(r.sections.map((s) => s.retailer), ['aldi', 'coles', 'woolworths'])
  const rec = r.recommendations[0]
  assert.equal(rec.toRetailer, 'aldi')
  assert.equal(rec.saving, 100)
  // the dearer of the two comparable options is kept, in order, not discarded
  const w = lineOf(r, 'woolworths:W1')
  assert.equal(w.recommendation.toRetailer, 'aldi')
  assert.equal(w.alternativeSwaps.length, 1)
  assert.equal(w.alternativeSwaps[0].toRetailer, 'coles')
})

// ---------------------------------------------------------------- determinism

test('pricing the same list twice gives exactly the same receipt', () => {
  const co = product({ retailer: 'coles', sku: 'C1', price: 4.5 })
  const ww = product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [comparable(co, { cheaper: 'coles' })] })
  const deps = lookup(ww, co)
  const lines = [line('woolworths', 'W1', 2), line('coles', 'C1')]
  assert.deepEqual(priceList(lines, deps), priceList(lines, deps))
})

test('sections order by line count then name, and recommendations by saving then line', () => {
  const c1 = product({ retailer: 'coles', sku: 'C1', price: 1 })
  const c2 = product({ retailer: 'coles', sku: 'C2', price: 1 })
  const ww1 = product({ retailer: 'woolworths', sku: 'W1', price: 5, matches: [comparable(c1, { cheaper: 'coles' })] })
  const ww2 = product({ retailer: 'woolworths', sku: 'W2', price: 9, matches: [comparable(c2, { cheaper: 'coles' })] })
  const r = priceList(
    [line('woolworths', 'W1'), line('woolworths', 'W2'), line('coles', 'C1')],
    lookup(ww1, ww2, c1, c2),
  )
  assert.deepEqual(r.sections.map((s) => s.retailer), ['woolworths', 'coles'])
  assert.deepEqual(r.recommendations.map((x) => x.saving), [800, 400])
  assert.equal(r.savingsTotal, 1200)
})

test('an empty list is an empty receipt, not an error', () => {
  const r = priceList([], lookup())
  assert.deepEqual(r.sections, [])
  assert.equal(r.total, 0)
  assert.equal(r.savingsTotal, 0)
  assert.equal(r.notCompared.count, 0)
  assert.equal(r.coverage.lines, 0)
  assert.equal(r.capturedAt, null)
})

test('a malformed argument is an empty receipt, not a throw', () => {
  for (const bad of [null, undefined, 'lines', 42, {}]) {
    assert.equal(priceList(bad, lookup()).total, 0)
  }
})

test('coverage counts what the receipt can and cannot say', () => {
  const co = product({ retailer: 'coles', sku: 'C1', price: 4.5 })
  const r = priceList(
    [line('woolworths', 'W1'), line('woolworths', 'W2'), line('woolworths', 'W3'), line('woolworths', 'NOPE')],
    lookup(
      product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [comparable(co, { cheaper: 'coles' })] }),
      product({ retailer: 'woolworths', sku: 'W2', price: 4.9, matches: [refused('coles', 'variety unknown')] }),
      product({ retailer: 'woolworths', sku: 'W3', price: 4.9, isLive: false }),
      co,
    ),
  )
  assert.deepEqual(r.coverage, { lines: 4, priced: 2, notOnShelf: 1, unpriceable: 1, compared: 1, withSaving: 1 })
})

test('capturedAt is the newest capture behind any line', () => {
  const r = priceList(
    [line('woolworths', 'W1'), line('coles', 'C1')],
    lookup(
      product({ retailer: 'woolworths', sku: 'W1', capturedAt: '2026-11-14T06:00:00Z' }),
      product({ retailer: 'coles', sku: 'C1', capturedAt: '2026-11-14T18:00:00Z' }),
    ),
  )
  assert.equal(r.capturedAt, '2026-11-14T18:00:00Z')
})

// ---------------------------------------------------------------- mutations

test('adding the same SKU twice sums the quantity on one line', () => {
  let lines = addLine([], { retailer: 'woolworths', sku: 'W1', qty: 2 })
  lines = addLine(lines, { retailer: 'woolworths', sku: 'W1', qty: 3 })
  assert.equal(lines.length, 1)
  assert.equal(lines[0].qty, 5)
  assert.equal(lines[0].id, 'woolworths:W1')
})

test('the same SKU at two retailers is two lines', () => {
  let lines = addLine([], { retailer: 'woolworths', sku: 'X' })
  lines = addLine(lines, { retailer: 'coles', sku: 'X' })
  assert.deepEqual(lines.map((l) => l.id), ['woolworths:X', 'coles:X'])
})

test('add refuses a line it cannot identify or count', () => {
  assert.deepEqual(addLine([], { retailer: 'woolworths' }), [])
  assert.deepEqual(addLine([], { sku: 'W1' }), [])
  assert.deepEqual(addLine([], { retailer: 'woolworths', sku: 'W1', qty: 0 }), [])
})

test('setQty changes a line, and zero removes it', () => {
  const lines = addLine([], { retailer: 'woolworths', sku: 'W1', qty: 2 })
  assert.equal(setQty(lines, 'woolworths:W1', 7)[0].qty, 7)
  assert.deepEqual(setQty(lines, 'woolworths:W1', 0), [])
  assert.deepEqual(removeLine(lines, 'woolworths:W1'), [])
})

test('mutations never touch the list they were given', () => {
  const lines = addLine([], { retailer: 'woolworths', sku: 'W1', qty: 2 })
  const snapshot = JSON.stringify(lines)
  addLine(lines, { retailer: 'woolworths', sku: 'W1' })
  setQty(lines, 'woolworths:W1', 9)
  removeLine(lines, 'woolworths:W1')
  assert.equal(JSON.stringify(lines), snapshot)
})

test('accepting a recommendation moves the line to the other store at the swap quantity', () => {
  const co = product({ retailer: 'coles', sku: 'C1', price: 7, netSizeValue: 0.5, netSizeUom: 'kg' })
  const ww = product({
    retailer: 'woolworths', sku: 'W1', price: 15, netSizeValue: 1, netSizeUom: 'kg',
    matches: [comparable(co, { cheaper: 'coles' })],
  })
  const deps = lookup(ww, co)
  const before = [line('woolworths', 'W1')]
  const receipt = priceList(before, deps)

  const after = applyRecommendation(before, 'woolworths:W1', receipt)
  assert.deepEqual(after, [{ id: 'coles:C1', retailer: 'coles', sku: 'C1', qty: 2 }])

  // and the receipt that follows is the cheaper one, with nothing left to suggest
  const repriced = priceList(after, deps)
  assert.deepEqual(repriced.sections.map((s) => s.retailer), ['coles'])
  assert.equal(repriced.total, 1400)
  assert.equal(repriced.recommendations.length, 0)
})

test('accepting onto a SKU already in the list merges instead of duplicating', () => {
  const co = product({ retailer: 'coles', sku: 'C1', price: 4.5 })
  const ww = product({ retailer: 'woolworths', sku: 'W1', price: 4.9, matches: [comparable(co, { cheaper: 'coles' })] })
  const before = [line('woolworths', 'W1'), line('coles', 'C1', 3)]
  const receipt = priceList(before, lookup(ww, co))
  const after = applyRecommendation(before, 'woolworths:W1', receipt)
  assert.deepEqual(after, [{ id: 'coles:C1', retailer: 'coles', sku: 'C1', qty: 4 }])
})

test('accepting a recommendation that is not on the receipt changes nothing', () => {
  const before = [line('woolworths', 'W1')]
  const receipt = priceList(before, lookup(product({ retailer: 'woolworths', sku: 'W1' })))
  assert.deepEqual(applyRecommendation(before, 'woolworths:W1', receipt), before)
  assert.deepEqual(applyRecommendation(before, 'nope', receipt), before)
})

test('accepting every recommendation banks the whole stated saving', () => {
  const c1 = product({ retailer: 'coles', sku: 'C1', price: 1 })
  const c2 = product({ retailer: 'coles', sku: 'C2', price: 2 })
  const ww1 = product({ retailer: 'woolworths', sku: 'W1', price: 5, matches: [comparable(c1, { cheaper: 'coles' })] })
  const ww2 = product({ retailer: 'woolworths', sku: 'W2', price: 9, matches: [comparable(c2, { cheaper: 'coles' })] })
  const deps = lookup(ww1, ww2, c1, c2)
  const before = [line('woolworths', 'W1'), line('woolworths', 'W2')]
  const receipt = priceList(before, deps)

  const after = applyAllRecommendations(before, receipt)
  const repriced = priceList(after, deps)
  assert.equal(receipt.total - repriced.total, receipt.savingsTotal)
  assert.equal(repriced.total, 300)
})
