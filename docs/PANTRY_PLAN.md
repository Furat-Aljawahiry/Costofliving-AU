# Canned & pantry — execution plan

**Status:** plan, written 2026-11-15. **Phases 1–7 are done, 29 Nov:** the aisle
is crawled, parsed, matched, tested and reviewed, and it is **hidden**
(`pantry.public = false`). Phases 8–10 — the Lambda, the client and publishing —
are not started. The rulings and the open questions are in
[`PANTRY_DATA_TODO.md`](PANTRY_DATA_TODO.md); the crawl and the shelf-by-shelf
numbers are in [`data/PANTRY_DISCOVERY.md`](../data/PANTRY_DISCOVERY.md). The
sections below carry the corrections that measurement forced.

**Where it got to:** 7,085 products crawled (Coles 3,490, Woolworths 3,595),
387 of them out of scope; **785 match keys at both retailers and 736 SKU pairs
compared in an identical pack** — 23% of Coles' in-scope rows and 21% of
Woolworths'. 79 of those pairs are own label, and all 79 were read by hand.
**Implements:** ROADMAP P2.6 (the next packaged aisle) · **Aisle:** the `canned`
home tile, "Canned & pantry", which has read `NO CRAWL YET` since the tile grid
was drawn.
**Companion docs:** [`SNACKS_DATA_TODO.md`](SNACKS_DATA_TODO.md) (the matcher this
copies), [`CROSS_RETAILER_MATCHING.md`](CROSS_RETAILER_MATCHING.md) §3.4 (why the
produce key does not reach packaged goods), [`GROCERY_LIST_PLAN.md`](GROCERY_LIST_PLAN.md)
(the feature that gets most of the benefit).

---

## 0. The ruling this is built on

Yours, 15 Nov:

> Match if it is the same product from the same company. Otherwise the only
> companies you can match are the original Coles and Woolworths own brands — so
> canned tomatoes from the Woolworths company can be matched to Coles canned
> tomatoes. Anything dried and long-lived; no drinks, no snacks.

Three cases, and they are the whole design:

| Case | Rule | Example |
|---|---|---|
| **Branded** | Same maker only, and then the same product: brand, type, variant and pack must all agree | Ardmona diced tomatoes 400 g ↔ Ardmona diced tomatoes 400 g. Never Ardmona ↔ Annalisa |
| **Own label** | The two retailers' own labels **do** match each other, same tier | Coles Diced Tomatoes 400 g ↔ Woolworths Diced Tomatoes 400 g |
| **Across the line** | An own label never matches a branded product | Coles Diced Tomatoes ↔ Ardmona: no |

**This is the one place pantry departs from snacks**, where ruling 1 is "own label
never matches" — a Coles chip is not a Woolworths chip. The reason it flips here
is that these goods are commodities with a legislated content statement: a 400 g
can of diced tomatoes in tomato juice is the same specified thing whoever packs
it, which is not true of a corn chip. A premium own label against a budget one is
*not* that, so the tier stays in the key (§3.2).

The consequence to be honest about: **own-label pairs are the risky pairs**, and
they are not protected by a brand agreeing on both sides. They get their own
column in the review lists and their own sign-off (§7 phase 6).

---

## 1. Scope: what the aisle holds

"Dried, long-lived, no drinks, no snacks" — read as: shelf-stable food you cook
or assemble with, where the pack is the product.

**In**

- Canned and jarred vegetables, tomatoes, beans and legumes, fruit, soup
- Canned fish and canned meat (tuna, salmon, sardines, ham)
- Dried pasta, noodles, rice, couscous, grains, lentils and dried legumes
- Flour, sugar, baking goods, salt, herbs, spices, stock
- Breakfast cereal, oats
- Oils, vinegar, shelf-stable sauces, pastes, spreads, honey, jam

**Out**

| Out | Why |
|---|---|
| Everything drinkable: soft drink, juice, cordial, water, UHT milk, **tea, coffee, drinking chocolate**, powdered drinks | Your ruling. Tea and coffee are the awkward ones: they are dried and long-lived, but they are drinks, and coffee is already promised on the *Everyday staples* tile |
| Chips, biscuits, crackers, chocolate, lollies, muesli bars, **nuts and dried fruit** | Already an aisle (`snacks`), and nuts and dried fruit are inside it (`data/SNACKS_DISCOVERY.md`). Re-keying them here would double-list them (§6) |
| Chilled, frozen, fresh bread, deli | Not long-lived |
| Pet food, cleaning, health & beauty, baby formula | Not food, or not food we compare |

