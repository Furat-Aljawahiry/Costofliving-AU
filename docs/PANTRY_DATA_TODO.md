# Canned & pantry: open rulings

The pantry matcher is curated judgement. This file lists every call made without
a rule to follow, so you can overturn it.

The ruling it all rests on is yours (15 Nov): **two listings are compared when
they are the same product from the same company — and, uniquely on this shelf,
when both are the two retailers' OWN labels of the same tier.** Canned tomatoes
from the Woolworths company may be compared with Coles canned tomatoes. Scope is
shelf-stable food: no drinks, no snacks.

- A ruling is changed in `server/data/pantry/lexicon.js`, or by a dated entry in
  `server/data/matching/overrides.js`. Never patch it in `names.js`.
- After any change, re-run
  `DATA_DIR=data/scratch/pantry-merged node server/scripts/pantry-report.mjs`
  and `npm run test:server`. The fixture
  (`server/data/pantry/fixtures/adversarial.json`) pins each ruling below with
  its reason.
- An unknown word is always **kept** in the key. A gap in the vocabulary can
  only cost a match, never make a wrong one.

## Status: built, hidden, reviewed once

Measured 29 Nov 2026 against the crawl described in
[`data/PANTRY_DISCOVERY.md`](../data/PANTRY_DISCOVERY.md).

- [x] **Discovery, 29 Nov.** Both category trees read live; the canned shelf
      crawled in full and read by hand.
- [x] **Full crawl of every in-scope shelf.** 14 Coles shelves (3,490 rows) and
      9 Woolworths shelves (3,595 rows); 7,085 products.
- [x] **Matcher.** `server/data/pantry/{lexicon,names,key,weights}.js`, wired
      into `matching/index.js` as the `pantry` domain and into
      `observations.js`. 54 tests, `npm run test:server` green at 543.
- [x] **Review lists.** `server/scripts/pantry-report.mjs` →
      `data/review/pantry/`.
- [x] **The hand pre-match, 29 Nov.** Every candidate pair — same maker or
      own-label tier, identical pack, words differing — listed by
      `server/scripts/pantry-candidates.mjs` and read one by one (964 of them).
      The repeated patterns became lexicon rulings; 16 one-off pairs became
      aliases in `overrides.js`. **1,174 keys at both retailers and 1,149 SKU
      pairs compared in an identical pack** — 35% of Coles' in-scope rows and
      34% of Woolworths', 125 of them own label. It was 736 pairs (23%) before
      this pass.
- [x] **All 79 compared own-label pairs read by hand.** Every one is the same
      product in the same pack. One wrong pair was found this way and fixed by
      reverting a ruling (`premium`, below).
- [ ] **Read `data/review/pantry/unmatched.txt`**, starting with the
      `OWN_LABEL_NEAR_MISS` bucket (384 rows), then the open rulings below.
- [x] **The multi-node run.** `index.py` now takes a LIST of shelves per
      retailer (`<RETAILER>_CATEGORY_TARGETS`, JSON) and crawls them back to
      back under one run_id into one CSV, merging the manifests —
      `requested_nodes` lists every node and each shelf keeps its own counts
      under `shelves`. One short shelf makes the capture `partial`, so no
      `_SUCCESS` is written. 46 checks in `batch_test.py`, including that the
      single-node aisles behave exactly as before.
- [x] **Lambda.** `infra/terraform/lambda_pantry.tf`: one function, two
      schedules (Woolworths 07:40 and 19:40 UTC, Coles 08:10 and 20:10), each
      crawling one retailer's shelves. **Applied 29 Nov** — 14 resources added.
      The same apply redeployed the shared zip to the other five crawler
      functions, which is inherent to the one-zip design.
- [ ] **Client.** `canned` still reads `NO CRAWL YET`; `CRAWLED` in
      `client/src/lib/categories.js` is untouched.
- [ ] **Publish.** `pantry.public` is `false`. `ENABLED_CATEGORIES=pantry` shows
      it on one server; `HIDDEN_CATEGORIES=pantry` stays the kill switch.

