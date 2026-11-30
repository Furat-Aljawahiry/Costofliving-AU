# Treatment — Home & Category

Follows the diagnosis in `2026-11-30-2029-home-category.md`.

**Case: light on looks, heavy on correctness.** The score triggers the heavy
path (Task path 2, Truth 2), but the cause is not generated styling — Specificity
scored 4/4. So the direction is the brand that already exists, and the passes ran
on copy, states, details and layout correctness. The palette, type scale and
layout are untouched.

**Direction (the existing identity, not a new one)**

- **Product.** A public price record for Australian groceries: what food costs, and what it cost, provably.
- **Use.** At a desk or on a phone before a shop, checking a specific claim. Dense, scannable, read not browsed.
- **Character.** Exact, plain-spoken, a little dry.
- **The bright spot.** The shelf-edge ticket and the cheapest wall — the live prices. Everything else stays paper-quiet.
- **Signature.** Paper artefacts as objects: the 2°-rotated ticket, perforated rules, the barcode.

**Score: 16/24 → 21/24 Discharged** — Task path 2→4 · Truth 2→4 · Native fit ~3→~4 · States ~3→~4 · Access ~2→~3 · Specificity 4→4

Access stays at ~3, not 4: the focus ring and the combobox wiring are in, but no
screen reader was run and no browser rendered the pages.

**Performance:** Still not profiled. Payload reduced by measurement, not timing:
964 KB of duplicate PNG deleted, and ~2.3 MB of tile art moved off the first
paint. Byte counts, not LCP.

---

## What changed, by screen

### Shared (tokens and components)

| File | Change |
|---|---|
| `index.css` | One global `:focus-visible` ring, 2px `--accent` with a 2px offset, so it never sits on the 1px rules the layout is built from. A `prefers-reduced-motion` block. |
| `lib/unit.js` **(new)** | The honest unit-price comparator. Parses the shelf label's basis (`1kg`, `100g`, `10g`, `1L`, `100mL`, `10mL`, `1ea`, `100ea`, either letter case), normalises to per-kg / per-L / per-each, and orders weight → volume → each → unparseable. |
| `lib/cheapest.js` | `partialNote(status, retailers)` added. Corrected the header comment, which claimed the cheapest file came from the "newest complete run" — the server falls back to the newest partial and says so. |
| `components/Masthead.jsx` + css | The four unbuilt nav items are no longer `<a href="#/">` with `preventDefault`: they are `aria-disabled` spans, out of the tab order, labelled "not built yet" in text rather than a `title` tooltip. The search is wired as a real combobox (`role`, `aria-controls`, `aria-autocomplete`, `aria-activedescendant`) with a visually-hidden live region for the match count. The field takes the focus ring. |
| `components/Footer.jsx` + css | Eight plain-text destinations became five real links to pages that exist. `--muted` on the dark band measured ~3.4:1, under the 4.5:1 floor — raised to `rgba(255,253,247,0.82)`. "My basket" and "My list" were one page under two names; it is "My list" everywhere now. |
| `App.module.css` **(new)** | The outage banner and the not-found page, in the site's own voice. |

### Home

- **Hero ticket delta** now compares the same basis as the price above it. It read `o.price` (the pack price) under a `$x.xx/kg` headline; on a shrinkflation tracker a shrunken pack would have read as a price fall.
- **The cheapest-wall claim carries its caveat.** `status.cheapestFromPartial` is read and named in `--accent`: "Woolworths is from a capture that did not finish — lines the crawl never reached cannot win here."
- **Images.** Hero is `fetchpriority="high"` with intrinsic dimensions; all five tiles are `loading="lazy"` with dimensions; the barcode is lazy.
- **Hero ticket clipping** at 1101–1153px wide fixed with the cap the ≤1100px layout already used: `width: min(430px, calc(100% - 88px))`.

### Category

