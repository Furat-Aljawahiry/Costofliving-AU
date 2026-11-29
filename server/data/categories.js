// The crawled categories, and which of them the site may show.
//
// Every crawl run covers ONE browse category per retailer (index.py), so a run,
// its CSVs and its manifest all belong to exactly one of these. Before meat was
// crawled there was only Fruit & Veg and every piece of per-retailer state in
// observations.js — collapsed runs, the "on the shelf today" run, the cheapest
// sets — was implicitly per-category. With a second category that stops being
// true: a meat run started 30 min after a fruit run would be folded into it, and
// would become Woolworths' "live run", marking every fruit SKU as not on the
// shelf. So that state is keyed by `retailer:category`, and this table is where
// a row's category is decided.
//
// `public` is the publish gate. The server syncs everything under
// reports/supermarkets from S3 with no category filter, so a crawled shelf is
// loaded the moment its Lambda writes; this flag decides whether the site
// shows it. Meat was published on 18 Oct after the match lists were reviewed
// (data/review/meat, docs/MEAT_DATA_TODO.md). ENABLED_CATEGORIES switches a
// hidden category on for one server; HIDDEN_CATEGORIES switches a public one
// off without a deploy — the kill switch if a shelf's data goes bad.
//
// `nodes` are the category identifiers each retailer writes into
// `source_category_id` (CSV) and `requested_nodes[].node_id` (manifest).
// `prefixes` are the S3 path segments, a fallback for a file whose rows carry no
// id at all.

export const CATEGORIES = {
  fruitAndVeg: {
    slug: 'fruitAndVeg', domain: 'produce', public: true, label: 'Fruit & vegetables',
    nodes: { woolworths: ['1-E5BEE36E'], coles: ['fruit-vegetables'] },
    prefixes: ['fruitAndVeg'],
  },
  meatAndPoultry: {
    slug: 'meatAndPoultry', domain: 'meat', public: true, label: 'Meat, poultry & seafood',
    // Woolworths' node id is written with an underscore in its own API
    // (`1_D5A2236`); the hyphenated form is accepted too because the fruit id is
    // hyphenated and nothing guarantees the two will stay consistent.
    nodes: { woolworths: ['1_D5A2236', '1-D5A2236'], coles: ['meat-seafood'] },
    prefixes: ['meatAndPoultry'],
  },
  // Snacks & confectionery: chips, biscuits, crackers, chocolate, lollies,
  // gum, muesli bars, nuts and dried fruit. One browse node at each retailer
  // (found 22 Oct, data/SNACKS_DISCOVERY.md): Woolworths' top-level "Snacks &
  // Confectionery", Coles' top-level "Chips, Chocolates & Snacks" — Coles'
  // biscuits and crackers are inside it, not under Pantry. Hidden until the
  // match lists are reviewed (docs/SNACKS_DATA_TODO.md).
  snacks: {
    slug: 'snacks', domain: 'snacks', public: false, label: 'Snacks & confectionery',
    nodes: { woolworths: ['1_717445A', '1-717445A'], coles: ['chips-chocolates-snacks'] },
    prefixes: ['snacks'],
  },
  // Canned & pantry: cans, jars, dry goods, baking, herbs and spices, sauces,
  // oils and spreads. Shelf-stable food, no drinks and no snacks — your
  // ruling, 15 Nov (docs/PANTRY_PLAN.md §0).
  //
  // This is the first aisle crawled from MANY nodes per retailer rather than
  // one. Woolworths' Pantry node alone reports 9,885 listings over 275 pages
  // and Coles' 6,167 over 129 (data/PANTRY_DISCOVERY.md), against the 114
  // pages of the snack crawl that already sat near the 900 s Lambda ceiling —
  // so each sub-shelf is its own crawl, and all of them land in this one
  // category. The excluded shelves (Tea & Coffee, Long Life Milk, Muesli Bars,
  // Health Foods, International Foods) are simply not listed here; a row from
  // one of them, if it is ever crawled, is `unknown:<id>` and stays hidden.
  // Rows that reach us from an in-scope shelf but are out of scope by their
  // subcategory are filtered again at the parser (pantry/lexicon.js).
  // Published 29 Nov, after the review in docs/PANTRY_DATA_TODO.md: all 79
  // compared own-label pairs and the 18 largest price gaps were read by hand.
  // The open rulings there are about matches we MISS, not wrong ones.
  pantry: {
    slug: 'pantry', domain: 'pantry', public: true, label: 'Canned & pantry',
    nodes: {
      woolworths: [
        '1_23C59D3', '1-23C59D3',   // Canned Food & Instant Meals
        '1_B5F8608', '1-B5F8608',   // Pasta, Rice & Grains
        '1_8458E3A', '1-8458E3A',   // Baking
        '1_F779C5C', '1-F779C5C',   // Herbs & Spices
        '1_F43CC25', '1-F43CC25',   // Condiments
        '1_83608CE', '1-83608CE',   // Cooking Sauces & Recipe Bases
        '1_E216643', '1-E216643',   // Oil & Vinegar
        '1_C7A623D', '1-C7A623D',   // Breakfast & Spreads
        '1_69A326C', '1-69A326C',   // Desserts
        '1_39FD49C', '1-39FD49C',   // the Pantry parent, if it is ever crawled whole
      ],
      coles: [
        'canned-food-soups-noodles', 'pasta-rice-legumes-grains', 'baking', 'herbs-spices',
        'pickled-vegetables-condiments', 'sauces', 'oil', 'vinegar', 'stocks-gravy',
        'breakfast', 'jams-honey-spreads', 'desserts', 'sugar', 'sweeteners', 'pantry',
      ],
    },
    prefixes: ['pantry'],
  },
}

// Files written before any of this existed are all Fruit & Veg.
export const LEGACY_CATEGORY = 'fruitAndVeg'

const BY_NODE = new Map()
for (const c of Object.values(CATEGORIES)) {
  for (const [retailer, ids] of Object.entries(c.nodes)) {
    for (const id of ids) BY_NODE.set(`${retailer}:${id.toLowerCase()}`, c.slug)
  }
}

/**
 * The category slug for a row, a manifest or a file.
 *
 * Order: the node id the crawler recorded, then the S3 path segment, then the
 * legacy default. An unknown node id does NOT fall through to the legacy
 * default — a third category crawled tomorrow must not silently become fruit —
 * it comes back as `unknown:<id>` and stays hidden (isPublicCategory is false).
 */
export function categoryOf({ retailer, nodeId, file } = {}) {
  const id = String(nodeId || '').trim().toLowerCase()
  if (id) return BY_NODE.get(`${retailer}:${id}`) || `unknown:${id}`
  const parts = String(file || '').split(/[\\/]/)
  for (const c of Object.values(CATEGORIES)) {
    if (c.prefixes.some((pre) => parts.includes(pre))) return c.slug
  }
  return LEGACY_CATEGORY
}

export const domainOf = (slug) => CATEGORIES[slug]?.domain || null

// ENABLED_CATEGORIES=meatAndPoultry,... switches a hidden category on for one
// server — the way to look at it locally before flipping `public`.
const envSet = (name) => new Set(String(process.env[name] || '').split(',').map((s) => s.trim()).filter(Boolean))

export function isPublicCategory(slug) {
  const c = CATEGORIES[slug]
  if (!c) return false
  if (envSet('HIDDEN_CATEGORIES').has(slug)) return false
  return c.public || envSet('ENABLED_CATEGORIES').has(slug)
}

export const runKey = (retailer, category) => `${retailer}:${category}`