Of the 736 compared pairs, **Coles has a special on roughly half the shelf**
(1,750 of 3,490 rows flagged, 80 at exactly half price), so many headline gaps
are a promotion rather than a standing price difference. The comparison is true
on the day; the same question snacks raised (ruling 14 there) applies here.

## Rulings taken (overturn any of these)

| # | Ruling | Why | Where |
|---|---|---|---|
| 1 | **Own label matches own label, by TIER** — `house`, `house_value`, `house_premium`, `house_organic`, `house_freefrom` — not by retailer | Your ruling. The tier is in the key so Finest never meets Essentials | `lexicon.js` `HOUSE_TIERS` |
| 2 | **Coles Simply is the value tier**, opposite Woolworths Essentials | Simply Chopped Tomatoes 400 g $0.95 against Essentials Diced Tomatoes 400 g $0.95 | `lexicon.js` |
| 3 | **Macro is the organic tier**, opposite Coles Organic | Macro is a health range as much as an organic one — the shakiest row in the table; it yielded 6 correct pairs (passata, oats, flour, penne, spaghetti) | `lexicon.js` |
| 4 | **The pack comes from `package_size_raw`, never from `net_size_value`** | On a Woolworths multipack net size is ONE can: 46 of 46 `125g x 4 pack` rows say 0.125 kg. Compared on it, a 4-pack read 229% dearer than a single can | `weights.js` |
| 5 | **Only an identical pack is compared**, per pack, on the shelf price | 400 g, 410 g, 420 g and 425 g are all standard cans here. 336 pairs are shown and not compared for this reason alone | `weights.js` `samePack` |
| 6 | **A single pack never pairs with a multipack**, even at the same total weight | The corn-kernel trap again, from the other side | `weights.js` |
| 7 | **Two count-only packs of the same count ARE one pack** | 30 rows state `4 Pack` and no weight at all; counting is the only honest comparison left | `weights.js` |
| 8 | **THE PACKED FORM IS OUT OF THE KEY** (reversed 29 Nov). It is still parsed and shown, but it has no say in what counts as the same product | It came from the retailer's own shelf, and the two shelves disagree: Coles files olive oil under "Olive" (→ jar) where Woolworths says "COOKING OILS" (→ bottle); golden syrup is "Syrups & Toppings" at one and "SUGAR" at the other. "Extra Virgin Olive Oil 500mL" own label, same words, same pack, did not match. **+95 pairs** | `key.js` |
| 9 | **The distinction it existed for is kept by a word, not a shelf:** `dried` and `dry` are no longer consumed as form words, so "Dried Chickpeas" cannot share a key with a can of chickpeas | A claim the product's own name makes is better evidence than its shelf | `lexicon.js` `FORM_WORDS` |
| 10 | **No token rule may be form-scoped.** A rule that fires on one side of a pair and not the other is worse than keeping or dropping the word everywhere | "Hot Chilli Sauce 250mL" at both retailers, word for word, did not match because one shelf said bottle and dropped `sauce` while the other said jar and kept it | `lexicon.js` `REDUNDANT_IN_FORM` (now empty) |
| 11 | **`australian` is ignorable; `italian` is not** (changed 29 Nov) | "Australian" is a sourcing claim each retailer adds or omits at will on the same product — 16 pairs were blocked by it alone. "Italian" names a LINE both of them run beside an Australian one at a different price (own-label Italian diced tomatoes $1.10 against Australian $1.30), and that line still says Italian | `lexicon.js` `IGNORABLE` |
| 12 | **`can`, `tin`, `canned`, `tinned` are dropped** — but only because the form carries that fact | "Woolworths Canned Diced Beetroot" is Coles' "Diced Beetroot", $2.25/425 g both | `lexicon.js` `IGNORABLE` |
| 13 | **Measured noise words dropped:** family, liquid, grown, serve(s), natural, real, seasoning; the phrase "all natural" | Each was found on one side only of an otherwise word-for-word identical listing in the same pack | `lexicon.js` `IGNORABLE`, `PHRASES` |
| 14 | **"Traditional" is a default word**, with original, plain, classic, regular | Green's "Cake Mix Traditional Chocolate" is Coles' "Chocolate Cake Mix" | `lexicon.js` `DEFAULT_WORDS` |
| 15 | **`mix` and `pasta` say nothing in the dry form; `sauce` says nothing in a bottle or in a dry pack** | "French Onion Soup Mix 40g" = "French Onion Soup 40g"; "Spaghetti No 5" = "Spaghetti Pasta No 5"; Masterfoods "Creamy BBQ Sauce 250mL" = "Creamy BBQ 250mL" | `lexicon.js` `REDUNDANT_IN_FORM` |
| 16 | **A named fruit makes "fruit" redundant**; a pasta shape makes "durum wheat" redundant; "cereal" makes "breakfast" redundant; baked beans make "sauce" redundant; passata makes "tomato purée" redundant | All dried pasta is durum wheat and all baked beans are in a sauce — only one retailer ever says so | `lexicon.js` `REDUNDANT_WITH` |
| 17 | **"Organic" is dropped from the key body for a row that is already organic** (by the column or by its range) | Macro writes it into the name and Coles Organic does not, so keeping it stopped the organic tier pairing at all. A conventional line claiming the word still keeps it | `names.js` |
| 18 | **"Tempters" is John West's line word**, not a product word | Coles writes "Salmon Tempters Lemon Cracked Pepper", Woolworths "John West Salmon With Lemon Cracked Pepper" | `lexicon.js` `BRAND_WORDS` |
| 19 | **The brand phrase is cut from the name BEFORE singularising** | `singular('woolworths')` is `woolworth`; a token filter alone let the brand through and *every* Woolworths own-label row failed to key | `names.js` |
| 20 | **Out of scope, carried but never keyed:** drinks (tea, coffee, long-life milk, cordial, flavoured milk), snacks (muesli bars, biscuits, nuts, dried fruit), supplements, chilled and frozen lines | Your ruling. 387 of the 7,085 crawled rows, all from shelves inside the retailers' own Pantry nodes | `lexicon.js` `OUT_OF_SCOPE_*` |