- **"Cheapest per unit" is now true.** Sorts through `byUnitPrice`. Before/after on live data, fruit & veg:

  ```
  before                              after
  0.21/10G  minced ginger ($21/kg)    $1.33/kg  Imperfect Carrots
  0.43/10g  garlic paste  ($43/kg)    $1.70/kg  Carrots
  0.14/1EA  Bird's Eye Chilli         $1.87/kg  Imperfect Carrots
  ```

  And pantry, the worst-affected aisle (6,038 items, all three ladders): salt at `$0.02/10g` ( = $2.00/kg) led the list; the genuinely cheapest per kilo is pasta at **$0.50/kg**.
- **A caption says what was compared** when the rows span more than one basis: "ordered per kilo then per litre then each. A price per kilo and a price each are not compared with each other."
- **Filters live in the URL** beside the shelf — `#/category/vegetables/apples?retailer=coles&sort=unit&q=…&all=1` — written with `replaceState`, so a filter survives opening a product and pressing back without costing a back press to undo. Opening a shelf still pushes, and carries the narrowing along.
- **The flat grid pages at 120 cards** with a button naming exactly what is left ("Show 120 more — 728 of 848 still to come"). Nothing is hidden; 848 thumbnails no longer render at once.
- **The aisle search takes the focus ring** via `:focus-within` on the field. It previously had `outline: none` and no focus style at all.

### Cheapest

- Same two Criticals: `byBasisUnitPrice` for the per-unit sort, and the partial-capture caveat. Its blurb claimed "the latest complete crawl"; it now says "each retailer's latest crawl".

### App / routing

- **A failed `/api/status` no longer replaces the site** with a line of developer copy. The page renders, every `status`-dependent figure falls back to the state it already had, and a ticket-yellow banner explains what is missing with a working **Try again**.
- **Unknown hashes get a not-found page** instead of silently showing Home, with the address quoted and routes out.
- **Back returns to where you were.** Scroll position is remembered per hash against the live `window.location.hash` — not a captured one, because Category's own `replaceState` would make that stale.

### Minor

- `List.jsx` passed `status?.products`; the field is `productCount`, so the list page's search placeholder silently lost its count.
- `barcode-wide.png` deleted — byte-identical to `barcode.png` (same md5), so 964 KB shipped twice. `Product.jsx` points at the one file.

---

## Verification

Done:

- **`npm run build` clean** (62 modules, 241.80 kB JS / 44.20 kB CSS).
- **Comparator against live data**, 9,843 products: ordering invariants asserted over all 6,038 pantry rows and 848 fruit & veg rows — families never go backwards, prices ascend within each family, unparseable rows sink last.
- **`partialNote` against the live server**: returns `['woolworths']` where `/api/status` reports it, `null` when no retailer is partial, `null` when scoped to a wall that excludes the partial retailer, `null` on missing status.
- **Router, 14 cases**: query params parsed, merged aisle `chocolate`→`snacks` keeps its query, `%20` round-trips, four malformed paths resolve to `notFound`.
- **Every page rendered without throwing** (10 variants through an SSR bundle: Home with and without status, four Category states incl. an uncrawled aisle and a dead shelf, Cheapest, List, App).
- **Rendered markup asserted**: 2 real nav links and 4 `aria-disabled` spans, no `not-allowed` cursor, combobox attributes present, 5 footer links, no "My basket", hero at high priority, 5 lazy tiles, no `barcode-wide`.
- **Detector: 1 hit**, the waived kicker.

## Self-check

1. **Cover the logo.** Still unmistakably a grocery price record — newsprint ground, Fraunces, the ticket. Nothing visual was restyled; the new surfaces (banner, not-found) borrow the existing tag-and-ticket language.
2. **Neighbor test.** No competitor gets this from the same request: the unit-ladder caption and the partial-capture caveat exist because this product's data has bases and unfinished runs. The decision I changed deliberately — the not-found page uses the `NOT WIRED YET` tag idiom rather than a generic 404.
3. **Containers.** No net gain on existing screens; the whole-app error state became a banner instead of replacing the page. Two new surfaces were added because they did not exist.
4. **Colours.** Every one carries a job: tomato = needs attention (focus, caveat), ticket yellow = price tag (banner, SPECIAL), green = cheapest. No new hue.
5. **Dots.** None in this app, none added.
6. **Task path.** The sort chip is in the same place and now correct; the filters survive Back; one button appears at the end of a long grid.
7. **Detector.** One hit, waived in the chart with a reason.
8. **The fresh look. Not run** — it needs after screenshots and the browser install was denied.

