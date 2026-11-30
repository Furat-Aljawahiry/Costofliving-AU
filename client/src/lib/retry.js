// Patience for a server that is still waking up.
//
// The API opens its port only after `loadObservations()` has parsed every run
// manifest in data/out — server/index.js runs it synchronously before
// `app.listen()`. Measured on the 2026-11-30 archive: **32.5s for 502 runs**,
// and it grows with the archive. Vite serves the page in under a second, so the
// first /api/status of a fresh `npm run dev` is always refused. Announcing that
// would make an outage banner the normal way the site looks while it starts.
//
// So: retry quietly against a DEADLINE, not an attempt count, with the delay
// capped so that once the server does answer the page picks it up within a
// couple of seconds instead of sitting inside a long exponential wait.

export const DEFAULT_TIMEOUT = 45000;  // comfortably over the measured 32.5s
export const DEFAULT_CAP = 2000;       // never more than this stale once it is up

/** 500ms, 1s, then 2s forever: quick off the mark, responsive once up. */
export const delayFor = (n, base = 500, cap = DEFAULT_CAP) => Math.min(base * 2 ** n, cap);

/**
 * Call `fn` until it resolves or `timeout` elapses, waiting `delayFor` between
 * tries. One attempt is always made, however small the timeout.
 *
 * Returns { cancel, done }. `cancel()` stops it and stops `onRetry` firing, so
 * an unmounting component cannot set state. `done` resolves with
 * { ok: true, value } / { ok: false, error } / { ok: false, cancelled: true }
 * and never rejects. `onRetry(n)` fires before each wait, so the caller can
 * show a quiet "retrying" state rather than an error.
 */
export function retry(fn, { timeout = DEFAULT_TIMEOUT, base = 500, cap = DEFAULT_CAP, onRetry, sleep, now = Date.now } = {}) {
  let cancelled = false;
  let timer = null;
  const wait = sleep || ((ms) => new Promise((r) => { timer = setTimeout(r, ms); }));
  const started = now();

  const done = (async () => {
    let last;
    for (let n = 0; ; n++) {
      if (cancelled) return { ok: false, cancelled: true };
      try {
        return { ok: true, value: await fn(n) };
      } catch (e) {
        last = e;
        if (cancelled) return { ok: false, cancelled: true };
        const d = delayFor(n, base, cap);
        // Only wait if the whole wait still fits inside the deadline.
        if (now() - started + d > timeout) break;
        onRetry?.(n + 1);
        await wait(d);
      }
    }
    return cancelled ? { ok: false, cancelled: true } : { ok: false, error: last };
  })();

  return {
    done,
    cancel() { cancelled = true; if (timer) clearTimeout(timer); },
  };
}