## Reverted after review

| Ruling | What it bought | Why it went back |
|---|---|---|
| `premium` ignorable | ~4 pairs (Dole "Premium Pineapple Slices" = "Pineapple Slices") | It also NAMES A RANGE. With it dropped, Coles' own "Premium Mushroom Sauce 200mL" at $4.00 compared with Woolworths' plain "Mushroom Sauce 200g" at $2.60 — a 35% "gap" between two different products. A word that can name a range cannot be ignorable, whatever it buys |

## Open rulings — your call, with the cost measured

Each would add matches; each could also merge two different products. They are
left **unmatched** because that is the safe direction.

| Word | Pairs it would buy | The case against |
|---|---|---|
| `italian` on one side only | a few | Ruling 11: it names the line on canned tomatoes. (`australian` was taken on 29 Nov — see ruling 11) |
| `chunk` (tuna) | ~5, all own label | Tuna is sold in chunks, slices and shredded at different prices |
| `yellowfin`, `pacific`, `skipjack` | ~5 | Species and catch claims; Coles states them, Woolworths often does not |
| `gluten_free` | ~6 | A real attribute with its own price, even where the product happens to be gluten free anyway |
| `oil` on flavoured tuna | ~7 | "Tuna Chilli" vs "Tuna In Chilli Oil" — but dropping it would merge "Tuna In Oil" with plain tuna |
| `whole` | ~13 | A cut word: whole peppercorns are not ground, whole prunes are not pitted |
| `wholemeal` | ~6, mostly own label | Correctly blocked today: wholemeal self-raising flour is not white self-raising flour. **Do not change this one** |

## Also worth your decision

1. **mL against g.** A 200 mL sauce and a 200 g sauce are compared as the same
   pack (both retailers state the same number, and water-like sauces are ~1
   g/mL). For oil at 0.92 g/mL this is wrong by 8%, though no oil pair currently
   crosses units. Make it refuse a cross-unit pair, or leave it?
2. **Half-price weeks.** Coles has a special on half this shelf. Should the
   product page say "on special" beside the headline, or compare regular prices?
   Same open question as snacks.
3. **Pouch sauces are keyed `dry`.** Woolworths files them under gravy and
   stocks, which maps to `dry`. Harmless while both sides agree (the pairs are
   correct), but the word is wrong on the page.
