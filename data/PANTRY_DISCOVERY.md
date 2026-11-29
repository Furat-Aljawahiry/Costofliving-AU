# Canned & pantry: discovery, 29 Nov 2026

What the live category trees and the crawls show. Written before the aisle was
built; §6 records what the full crawl of every in-scope shelf then produced.
The plan this answers is [`docs/PANTRY_PLAN.md`](../docs/PANTRY_PLAN.md) §2; the
rulings it leads to will go in `docs/PANTRY_DATA_TODO.md`.

Counts in this file are **reported** counts — what each retailer says the node
holds, read from its own tree — not rows written. They move with the store the
session resolves to (Woolworths' store follows the exit IP; 1101 is this
machine's baseline), so treat them as the shape of the shelf, not as a census.

## How to reproduce

```sh
# Woolworths node ids and the whole tree, one GET, no crawl:
curl -s https://www.woolworths.com.au/apis/ui/PiesCategoriesWithSpecials
# Coles' tree, with per-node product counts, rides inside every browse page:
#   __NEXT_DATA__ .props.pageProps.initialState.digitalGraphQLApi
#     .queries['GetProductCategories(...)'].data.productCategories
curl -s https://www.coles.com.au/browse/pantry

export MSYS_NO_PATHCONV=1
python data/scripts/crawl_category.py --retailer coles --category canned-food-soups-noodles \
    --url /browse/pantry/canned-food-soups-noodles --name "Canned Food, Soups & Noodles" \
    --out data/scratch/pantry/coles_canned_20261129
python data/scripts/crawl_category.py --retailer woolworths --category 1_23C59D3 \
    --url /shop/browse/pantry/canned-food-instant-meals --name "Canned Food & Instant Meals" \
    --out data/scratch/pantry/woolworths_canned_20261129
```

## 1. The two shelves

| | Coles | Woolworths |
|---|---|---|
| Node | `pantry`, "Pantry" | `1_39FD49C`, "Pantry" |
| Reported | **6,167** | **9,885** |
| Page size | 48 | 36 |
| Pages for the whole node | **129** | **275** |

For comparison, the snacks crawl that already needed two schedules to stay clear
of the 900 s Lambda ceiling was 37 pages (Coles) and 77 (Woolworths).

**Decision: pantry is crawled per sub-shelf, not per retailer.** One target per
retailer cannot finish, and a single target would also crawl the shelves §1 of
the plan excludes. The sub-shelf targets are in §3.

## 2. The sub-shelves, and which are in scope

Woolworths, children of `1_39FD49C` (36 per page):

| Node | Shelf | Reported | Pages | Scope |
|---|---|---|---|---|
| `1_23C59D3` | Canned Food & Instant Meals | 862 | 24 | **in** |
| `1_8458E3A` | Baking | 2,711 | 76 | **in** — but see §2.1 |
| `1_C7A623D` | Breakfast & Spreads | 549 | 16 | **in** |
| `1_F779C5C` | Herbs & Spices | 739 | 21 | **in** |
| `1_83608CE` | Cooking Sauces & Recipe Bases | 679 | 19 | **in** |
| `1_F43CC25` | Condiments | 430 | 12 | **in** |
| `1_B5F8608` | Pasta, Rice & Grains | 312 | 9 | **in** |
| `1_E216643` | Oil & Vinegar | 136 | 4 | **in** |
| `1_69A326C` | Desserts | 92 | 3 | **in** |
| `1_8A702B7` | Tea & Coffee | 839 | — | out: drinks |
| `1_0B44952` | Long Life Milk | 88 | — | out: drinks |
| `1_EEEE0B7` | Muesli Bars & Snack Bars | 184 | — | out: the snacks aisle holds these |
| `1_53601CD` | International Foods | 1,228 | — | undecided, §4 |

In scope: **6,510 rows, 184 pages.** Out: 1,111. Undecided: 1,228.

Coles, children of `pantry` (48 per page):

| Node | Shelf | Reported | Pages | Scope |
|---|---|---|---|---|
| `canned-food-soups-noodles` | Canned Food, Soups & Noodles | 874 | 19 | **in** |
| `sauces` | Sauces | 445 | 10 | **in** |
| `baking` | Baking | 442 | 10 | **in** |
| `pickled-vegetables-condiments` | Pickled Vegetables & Condiments | 387 | 9 | **in** |
| `breakfast` | Breakfast | 329 | 7 | **in** |
| `pasta-rice-legumes-grains` | Pasta, Rice, Legumes & Grains | 319 | 7 | **in** |
| `herbs-spices` | Herbs & Spices | 311 | 7 | **in** |
| `jams-honey-spreads` | Jams, Honey & Spreads | 192 | 4 | **in** |
| `desserts` | Desserts | 124 | 3 | **in** |
| `oil` | Oil | 104 | 3 | **in** |
| `stocks-gravy` | Stocks & Gravy | 101 | 3 | **in** |
| `sweeteners` | Sweeteners | 39 | 1 | **in** |
| `sugar` | Sugar | 36 | 1 | **in** |
| `vinegar` | Vinegar | 35 | 1 | **in** |
| `coffee` / `tea` | Coffee, Tea | 335 / 186 | — | out: drinks |
| `health-foods` / `health-foods-sports-nutrition-diet` | Health Foods (×2) | 417 / 458 | — | out: supplements |
| `local-foods` | Local Foods | 30 | — | out: a merchandising shelf, duplicates others |
| `international-foods` | International Foods | 1,578 | — | undecided, §4 |

In scope: **3,738 rows, 85 pages.** Out: 1,426. Undecided: 1,578.

So the in-scope aisle is about **10,250 reported listings across 269 pages** —
roughly 2.3× the snacks crawl, and the reason for the per-shelf targets.

### 2.1 The one count that does not look like the other

Woolworths Baking reports **2,711** against Coles' **442**, six times as many, on
a shelf where the two assortments cannot really differ by six. Two candidate
explanations, and they have different consequences:

- **Everyday Market (marketplace) listings.** The snacks crawl found 933 of
  Woolworths' 2,751 were marketplace sellers, which the crawler always skips. If
  that is what this is, the page budget stands but the written rows will be far
  fewer than 2,711.
- **A genuinely deeper shelf** (cake decorating, moulds, hundreds of sprinkles).
  Then most of it is non-food and the scope filter has work to do here.

Either way the pairing is unaffected — a marketplace row is never written, and a
non-food row is `out_of_scope` — but the Baking target's page budget cannot be
trusted until one crawl of it has run. It is the only shelf where the two
retailers' reported counts disagree by more than 2×.

## 3. The crawl targets

Nine Woolworths targets and fourteen Coles ones is more EventBridge targets than
the aisle deserves. Grouped to keep each invocation under ~40 pages and to put
the same goods in the same run on both sides:

| Group | Woolworths | Coles |
|---|---|---|
| **canned** | `1_23C59D3` (24 p) | `canned-food-soups-noodles` (19 p) |
| **dry** | `1_B5F8608` (9 p) | `pasta-rice-legumes-grains`, `sugar`, `sweeteners` (9 p) |
| **baking** | `1_8458E3A` (76 p, §2.1) | `baking` (10 p) |
| **flavour** | `1_F779C5C`, `1_F43CC25` (33 p) | `herbs-spices`, `pickled-vegetables-condiments`, `stocks-gravy` (19 p) |
| **sauce+oil** | `1_83608CE`, `1_E216643` (23 p) | `sauces`, `oil`, `vinegar` (14 p) |
| **breakfast** | `1_C7A623D`, `1_69A326C` (19 p) | `breakfast`, `jams-honey-spreads`, `desserts` (14 p) |

All six write under one `pantry` prefix per retailer, so the category stays one
aisle on the site and the drift check still compares pantry with pantry. Baking
is its own group precisely because §2.1 makes its size unknown.

## 4. Open: International Foods

Both retailers carry an International Foods shelf **inside Pantry** (W 1,228 ·
C 1,578) *and* a top-level International Foods node (W `1_F229FBE` ·
C `international-foods`, 1,385). Most of what is on it is pantry goods — soy
sauce, coconut milk, rice, noodles, spice pastes — and the plan's scope says
shelf-stable food is in.

It is left out of §3's targets for now, for the reason §6 of the plan gives: a
SKU crawled on two shelves lands in whichever loaded first. Including it means
settling the precedence rule *and* deciding whether the top-level node is crawled
too. It is 2,806 reported rows, so it is not a rounding error — it is the next
decision after the aisle ships.

## 5. What the canned sample shows

The canned shelf was crawled in full at both retailers on 29 Nov — the aisle's
core, and the shelf your ruling named. Both runs are `complete`:

| | Coles | Woolworths |
|---|---|---|
| Reported / written | 874 / **874** | 862 / **862** |
| Pages | 19 | 24 |
| Rows with a price | 856 | 843 |
| Marketplace skipped · proxy rotations | 0 · 0 | 0 · 0 |
| Store (egress direct) | 7674 | 1101 |

Nothing was lost. Unlike the snacks discovery runs, which were both `partial`,
this shelf paginates cleanly.

### 5.1 Own label is a sixth of the shelf, not a third

| Tier | Coles | Woolworths |
|---|---|---|
| `house` | 125 (Coles) | 142 (Woolworths) |
| `house_value` | 29 (Coles Simply) | 9 (Woolworths Essentials) |
| `house_organic` | 5 (Coles Organic) | 16 (Macro) |
| `house_freefrom` | 3 (Coles I'm Free From) | 0 |
| **Own label total** | **162 / 874 (18.5%)** | **167 / 862 (19.4%)** |

The plan guessed 30–40%. It is about 19% on both sides — lower than snacks' 25%.
`Coles Finest` and `Woolworths Gold` do not appear on this shelf at all, so the
`house_premium` row of the tier table is untested here. Brand is never blank.

**Coles Simply is a value line, and the plan's tier table missed it.** It is
Coles' answer to Essentials (Coles Simply Chopped Tomatoes 400 g $0.95 against
Woolworths Essentials Diced Tomatoes 400 g $0.95), which settles plan §9.2: Coles
*does* still run a value brand, so `house_value` pairs on both sides.

### 5.2 How size is stated — and the trap in it

| Stated as | Coles | Woolworths | Means |
|---|---|---|---|
| `400g` | 864 | 773 | the total weight |
| `125g x 4 pack` | 0 | 46 | **unit** weight × count |
| `425g 5 pack` | 0 | 23 | total weight and a count |
| `4 Pack` | 10 | 20 | a count only, no weight anywhere |

`net_size_value` is present on **100% of rows at both retailers**, which is why
the plan treated it as the pack. It is not:

> **On a Woolworths multipack, `net_size_value` is ONE unit, not the pack.**
> 46 of 46 `125g x 4 pack` rows carry `net_size_value=0.125 kg`. Coles states the
> total instead (`Corn Kernels 4 Pack`, `package_size_raw=500g`, `net=0.5 kg`).

Compared on `net_size_value`, "Woolworths Canned Corn Kernels 125g x 4 pack"
($2.80, really 500 g) matches Coles' single 125 g can ($0.85) and reads as a
**229% price difference**. The first prototype did exactly that. The pack must be
parsed from `package_size_raw`, as `snacks/weights.js` already does, and
`net_size_value` must never be the pack on its own. Woolworths flags these rows
`CUP_PRICE_MISMATCH`, which is a usable second check.

The `4 Pack` rows (30 across the two shelves) state a count and no weight at all
— `net_size_value=4`, `net_size_uom=ea`. They are comparable only with another
4-pack of the same product, by count.

No listing on either shelf states a **drained** weight in its name, so plan
§5.2's worry does not arise on this shelf. Check it again on the fish shelf of a
later crawl.

### 5.3 The subcategory names, which have to supply the form

Coles ships 11 clean display shelves; Woolworths ships 9 buying groups in caps:

| Coles | Woolworths |
|---|---|
| Fish & Seafood 195 · Soups 160 · Canned Vegetables 123 · Canned Fruit 96 · Noodles 63 · Instant Meals & Sides 59 · Baked Beans & Spaghetti 53 · Rice 51 · Canned Meat 38 · Beans & Legumes 25 · Condensed & Evaporated Milk 11 | CANNED FISH 222 · AMBIENT SOUPS 170 · CANNED VEGETABLES 145 · PREPARED AND READY MEALS LONG LIFE 122 · CANNED FRUIT 106 · NOODLES 59 · SIDE DISHES 35 · HEALTH FOOD PANTRY 1 · blank 2 |

Neither retailer has a "canned tomatoes" shelf: tomatoes sit inside Canned
Vegetables on both sides. So the form has to come from the name plus the
subcategory, exactly as snacks does, and `FORM_FROM_SUBCATEGORY` needs both
spellings (`CANNED FISH` and `Fish & Seafood`).

### 5.4 The prototype match, and your canned tomatoes

A throwaway prototype of the key in §3 of the plan — tier for own label, brand
otherwise, tokens sorted, identical pack — over the two shelves:

| | |
|---|---|
| Keys present at both retailers | **195** (30 of them own label) |
| SKU pairs compared (same key, identical pack) | **201**, of which **26 own label** |
| Same key, different pack (shown, not compared) | 140 |
| Coverage | **23.0%** of Coles' 874, **23.3%** of Woolworths' 862 |

Your own example works, and so does the tier:

```
MATCH  house:australian.diced.tomato
       C 400g $1.30  Australian Diced Tomatoes
       W 400g $1.30  Woolworths Diced Australian Tomatoes
MATCH  house:diced.italian.tomato       C 400g $1.10   W 400g $1.10
MATCH  house:diced.italian.tomato       C 800g $2.00   W 800g $2.00
MATCH  house_value:brine.tuna           C 425g $3.30   W 425g $3.30  (Essentials)
MATCH  house:beetroot.sliced            C 425g $2.00   W 425g $1.35  <- a real 48% gap
MATCH  house:carrot.pea                 C 420g $1.80   W 420g $1.80
```

All 26 own-label pairs were read by hand. Every one is the same product in the
same pack. The novel rule holds on this shelf.

Note that Coles runs **both** an Australian and an Italian own-label diced
tomato, at different prices ($1.30 and $1.10), and so does Woolworths. Origin is
not decoration here; it names the line. That is the evidence for keeping origin
in the key (plan §3.3) — and §5.5 is what that costs.

### 5.5 What vocabulary would buy, and what it would cost

126 of Coles' 162 own-label rows have no counterpart key. Reading the near
misses — same tier, token sets within two words — three groups come out:

**Worth a ruling (one side adds a word that says nothing):**

| Coles | Woolworths | The word |
|---|---|---|
| Pear Slices In Juice 410g | Woolworths **Australian** Pear Slices In Juice | origin, stated on one side |
| **Australian** Apricot Halves In Juice 410g | Woolworths Apricot Halves In Juice | origin, the other way round |
| Mandarin **Segments** In Syrup 310g | Woolworths Mandarin In Syrup 310g | `segments` |
| **Pitted** Lychees In Syrup 560g | Woolworths Lychees In Syrup 560g | `pitted` |
| Baby Carrots 410g | Woolworths **Whole** Baby Carrots 410g | `whole` |
| French Onion Soup **Mix** 40g | Woolworths Essentials French Onion Soup 40g | `mix` |
| Yellowfin Tuna **Chunks** In Oil | Woolworths Yellowfin Tuna In Oil | `chunks` |
| **Pacific Yellowfin** Tuna Chunks In Springwater | Woolworths Tuna Chunks In Springwater | species marketing |

**Must stay apart, and the key gets this right already:** Apple Slices vs Peach
Slices · Crushed vs Italian tomatoes · Mussels vs **Smoked** Mussels · Tuna in
oil vs tuna in **olive** oil.

**The cost of the origin ruling is about four pairs on this shelf** (pears,
apricots). Keeping origin keyed is still the right call, because §5.4 shows both
retailers price an Australian line differently from an Italian one — but it is a
measured cost, not a free rule, and it belongs in the TODO as such.

### 5.6 Two parser notes, both learned the hard way

1. **Cut the brand's words before singularising, not after.** `woolworths`
   singularises to `woolworth`, which a filter built from the brand column no
   longer recognises, so the brand word survives into the key and *every*
   Woolworths own-label row fails to match. The prototype scored **zero**
   own-label pairs until this was fixed. `snacks/names.js` is immune because
   `stripLeading` removes the brand phrase from the name first; pantry must do
   the same and not rely on a token filter alone.
2. **Woolworths repeats a trailing word** from its variety field: "Woolworths
   Apricot Halves In Juice **Apricot**", "Woolworths Whole Baby Carrots **Baby**",
   "Woolworths Essentials Tuna In Oil **IN OIL**". De-duplicating tokens absorbs
   it, so the key must be a set, not a list.

---

## 6. The full crawl, same day

Every in-scope shelf, crawled shelf by shelf: **14 Coles shelves (3,490 rows)
and 9 Woolworths shelves (3,595 rows)**. Reproduce with the commands in §1 per
shelf, then merge, because the server's unit of capture is a run:

```sh
python data/scripts/merge_pantry_runs.py --in data/scratch/pantry --out data/scratch/pantry-merged
DATA_DIR=data/scratch/pantry-merged node server/scripts/pantry-report.mjs
```

Two things the first pass taught, both recorded in `docs/PANTRY_DATA_TODO.md`:

- **Coles blocks a rapid series of crawls from one address.** Shelves 4 to 14
  came back as an Imperva interstitial ("Pardon Our Interruption") within
  minutes. They were recovered by pinning `COLES_BUILD_ID` — the escape hatch
  `coles.py` documents for exactly this, HTML interstitialled while the data
  route keeps answering — and leaving 45 s between shelves. A plain browser
  fetch of the same page still returned 200 with `__NEXT_DATA__`, which is where
  the buildId came from.
- **Woolworths' shelf counts are inflated.** Baking reports 2,711 and wrote 555;
  Pasta/Rice/Grains reports 312 and wrote 304. That answers §2.1: the Baking
  anomaly is the reported count, not the shelf. Several Woolworths shelves
  finished `partial` for the same pagination drift the meat and snack discovery
  runs saw.

### What the matcher then made of it

| | |
|---|---|
| Products loaded | 7,085 (Coles 3,490, Woolworths 3,595) |
| Out of scope (drinks, snacks, supplements, chilled) | 387 |
| Unparsed | 2 |
| Match keys at both retailers | **785** |
| SKU pairs compared, identical pack, per pack | **736** |
| …of which own label | **79** |
| Same key, different pack — shown, not compared | 514 |
| Coverage | **23% of Coles' in-scope rows, 21% of Woolworths'** |

For comparison, produce sits at 22% and meat at 30% with mature lexicons.

Coverage moved 20% → 22% → 23% across two rounds of rulings read off the
near-miss buckets (642 → 705 → 740 pairs), then back to 736 when one ruling was
reverted for being unsafe (`premium`, PANTRY_DATA_TODO). The remaining
`OWN_LABEL_NEAR_MISS` bucket is 384 rows and is where the next slice is.

**Half this shelf is on special at Coles** — 1,750 of 3,490 rows flagged, 80 at
exactly half price — so a cluster of exactly-100% deltas in the matched list is
a promotion, not a data fault. It was checked: `was_price_aud` is exactly twice
`price_aud` on those rows, with `promo_text=SPECIAL`.