**Borderline, decide before the lexicon is written** (my recommendation in bold):
instant noodles — **in** (a pantry staple, not a snack); microwave rice pouches —
**in**; jarred pasta sauce — **in**; condiments such as ketchup and mayonnaise —
**in**; confectionery-adjacent spreads such as Nutella — **in**, it sits on the
spreads shelf at both retailers; cake mix — **in**; protein powder and
supplements — **out**; canned pet food — **out**.

Two of these excluded shelves (tea and coffee; nuts and dried fruit) sit *inside*
the retailers' own Pantry nodes, so the exclusions have to be enforced at the
server as a scope filter, not merely by choosing a crawl target. That is an
`out_of_scope` kind, exactly as meat does for its non-meat rows
(`server/data/meat/key.js`).

---

## 2. Discovery comes first, and it decides the crawl shape

**Done, 29 Nov — [`data/PANTRY_DISCOVERY.md`](../data/PANTRY_DISCOVERY.md) has the
answers.** In short: Woolworths Pantry is `1_39FD49C` with 9,885 listings (275
pages) against Coles' 6,167 (129), so the aisle is crawled **per sub-shelf** in
six groups; Tea & Coffee, Long Life Milk and Muesli Bars sit inside the Pantry
node and are filtered out; the canned shelf was crawled in full at both
retailers (874 and 862 rows, both `complete`) and a prototype of the key below
compares 201 pairs, 26 of them own label, at 23% coverage.

The method is kept here because the next shelf repeats it.

```sh
export MSYS_NO_PATHCONV=1
python data/scripts/crawl_category.py --retailer coles --category pantry \
    --url /browse/pantry --name "Pantry" \
    --out data/scratch/pantry/coles_pantry_<date>
python data/scripts/crawl_category.py --retailer woolworths --category <node id> \
    --url /shop/browse/pantry --name "Pantry" \
    --out data/scratch/pantry/woolworths_pantry_<date>
```

The Woolworths node id is unknown and is the first thing to read off the live
category tree; do not guess it from another shelf's format. Output goes to
`data/scratch/` (gitignored), never `data/out`, which the server loads wholesale.

**What to measure, and what each number decides:**

1. **The size of each node, in listings and in pages.** Pantry is the biggest
   shelf either retailer has — expect it to dwarf snacks' 1,710 / 2,751. Snacks
   already needed two schedules because 114 pages through the residential proxy
   sits near the 900 s Lambda ceiling. If Pantry is 200+ pages per retailer then
   **one target per retailer will not finish**, and the Lambda has to be driven
   per sub-shelf — several EventBridge targets, each with its own
   `{"retailer": ..., "category": ...}` event — rather than one per retailer.
   This is the biggest unknown in the plan and the cheapest to answer.
2. **Which sub-shelves the node carries**, specifically whether tea/coffee and
   nuts/dried fruit are inside it, and exactly how their subcategory strings
   read, because those strings drive the scope filter.
3. **Own-label share, per tier.** Snacks was about 25% own label. Count `Coles`,
   `Coles Simply`, `Coles Finest`, `Woolworths`, `Woolworths Gold`, `Essentials`,
   `Macro` and `Coles Organic` separately: the tier table in §3.2 should be built
   from what is on the shelf, not from memory.
   **Measured: 18.5% (Coles) and 19.4% (Woolworths)** on the canned shelf — not
   the 30–40% this plan first guessed, and below snacks. The own-label rule is
   therefore a smaller lever than it looked; it is still the only way those rows
   compare at all. `Coles Finest` and `Woolworths Gold` are absent from this
   shelf, so `house_premium` is untested.
4. **How size is stated.** Expect canned goods to be stated cleanly on both sides
   (`400g`, `4 x 400g`), and expect the drained-weight question to appear — a can
   states net weight, some state both. If drained weight is ever the only figure,
   record it here, because then two 400 g cans are not necessarily comparable.
