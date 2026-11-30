# Cost of Living AU — chart

## Product

A public price record for Australian groceries: every Woolworths and Coles
price the crawlers reach, every week, kept so anyone can check what food costs
and what it cost before. Not a shopping app and not a deals site — the claim it
makes is that the numbers are observed and provable.

## Platforms and stack

- Web only. React 18 + Vite 5, CSS Modules, `recharts`, a hash router in `App.jsx`.
- Node/Express API (`server/`) owns every number; the client renders and never
  computes a total, a saving or a comparison (`client/src/services/api.js`).
- No database. The crawler CSVs in `data/out` are the source of truth.
- Light theme only, declared with `color-scheme: light`.

## Top tasks

1. Find the cheapest version of a thing on sale today, and trust the answer.
2. Read what an aisle costs now and how it has moved since 2014.
3. Build a list and have it priced per store.

## Brand decisions

These are the identity. Do not "modernise" them.

- **Newsprint, not product UI.** `--paper` #f4f0e6 ground, `--paper-2` cards,
  `--receipt` for receipt surfaces. No white app background.
- **Fraunces** (`--serif`, `SOFT 0 / WONK 1`) for headlines, names and figures
  that are read; **Inter** for UI; **Roboto Mono** for anything the machine
  reports — capture times, counts, provenance, selection rules.
- **Tomato `--accent` #d7472f** is attention: the kicker, the focus ring, and a
  caveat on a published number.
- **`--ticket` #ffd51f is the shelf edge** — the hero ticket, a SPECIAL flag,
  the outage banner. It means "this is a price tag".
- **`--cheap` #176b3a** means cheapest or a fall. Never decoration.
- **Retailer colours** (`--woolworths`, `--coles`, `--aldi`, `--market`) are for
  badges and chart lines only, never page colour. Stated in `index.css`.
- **The signature:** paper artefacts rendered as objects — the shelf ticket
  rotated 2° with a hard offset shadow, perforated receipt rules, a barcode.
- **Tabular figures everywhere** (`font-variant-numeric: tabular-nums`).

## Accepted

Do not re-flag these.

- **`tracked-caps-label` on `DidYouKnow.module.css:13`** (`.kicker`, 11px/900
  tracked uppercase). In a newsprint identity a mono caps kicker is period
  typography, not a generated eyebrow. It appears on one component, not above
  every section.
- **Light theme only.** `color-scheme: light` is deliberate: the product imitates
  printed paper, and there is no dark newsprint. Not a missing dark mode.
- **`NotWired` placeholders on Home.** The design was built ahead of the data on
  purpose. An honest hatched placeholder naming the missing input is the house
  style and is preferred to hiding the section or inventing a number. Judge the
  `needs` string, not the presence of the block.
- **Custom chips and controls** rather than native `<select>`. They are real
  `<button>`s with visible active state; the shelf chips also carry counts.

## Rules this project holds itself to

- A number is rendered only if it came from a crawler CSV or an ABS series.
  Everything else is a `NotWired` block that names the missing data.
- Provenance travels with every figure: capture time, retailer, selection rule,
  and whether the run that produced it finished (`cheapestFromPartial`).
- Comparability is a server decision. The client must not derive a delta,
  total or saving — see the comment in `services/api.js`.
- Unit prices are never compared across bases. `lib/unit.js` normalises first;
  `$/kg`, `$/L` and `$/ea` are separate ladders.

## The one client↔crawler contract

`client/src/lib/unit.js` is the only client code coupled to a crawler
guarantee, so it is the thing to re-check when the Lambda's unit handling
changes. The guarantee, from `infra/terraform/lambda/category_crawler/crawler.py`:

- **Exactly one** `price_per_kg` / `price_per_l` / `price_per_each` is populated
  per row (spec 6.4, `crawler.py:364`), and `to_base()` (`:252`) closes the
  canonical basis set at **kg, L, ea** — grams fold into kg, millilitres into L.
- Measured on the 2026-11-30 capture: 90.5% of fruit & veg rows and 98.8% of
  pantry rows carry one canonical field; **0 rows** populate more than one.
- `normaliseUnitPrice` reads those canonical fields first and only parses the
  retailer's printed `unit_measure` label as a fallback. On today's data the
  fallback rescues nothing, because a row with no canonical basis also has a
  null `unit_price` — it is a safety net, not the working path.

If the crawler ever gains a basis outside kg/L/ea (per dozen, per sheet), those
rows degrade gracefully — family `""`, sorted last, never mis-ranked — but
`PER_CANONICAL`, `FAMILY_OF`, `FAMILY_RANK` and `FAMILY_LABEL` in `unit.js` need
the new unit added. Nothing else in the client cares.

## Visits

visits: on — `.unslop-anything/visits/`
