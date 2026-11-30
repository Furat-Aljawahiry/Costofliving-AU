import { useCallback, useEffect, useState } from 'react'
import { api } from './services/api.js'
import Home from './pages/Home.jsx'
import Product from './pages/Product.jsx'
import Category from './pages/Category.jsx'
import Cheapest from './pages/Cheapest.jsx'
import List from './pages/List.jsx'
import Masthead from './components/Masthead.jsx'
import Footer from './components/Footer.jsx'
import { MERGED_AISLES } from './lib/categories.js'
import { retry } from './lib/retry.js'
import styles from './App.module.css'

// Tiny hash router so every page has a shareable URL and refresh works:
//   #/                          home
//   #/product/:retailer/:sku    one retailer SKU and every observation of it
//   #/category/:id              category (a merged aisle id lands on its successor)
//   #/category/:id/:group       one shelf within it (apples, citrus, brassicas)
//   #/cheapest                  every produce group's cheapest line today
//   #/list                      the grocery list, priced and grouped by store
//
// A route may carry a query after the path — #/category/vegetables/apples?
// retailer=coles&sort=unit — which is how a narrowed aisle survives opening a
// product and pressing back. Anything unrecognised is a miss, not the home
// page: a mistyped or dead link should say so rather than quietly redirect.
export function parseRoute(hash) {
  const raw = (hash || '#/').replace(/^#\/?/, '')
  const [path, search = ''] = raw.split('?')
  const params = Object.fromEntries(new URLSearchParams(search))
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  if (parts.length === 0) return { name: 'home', params }
  if (parts[0] === 'product' && parts[1] && parts[2]) return { name: 'product', retailer: parts[1], sku: parts[2], params }
  if (parts[0] === 'category' && parts[1]) return { name: 'category', id: MERGED_AISLES[parts[1]] || parts[1], group: parts[2] || '', params }
  if (parts[0] === 'cheapest') return { name: 'cheapest', params }
  if (parts[0] === 'list') return { name: 'list', params }
  return { name: 'notFound', path: `#/${path}` }
}

// Where each hash was scrolled to, so going back to an aisle returns to the row
// you left rather than the top of 850 cards. A new hash still starts at the top.
const scrollMemory = new Map()

export default function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  const [status, setStatus] = useState(null)   // /api/status — what data is loaded
  const [error, setError] = useState(null)
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    // Recorded against the LIVE hash as it happens, not against a hash captured
    // when the listener was installed: Category rewrites its own query with
    // replaceState (which fires no hashchange), so a remembered "current" goes
    // stale the moment a filter changes and the position lands under the wrong key.
    const remember = () => scrollMemory.set(window.location.hash, window.scrollY)
    const onHash = () => {
      const next = window.location.hash
      setRoute(parseRoute(next))
      const was = scrollMemory.get(next)
      // After the new page has painted — before it, the scroll clamps to the
      // old document height.
      requestAnimationFrame(() => window.scrollTo(0, was ?? 0))
    }
    window.addEventListener('scroll', remember, { passive: true })
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('scroll', remember)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])

  // The API opens its port only after it has parsed every run manifest in
  // data/out — `loadObservations()` runs before `app.listen()` in
  // server/index.js — which on a full archive is the best part of a minute,
  // while Vite has served this page in well under a second. So a refused
  // /api/status on first load usually means "not up yet", not "broken", and it
  // is retried quietly instead of being announced. Only once the retries are
  // spent does the banner appear.
  const loadStatus = useCallback((manual = false) => {
    const run = retry(() => api.status(), {
      timeout: manual ? 0 : undefined,   // a press of "Try again" is one try
      onRetry: () => setRetrying(true),
    })
    if (manual) setRetrying(true)
    run.done.then((r) => {
      if (r.cancelled) return
      setRetrying(false)
      if (r.ok) { setStatus(r.value); setError(null) } else setError(r.error.message)
    })
    return run.cancel
  }, [])

  useEffect(() => loadStatus(), [loadStatus])

  // A failed /api/status used to replace the whole app with a line of developer
  // copy. It only ever carried the capture counts, and every page already has a
  // NotWired or loading state for a missing `status`, so the site stays up and
  // says what is missing.
  //
  // What it must NOT do is claim the rest of the page is fine. /api/status
  // failing because nothing is listening means the prices, the cheapest wall
  // and the ABS series failed too — each with its own fallback. The banner
  // therefore reports only what it actually knows.
  const banner = error && (
    <div className={styles.outage} role="status">
      <p className={styles.outageText}>
        <strong>Could not reach the price API.</strong> Capture counts and times are missing, and
        anything else on this page that needs the API will say so where it sits.
      </p>
      <button type="button" className={styles.retry} onClick={() => loadStatus(true)} disabled={retrying}>
        {retrying ? 'Retrying…' : 'Try again'}
      </button>
    </div>
  )

  let page
  if (route.name === 'product') page = <Product retailer={route.retailer} sku={route.sku} status={status} />
  else if (route.name === 'category') page = <Category id={route.id} group={route.group} params={route.params} status={status} />
  else if (route.name === 'cheapest') page = <Cheapest status={status} />
  else if (route.name === 'list') page = <List status={status} />
  else if (route.name === 'notFound') page = <NotFound path={route.path} status={status} />
  else page = <Home status={status} />

  return <>{banner}{page}</>
}

/** A hash that names nothing. It says so instead of showing the home page. */
function NotFound({ path, status }) {
  return (
    <div className={styles.missPage}>
      <Masthead productCount={status?.productCount} />
      <main className={styles.miss}>
        <p className={styles.missTag}>NO SUCH PAGE</p>
        <h1 className={styles.missTitle}>Nothing is filed under that address.</h1>
        <p className={styles.missPath}><code>{path}</code></p>
        <p className={styles.missBody}>
          It may have been a typo, or a link from before the aisles were renamed.
          Try <a href="#/">the front page</a>, <a href="#/cheapest">cheapest today</a>,
          {' '}or an aisle: <a href="#/category/vegetables">fruit &amp; vegetables</a>,
          {' '}<a href="#/category/meat">meat</a>, <a href="#/category/canned">canned &amp; pantry</a>.
        </p>
      </main>
      <Footer />
    </div>
  )
}
