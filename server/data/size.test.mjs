import test from 'node:test'
import assert from 'node:assert/strict'
import { netAmount, sameUnit, amountLabel } from './size.js'

const p = (netSizeValue, netSizeUom) => ({ netSizeValue, netSizeUom })

test('kilograms and litres reduce to grams and millilitres', () => {
  assert.deepEqual(netAmount(p(1, 'kg')), { value: 1000, unit: 'g' })
  assert.deepEqual(netAmount(p(0.5, 'kg')), { value: 500, unit: 'g' })
  assert.deepEqual(netAmount(p(0.35, 'kg')), { value: 350, unit: 'g' })
  assert.deepEqual(netAmount(p(2, 'L')), { value: 2000, unit: 'ml' })
})

test('each stays a count', () => {
  assert.deepEqual(netAmount(p(1, 'ea')), { value: 1, unit: 'ct' })
  assert.deepEqual(netAmount(p(6, 'ea')), { value: 6, unit: 'ct' })
})

test('the unit is read case-insensitively and with surrounding space', () => {
  // Measured on the 16 Sep captures: Woolworths writes 1KG / 1EA and Coles
  // writes 1kg / 1ea. Case folding is the reason basis.js exists; the same
  // divergence reaches this field.
  for (const u of ['kg', 'KG', 'Kg', ' kg ']) {
    assert.deepEqual(netAmount(p(1, u)), { value: 1000, unit: 'g' }, u)
  }
  assert.deepEqual(netAmount(p(1, 'EA')), { value: 1, unit: 'ct' })
})

test('grams and millilitres are accepted directly', () => {
  // Not in the archive today — the crawler normalises to kg/L/ea — but a new
  // retailer's adapter has no obligation to, and silently returning null for a
  // size that is right there would be worse than handling it.
  assert.deepEqual(netAmount(p(500, 'g')), { value: 500, unit: 'g' })
  assert.deepEqual(netAmount(p(375, 'ml')), { value: 375, unit: 'ml' })
})

test('a size we cannot read is null, not a guess', () => {
  assert.equal(netAmount(p(1, '')), null)          // one real row in the archive
  assert.equal(netAmount(p(1, null)), null)
  assert.equal(netAmount(p(1, 'bunch')), null)
  assert.equal(netAmount(p(null, 'kg')), null)
  assert.equal(netAmount(p(0, 'kg')), null)
  assert.equal(netAmount(p(-1, 'kg')), null)
  assert.equal(netAmount(p('abc', 'kg')), null)
  assert.equal(netAmount(null), null)
  assert.equal(netAmount(undefined), null)
})

test('a size too small to round to a whole unit is null rather than zero', () => {
  // 0.0001 kg would round to 0 g, and a zero divisor would make `ceil` throw
  // or return Infinity in the swap arithmetic.
  assert.equal(netAmount(p(0.0001, 'kg')), null)
})

test('sameUnit tells a weight from a count', () => {
  assert.equal(sameUnit(p(1, 'kg'), p(0.5, 'kg')), true)
  assert.equal(sameUnit(p(1, 'kg'), p(1, 'ea')), false)
  assert.equal(sameUnit(p(1, 'L'), p(1, 'kg')), false)
  assert.equal(sameUnit(p(1, 'kg'), p(1, '')), false)
})

test('amounts are written the way a shelf writes them', () => {
  assert.equal(amountLabel({ value: 500, unit: 'g' }), '500 g')
  assert.equal(amountLabel({ value: 1000, unit: 'g' }), '1 kg')
  assert.equal(amountLabel({ value: 1500, unit: 'g' }), '1.5 kg')
  assert.equal(amountLabel({ value: 375, unit: 'ml' }), '375 mL')
  assert.equal(amountLabel({ value: 2000, unit: 'ml' }), '2 L')
  assert.equal(amountLabel({ value: 3, unit: 'ct' }), '3 ea')
  assert.equal(amountLabel(null), null)
})