5. **The own-label naming gap.** Pull every own-label pair whose tokens *nearly*
   agree and read them. Own-label names are terse and the two retailers choose
   different words ("Four Bean Mix" vs "Mixed Beans", "Tomatoes Diced" vs "Diced
   Tomatoes"). That list becomes the synonym table in §4, and it is the work that
   decides the match rate.

---

## 3. The key

### 3.1 Shape

```
pantry:<brand>:<form>:<token.token...>
```

- `brand` — the canonicalised brand, or an own-label tier token (§3.2).
- `form` — the **packed form**: `can`, `jar`, `bottle`, `pouch`, `dry`, `sachet`.
  A can of chickpeas is not a bag of dried chickpeas, and nothing else in the key
  separates them. The name's own form word wins; a name with none takes its
  retailer's subcategory.
- the tokens — every remaining word of the content and the variant, singular,
  packaging words out, sorted.

The pack is **not** in the key, for the same reason as snacks: one side may state
only a count and the other only a weight. It is checked when a pair is compared
(§5).

Worked, with your own example:

| Listing | Key |
|---|---|
| Coles · brand `Coles` · "Coles Diced Tomatoes 400g" | `pantry:house:can:diced.tomato` |
| Woolworths · brand `Woolworths` · "Woolworths Tomatoes Diced 400g" | `pantry:house:can:diced.tomato` |
| Coles · brand `Ardmona` · "Ardmona Rich & Thick Diced Tomatoes 400g" | `pantry:ardmona:can:diced.rich.thick.tomato` |
| Coles · brand `Coles Finest` · "Coles Finest Italian Diced Tomatoes 400g" | `pantry:house_premium:can:diced.italian.tomato` |
| Woolworths · brand `Woolworths` · "Woolworths Chickpeas Dried 500g" | `pantry:house:dry:chickpea` |

Rows 1 and 2 are the match your ruling asks for. Rows 3–5 each stay apart for a
different reason: a different maker, a different tier, a different form.

### 3.2 Own label, and why the tier is in the key

Own label is keyed by **tier, not by retailer** — the inverse of snacks'
`house-coles`:

| Tier token | Coles | Woolworths |
|---|---|---|
| `house` | Coles | Woolworths, Homebrand |
| `house_value` | **Coles Simply** | Essentials |
| `house_premium` | Coles Finest | Woolworths Gold |
| `house_organic` | Coles Organic | Macro |
| `house_freefrom` | Coles I'm Free From | Woolworths Free From |

Without the tier, "Coles Finest Italian Tomatoes" and "Essentials Diced Tomatoes"
would compare, and the site would publish a 3× price gap as if it were one
product.

Discovery corrected one row of this table and confirmed another. **Coles Simply
is Coles' value line** — Coles Simply Chopped Tomatoes 400 g $0.95 against
Woolworths Essentials Diced Tomatoes 400 g $0.95 — so `house_value` pairs on both
sides after all, and the measured Essentials/Simply pairs (tuna in brine 425 g,
$3.30 both) are real. `Macro ↔ Coles Organic` remains the shakiest row, since
Macro is a health range as much as an organic one, and with 16 Macro rows against
5 Coles Organic on the canned shelf it will rarely pair anyway. It gets flagged
in review before publication.

`isOrganic` keeps working as it does everywhere else: it is appended to the key,
so an organic line never pairs with a non-organic one whatever its brand.

### 3.3 What must never leave the key

The direction of failure is snacks': a word the lexicon does not know is **kept**,
so it can only cost a match, never make a wrong one. Beyond that, these are the
words a careless "ignorable" list would eat, and each of them is a different
product:

in springwater · in oil · in brine · no added salt · reduced salt · salt reduced ·
unsalted · no added sugar · in juice · in syrup · wholemeal · wholegrain · white ·
brown · basmati · jasmine · arborio · gluten free · extra virgin · light ·
crushed · diced · whole peeled · sliced · chopped · italian · australian grown

Origin stays in the key: Italian tomatoes and Australian tomatoes are sold as
different products at different prices, and this is the aisle where that claim is
part of what you are buying.

---

## 4. The vocabulary

`server/data/pantry/lexicon.js`, the same shape and the same contract as the
snacks lexicon — every entry a ruling, overturned there and never in `names.js`:

- `HOUSE_BRANDS` → the tier table of §3.2, keyed to a tier instead of a retailer.
- `BRAND_ALIASES`, `PARENT_BRANDS`, `SUB_BRANDS` — pantry's parent companies are
  Simplot (Edgell, John West, Leggo's), Goodman Fielder, Unilever, Nestlé and
  Mars (Dolmio), McCormick. Expect Coles to file lines under the parent where
  Woolworths uses the sub-brand, as it does with Nestlé and KitKat.
- `FORM_WORDS` / `FORM_FROM_SUBCATEGORY` → the packed forms of §3.1.
- `PHRASES` — multi-word spellings to one token: `no added salt`,
  `in springwater`, `extra virgin`, `whole peeled`, `four bean mix`,
  `baked beans`, `tomato paste`, `coconut milk`.
- `COMMODITY_SYNONYMS` — **new, and the heart of the own-label work.** Where the
  two own labels name one commodity differently: `chick pea` = `chickpea` =
  `garbanzo`; `mixed beans` = `four bean mix`; `garden peas` = `peas`;
  `tomato puree` = `passata`; `caster` = `castor` sugar. `creamed corn` stays
  distinct from `corn kernels`. Built from the near-miss list of §2.5, not
  invented at the desk.
- `IGNORABLE` — pack and marketing words only: can, tin, tinned, canned, packet,
  bag, box, jar, bottle, pouch, value, pack, size, new, "ready to use". `tinned`
  and `canned` are safe to drop *because the form carries that fact*.
- `DEFAULT_WORDS` — `original`, `plain`, and in this aisle `in tomato juice` for
  canned tomatoes: both retailers' plain line is in juice and only one says so.

---

## 5. Pack and basis

Copied from snacks, which is the right precedent: **compared per pack, and only
for an identical pack.** Two stated weights must be equal; a weight implied from
the cup price may be within 1%. A 400 g can against a 420 g can is shown beside
it, not compared — and this aisle is full of that pair, because the standard can
size differs by product (400 g tomatoes, 420 g baked beans).

Pantry-specific additions:

1. **`net_size_value` is not the pack, and must never be used as it.** It is
   present on 100% of rows at both retailers, which is what makes this dangerous:
   on a Woolworths multipack it is **one unit** (46 of 46 `125g x 4 pack` rows
   carry `0.125 kg`), while Coles states the total. Compared on it, Woolworths'
   4-pack of corn kernels ($2.80, 500 g) matched Coles' single 125 g can ($0.85)
   and read as a 229% price difference — the prototype published exactly that.
   The pack comes from `package_size_raw`, parsed as `snacks/weights.js` parses
   it, and `net_size_value` is at most a cross-check.
2. **Multipacks are common, and cheaper per unit** (4 × 400 g baked beans). A
   count stated on both sides must agree; a single can never pairs with a 4-pack.
   30 rows across the two canned shelves state a count and **no weight at all**
   (`4 Pack`, `net_size_uom=ea`): those compare only with another pack of the
   same count.
3. **Drained weight.** Not one listing on either canned shelf states a drained
   weight in its name, so this is not the problem the plan expected. Re-check it
   when the fish-heavy shelves are crawled. Default stands: net weight only, and
   a listing with no weight and no count is not compared.
3. **Liquid measures.** Oils and sauces are in mL. `snackWeight`'s per-litre path
   already handles this and the comparison stays per pack.

**Should different pack sizes compare per kg?** Recommendation: no — keep
identical-pack-only, consistent with snacks, and show the other packs beside it
with their own `$/kg` so the shopper can see the bulk discount themselves.
Comparing 500 g pasta with 1 kg pasta per kg reads as a difference between shops
when it is a difference between pack sizes. Open question §9.3.

---

## 6. The overlap with snacks, which has to be settled before the crawl

`server/data/observations.js:403` already handles one SKU appearing on two crawled
shelves: the first category seen wins, with a warning, and the other shelf's
observations are dropped. "First seen" is file order, so if nuts appear in both
the snacks and the pantry crawl, which aisle they land in is effectively
arbitrary — and the losing shelf's runs are not that product's live run, so it can
read as off-shelf.

Settle it with an explicit precedence rule in `categories.js` rather than relying
on load order: **snacks wins any SKU it also crawls**, pantry excludes those
shelves by subcategory (§1), and `/api/status` reports the count of SKUs seen in
both. If that count is more than a handful, the pantry crawl target is wrong.

---

## 7. The work, in order

Each phase ends in something measurable. Phases 0–2 are decisions and
measurement; 3 onwards is the snacks path, file for file.

| # | Phase | Files | Done when |
|---|---|---|---|
| 0 | **Sign off §1 and §9** | this doc | The scope list and the tier table are yours, not mine |
| 1 | ~~**Discovery crawl**~~ **done 29 Nov** | `data/PANTRY_DISCOVERY.md` | ✅ All five numbers measured; six per-shelf crawl groups decided; the canned shelf crawled in full and its 26 own-label pairs read |
| 2 | ~~**Scope filter + category**~~ **done** | `server/data/categories.js` (`pantry`, `public: false`), scope in `pantry/lexicon.js` | ✅ 387 of 7,085 rows are `out_of_scope` — drinks, snacks, supplements, chilled. The filter lives in the lexicon beside the other rulings rather than in its own `scope.js`, because it is the same kind of thing |
| 3 | ~~**Parser + key**~~ **done** | `server/data/pantry/{names,lexicon,key,weights}.js` | ✅ 2 of 7,085 rows `unparsed`; `DOMAIN_RULES.pantry` wired, with own-label-aware `noKey` prose |
| 4 | ~~**Loader wiring**~~ **done** | `server/data/observations.js` (a `domain === 'pantry'` branch) | ✅ `npm run test:server` green |
| 5 | ~~**Review lists**~~ **done** | `server/scripts/pantry-report.mjs` | ✅ `data/review/pantry/` written by the real loader and matcher, with own-label buckets of its own |
| 6 | ~~**Read the lists**~~ **done, once** | `docs/PANTRY_DATA_TODO.md` | ✅ All 79 compared own-label pairs read (every one correct), plus the 18 largest price gaps; 20 rulings recorded, 1 reverted. The 384-row `OWN_LABEL_NEAR_MISS` bucket is still unread |
| 7 | ~~**Fixture + tests**~~ **done** | `server/data/pantry/fixtures/adversarial.json`, `server/data/pantry/pantry.test.mjs` | ✅ 54 tests, 28 fixture rows, one per trap in §8 |
| 8 | **Lambda** | `infra/terraform/lambda_pantry.tf`, `variables.tf`, **and `index.py`** | Blocked on the multi-node run: one invocation per retailer must crawl several nodes under ONE run_id, or the server drops all but one shelf (PANTRY_DATA_TODO, "The multi-node run"). `data/scripts/merge_pantry_runs.py` stands in locally |
| 9 | **Client** | `client/src/lib/categories.js` (`canned: "pantry"`), `client/src/lib/facts/pantry.js` | The `canned` tile stops saying `NO CRAWL YET`; facts carry their source tag and `when(s)` guard (P2.8) |
| 10 | **Publish** | `categories.js` `public: true` | After phase 6 is signed off. `ENABLED_CATEGORIES=pantry` to look at it on one server first; `HIDDEN_CATEGORIES=pantry` stays the kill switch |

---

## 8. The traps, named

Each one gets a fixture case in phase 7. The ones marked **(hit)** were hit by
the prototype on real rows during discovery, not imagined.

1. **(hit) The multipack unit weight.** §5.1. Woolworths' 125 g × 4 corn kernels
   against Coles' single 125 g can: a 229% false gap from trusting
   `net_size_value`. The first and worst of these.
2. **(hit) The brand word that survives singularisation.** "Woolworths" →
   "woolworth" defeats a token filter built from the brand column, and *every*
   Woolworths own-label row then fails to key. The prototype scored zero
   own-label pairs until it was fixed. Strip the brand phrase from the name
   first, as `snacks/names.js` does.
1. **Finest ↔ Essentials.** The tier is what stops it. Without §3.2, this aisle's
   first screenshot is a 3× "price difference" between two different products.
2. **Can ↔ dried.** "Coles Chickpeas 400g" and "Coles Chickpeas Dried 500g" differ
   by one word an ignorable list would happily eat. The form carries it.
3. **(hit) 400 g ↔ 410 g ↔ 420 g ↔ 425 g.** All four are standard can sizes on
   this shelf, and 140 same-key pairs in the sample differ only in pack. Stated
   weights must be *equal*.
4. **(hit) In springwater ↔ in oil ↔ in olive oil blend.** Same own label, same
   fish, same 425 g, three products — and the prototype's near-miss list has
   "Tuna In Oil" sitting one word from "Tuna Chunks In Olive Oil Blend".
5. **No added salt.** One side says it, the other does not. Keeping unknown words
   is what saves this, so no "salt" word may ever be ignorable.
6. **Single ↔ multipack.** 4 × 400 g baked beans against one 400 g can.
7. **Nuts crawled twice.** §6. It shows up as a product reading as off-shelf
   rather than as a wrong price, which makes it the hardest of these to notice.
8. **Concentrate.** Tomato paste vs purée vs passata; stock cubes vs liquid stock.
   Different products, near-identical token sets.

---

## 9. Open questions — yours to answer

1. **Tea and coffee.** Out, per §1 — they are drinks. But they are dried,
   long-lived, high-CPI, and the *Everyday staples* tile already promises coffee
   with no crawl behind it. Confirm out, or carve them in as a sub-shelf.
2. **The tier table (§3.2).** Partly answered by discovery: Coles Simply *is* a
   value line, so `house_value` pairs on both sides and no carve-out is needed.
   Still yours: is `Macro ↔ Coles Organic` a match? My default is no.
3. **Origin words, now with a price on them.** §3.3 keeps `italian` and
   `australian` in the key, and discovery proved the ruling earns its keep —
   both retailers price an Australian own-label diced tomato differently from an
   Italian one ($1.30 vs $1.10). It also measured the cost: about four own-label
   pairs on the canned shelf are blocked only because one side says "Australian"
   and the other says nothing (pear slices, apricot halves). Keep the ruling and
   accept the cost, or let a one-sided origin word be ignorable *except* on
   tomatoes? My default is keep.
3. **Per kg across pack sizes (§5).** Identical pack only, as snacks? Or compare
   per kg whenever both sides state a net weight, and accept that pack-size
   economics will then show up as a difference between shops?
4. **The ABS line.** The `canned` tile is mapped to `131179` "Food products
   n.e.c." as `nearest` (`server/scripts/fetch-abs.mjs`). Once the aisle holds
   pasta, rice and flour that mapping is weaker — those are ABS "Bread and cereal
   products". Either keep `nearest` and say so on the page, or make it a
   `components` mapping as `staples` is.
5. **Wet shelf-stable goods.** §1 reads "dried long lived" as "shelf-stable", so
   oils, sauces and spreads are in. If you meant dried in the narrow sense the
   aisle shrinks to cans, grains and baking — say so now, because it changes the
   crawl target.
6. **Order against the grocery list.** The list feature's coverage is 22% on
   produce and 30% on meat. Own-label cross-matching should make pantry the
   best-covered aisle on the site, and five of the seven `canned` basket items in
   `server/data/basket.js` are own-label commodities. Worth running phases 1–5
   before the designed receipt?

---

## 10. Why this aisle is worth doing next

- The home grid has six tiles and three of them are measured. This is the cheapest
  of the remaining three, because the matcher is a copy of one that already works.
- It is where shrinkflation (P2.5) and the specials checker (P2.4) actually have
  something to find: fixed packs, long shelf life, frequent promotions, and net
  sizes that move.
- A throwaway prototype of the key, with no curated vocabulary at all, already
  compares **23% of the canned shelf** (201 pairs, 26 of them own label). That is
  level with produce's measured 22% and below meat's 30% — so the honest claim is
  *not* "the best-covered aisle on the site", which this plan first said. It is
  that the aisle starts where the others finished, and the near-miss list
  (`PANTRY_DISCOVERY.md` §5.5) says exactly which words buy the next slice.
- Own-label cross-matching is the only reason a sixth of the shelf compares at
  all — and the same reason it is the riskiest aisle to publish unreviewed. All
  26 own-label pairs in the sample were read: every one is the same product.
- Seven of the grocery list's basket items live here (`diced-tomato`, `corn`,
  `chickpeas`, `baked-beans`, `tuna`, `rice`, `pasta`), and today not one of them
  has a crawl behind it.