## Not checked

- **Performance not profiled.** No Lighthouse, no Performance panel, no LCP/INP/CLS. The payload changes are byte counts.
- **Nothing was seen in a browser.** No screenshots at 375/768/1280/1920, no 200% zoom, no visual confirmation of the focus ring, the banner, the not-found page, the caveat line or the ladder caption. All were verified as code, markup or function output.
- **The caveat and ladder captions were not seen rendered** — they depend on effects that an SSR render does not run. The functions behind them are asserted against live data.
- No screen reader was run; the combobox wiring is correct by spec, unverified in use.
- Tab order not walked in a browser.
- `prefers-reduced-motion` not exercised.

## Follow-up: the outage banner was my own bug (same day)

Reported in use: the banner read *"Capture figures unavailable… Prices and shelf
tickets on this page still come from the latest capture."* The API was healthy
when checked. Two defects, both introduced by this treatment:

1. **It latched on a boot race and never retried.** `server/index.js:102` runs
   `loadObservations()` synchronously *before* `app.listen()` at `:129`.
   Measured: **32.5s to parse 502 runs**. Vite serves the page in ~0.6s, so the
   first `/api/status` of a fresh `npm run dev` is always refused — and the
   banner fired once and stayed. An outage banner was the normal appearance of
   the site while it started. The old full-page message at least said "make sure
   the server is running"; my banner replaced that with a wrong explanation.
2. **The copy asserted what it could not know.** If `/api/status` fails because
   nothing is listening, the prices and the cheapest wall failed too — so
   "prices still come from the latest capture" was false. This is the exact
   class of untruth the diagnosis was written to catch, shipped in the fix for it.

**Fixed**

- New `client/src/lib/retry.js`: retries quietly against a **45s deadline**
  (over the measured 32.5s, with headroom as the archive grows), delay rising
  500ms → 1s → **capped at 2s**, so once the server answers the page notices
  within 2s instead of sitting inside a long exponential wait. `cancel()`
  returns `{cancelled:true}` so an unmounting component sets no state; `done`
  never rejects. "Try again" is one attempt with no wait.
- The banner now appears **only after the deadline is spent**, and says only what
  it knows: *"Could not reach the price API. Capture counts and times are
  missing, and anything else on this page that needs the API will say so where
  it sits."*
- `client/src/lib/retry.test.mjs` — 7 tests on an injected clock, so the
  schedule is asserted rather than slept, including "survives a 32.5s boot" and
  "notices within 2s of the server coming up". Run:
  `node --test "client/src/lib/*.test.mjs"`.

Re-verified: build clean; detector still 1 waived hit; 9 page variants render;
the banner is confirmed absent from first paint and the old copy is gone.

**Recommended but not done — the root cause is in the server.** The honest fix
is for the API to `listen()` first and serve `503 {status:"warming"}` until
`loadObservations()` finishes, so clients can distinguish "starting" from
"broken" instead of inferring it from a refused connection. That changes server
boot semantics, which is outside the client scope I was given, so it is yours to
call. The client-side patience above is a cushion, not a cure: an archive large
enough to push the load past 45s would show the banner again.

## Still open (needs your call)

- **~4.3 MB of PNG remains oversized.** `hero-potato.png` is 1152×896 / 1.6 MB; the five tiles are 1248×832–1536×672 / 2.3 MB; `barcode.png` is 1536×672 / 964 KB rendered at `height: 24px`. Resizing or converting to AVIF/WebP needs an image dependency (`sharp`), and there is no ImageMagick or PIL on this machine — so I did not add one. Say the word and I will. The barcode is the single biggest win: ~960 KB for a 24-pixel strip.
- `cat-chocolate.png` (715 KB) is unreferenced since the chocolate aisle merged into snacks. Left in place in case it is wanted; say so and it goes.
