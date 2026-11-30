// Run: node --test "client/src/lib/*.test.mjs"
//
// These tests exist because the numbers in retry.js are not arbitrary. The API
// opens its port only after loadObservations() has parsed every run manifest
// (server/index.js calls it before app.listen()), measured at 32.5s for 502
// runs on the 2026-11-30 archive. The retry window has to outlast that, or an
// outage banner becomes the normal way the site looks while it starts.
//
// A fake clock is injected so the schedule is asserted rather than slept.

import test from 'node:test';
import assert from 'node:assert/strict';
import { retry, delayFor, DEFAULT_TIMEOUT, DEFAULT_CAP } from './retry.js';

const makeClock = () => {
  let t = 0;
  const waits = [];
  return { waits, now: () => t, sleep: (ms) => { waits.push(ms); t += ms; return Promise.resolve(); } };
};
const sum = (a) => a.reduce((x, y) => x + y, 0);

test('the schedule rises to a cap, so a ready server is noticed quickly', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((n) => delayFor(n)), [500, 1000, 2000, 2000, 2000, 2000]);
});

test('it outlasts the measured 32.5s server boot', async () => {
  const c = makeClock();
  const BOOT = 32500;
  let calls = 0;
  const r = retry(
    () => { calls++; return c.now() < BOOT ? Promise.reject(new Error('ECONNREFUSED')) : Promise.resolve({ productCount: 9843 }); },
    { sleep: c.sleep, now: c.now },
  );
  const out = await r.done;
  assert.equal(out.ok, true, 'a 32.5s boot must not surface an error');
  assert.equal(out.value.productCount, 9843);
  assert.ok(calls > 1);
  // and it must not sit in a long wait after the server is up
  assert.ok(c.now() - BOOT <= DEFAULT_CAP, `noticed ${c.now() - BOOT}ms after boot, cap is ${DEFAULT_CAP}`);
});

test('the deadline is used almost fully and never overshot', async () => {
  const c = makeClock();
  const r = retry(() => Promise.reject(new Error('GET /status -> 503')), { sleep: c.sleep, now: c.now });
  const out = await r.done;
  assert.equal(out.ok, false);
  assert.equal(out.error.message, 'GET /status -> 503');
  assert.ok(sum(c.waits) <= DEFAULT_TIMEOUT, 'never waits past the deadline');
  assert.ok(sum(c.waits) > DEFAULT_TIMEOUT - DEFAULT_CAP - 1, 'uses nearly all of it');
});

test('a manual "Try again" is one attempt with no wait', async () => {
  const c = makeClock();
  let calls = 0;
  const out = await retry(() => { calls++; return Promise.reject(new Error('nope')); }, { timeout: 0, sleep: c.sleep, now: c.now }).done;
  assert.equal(calls, 1, 'one attempt is always made, whatever the timeout');
  assert.equal(out.ok, false);
  assert.deepEqual(c.waits, []);
});

test('a transient blip recovers without surfacing anything', async () => {
  const c = makeClock();
  let calls = 0;
  const out = await retry(() => { calls++; return calls < 3 ? Promise.reject(new Error('blip')) : Promise.resolve('ok'); }, { sleep: c.sleep, now: c.now }).done;
  assert.equal(out.ok, true);
  assert.deepEqual(c.waits, [500, 1000]);
});

test('cancel() reports cancelled, so an unmounted caller sets no state', async () => {
  let calls = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  const r = retry(() => { calls++; return Promise.reject(new Error('x')); }, { sleep: () => gate });
  await Promise.resolve();
  r.cancel();
  release();
  const out = await r.done;
  assert.equal(out.cancelled, true);
  assert.equal(out.ok, false);
  assert.ok(calls <= 2, 'stops calling after cancel');
});

test('done never rejects, even on a synchronous throw', async () => {
  const c = makeClock();
  const out = await retry(() => { throw new Error('sync throw'); }, { timeout: 0, sleep: c.sleep, now: c.now }).done;
  assert.equal(out.ok, false);
  assert.equal(out.error.message, 'sync throw');
});