4. **International Foods** is not crawled: 2,806 reported rows at the two
   retailers, mostly pantry goods. It needs the SKU-precedence rule first
   (`PANTRY_PLAN.md` §6).

## The multi-node run (done, 29 Nov)

The server's unit of capture is a run, and one run covers one category per
retailer. Fifteen shelf runs of category `pantry` that start within an hour are
treated as one capture photographed fifteen times and **fourteen are dropped** —
the first report run saw 237 of 7,085 rows for exactly this reason.

So the Lambda cannot write one run per shelf. `_run_one` in `index.py` now takes
several `(category, url, name)` targets for one retailer and writes one CSV
under one run_id, with every node in the manifest's `requested_nodes`. The
in-scope page budget is about 107 pages for Woolworths and 85 for Coles, which
is the same order as the snack crawl that fits one invocation.

`data/scripts/merge_pantry_runs.py` produces the same shape from shelf-by-shelf
LOCAL crawls, which is what the match numbers above are measured on; the Lambda
now emits it directly.

**Coles blocks a rapid series of crawls from one address.** The first pass lost
11 of 14 shelves to an Imperva interstitial after three crawls; they were
recovered by pinning `COLES_BUILD_ID` (the escape hatch `coles.py` documents)
and leaving 45 s between shelves. The deployed Lambda crawls through the
residential proxy, so this is a local-crawl hazard — but it is also a reason to
keep the per-shelf pacing in whatever the Lambda ends up doing.

## What the 29 Nov hand pre-match changed

Every candidate pair was listed by maker and read
(`node server/scripts/pantry-candidates.mjs --min 0.25`, 964 pairs). Reading
them by maker is what makes this tractable: one retailer's habit explains
dozens of pairs at a time, so the fix belongs in the lexicon, not in an alias.

| Round | Pairs compared | Coverage |
|---|---|---|
| Before | 736 | 23% |
| The form out of the key (ruling 8) | 831 | 26% |
| Own-label words: modena, crystals, segments, citrus, grain, salad, capsicum, `australian` | 881 | 27% |
| MasterFoods: nothing form-scoped; `sauce`/`mix`/`spice`/`blend` global; the "Herbs And Spices" range phrase | 950 | 29% |
| Heinz, Continental, Uncle Tobys, Maggi: Beanz, Big'n, Cup A Soup, squeezy, ready meal | 979 | 30% |
| Aeroplane, Edgell, McKenzie's, San Remo: range words, bicarb spellings, pasta numbers | 1,104 | 34% |
| Barilla, Carman's, Green's, Kellogg's, Maggi: choc, arrabbiata, genovese, Pop Tart counts | 1,133 | 35% |
| The 16 aliases | **1,149** | **35%** |

Three kinds of rule came out of it, and the order matters:

1. **A word one retailer writes and the other does not**, on the same product
   in the same pack at the same price → `IGNORABLE`. Each one in that list has
   its evidence beside it.
2. **A word another word already implies** → `REDUNDANT_WITH`. Arrabbiata is
   the chilli one; pesto genovese is basil pesto; every jarred herb is dried;
   all dried pasta is durum wheat; Rice Bubbles are puffed rice.
3. **A range name the maker owns** → `BRAND_WORDS`, scoped to that brand.
   Continental's "Sensations", Nando's "Peri-Peri", Aeroplane's "Mango Mania",
   John West's "Tempters" and "Yellowfin", McKenzie's "Dried".

**Checked, not assumed.** After each round, the compared pairs whose two names
agree least were read — that is where a bad rule shows first. At the end, **no
compared pair has names agreeing under 50% AND prices differing by more than
25%**, and the 24 widest price gaps among the 115 least-similar pairs are all
the same product (the gaps are specials). The low name agreement is almost
always Coles leaving the brand out of the name where Woolworths prints it.

**What is still unmatched is mostly not matchable.** The residue is dominated
by lines one shop simply does not stock, and by genuine variants a shopper
would not want merged: hot against medium, extra virgin against classic,
crushed against diced, chunks against slices, 99% fat free against regular.
