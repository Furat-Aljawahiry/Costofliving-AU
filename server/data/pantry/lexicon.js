// Vocabulary for canned & pantry goods: canned vegetables, tomatoes, legumes,
// fruit, fish and meat; soup; dried pasta, rice, noodles and grains; flour,
// sugar and baking; herbs, spices and stock; sauces, oils, vinegar, pickles,
// spreads and breakfast cereal.
//
// THE RULING THIS SERVES (yours, 15 Nov; docs/PANTRY_PLAN.md §0)
// -------------------------------------------------------------
// Two listings are the same product when they are the same product from the
// same company — AND, uniquely on this shelf, when both are the two retailers'
// OWN labels of the same tier. A 400 g can of diced tomatoes in juice is the
// same specified thing whoever packs it; a corn chip is not, which is why
// snacks/lexicon.js keys own label per retailer and this file keys it per tier.
//
// Every entry here is a ruling. Overturn one HERE, never in names.js, and
// re-run `DATA_DIR=data/scratch/pantry node server/scripts/pantry-report.mjs`
// (docs/PANTRY_DATA_TODO.md).
//
// The direction of failure is deliberate and is the same as snacks': a word
// this file does not know is KEPT in the key, so an unknown word can only cost
// a match, never make a wrong one. Only IGNORABLE removes words, and it holds
// packaging words alone — never a content, variant or origin word.

// ---------------------------------------------------------------- own label
// Keyed by TIER, not by retailer, so Coles' own label finds Woolworths' own
// label. The tier stays in the key because a premium own label against a value
// one is not the same product: without it, "Coles Finest Italian Tomatoes" and
// "Essentials Diced Tomatoes" would compare and publish a 3x gap.
//
// Measured on the canned shelf, 29 Nov (data/PANTRY_DISCOVERY.md §5.1): own
// label is 18.5% of Coles' rows and 19.4% of Woolworths'. `Coles Simply` is
// Coles' value line — Simply Chopped Tomatoes 400 g $0.95 against Woolworths
// Essentials Diced Tomatoes 400 g $0.95 — which is why `house_value` pairs on
// both sides. No `Coles Finest` or `Woolworths Gold` row appears on that shelf,
// so `house_premium` is written from the ranges' existence, not from evidence.
export const HOUSE_TIERS = {
  house: ['coles', 'woolworths', 'homebrand'],
  house_value: ['coles simply', 'essentials', 'woolworths essentials'],
  house_premium: ['coles finest', 'woolworths gold'],
  house_organic: ['coles organic', 'macro', 'macro organic'],
  house_freefrom: ['coles i m free from', 'coles im free from', 'woolworths free from', 'free from'],
}

// ---------------------------------------------------------------- scope
// "Anything dried and long-lived; no drinks, no snacks" — your ruling. Both
// retailers keep shelves inside their Pantry node that this excludes, so the
// filter cannot be done by choosing a crawl target alone (PANTRY_PLAN §1, §6).
//
// Matched against the retailer's subcategory text, then the product name. A row
// that matches is `out_of_scope`: carried, never keyed, never published.
export const OUT_OF_SCOPE_SUBCATEGORY = [
  // Drinks. Tea and coffee are dried and long-lived, but they are drinks, and
  // the Everyday staples tile already promises coffee.
  /\btea\b|\bcoffee\b|\bdrinking chocolate\b|\bcordial\b|\bjuice drink\b|\bsoft drink\b|\blong life milk\b|\buht\b|\bwater\b|\bdrink/,
  // Snacks: the snacks aisle holds these, and a SKU crawled on two shelves
  // lands in whichever loaded first (observations.js).
  /\bmuesli bar|\bsnack bar|\bchips?\b|\bcrisps?\b|\bbiscuit|\bcracker|\bchocolate\b|\blolli|\bconfection|\bnuts?\b|\bdried fruit\b/,
  // Not food, or not food we compare.
  /\bprotein\b|\bsupplement|\bvitamin|\bsports nutrition\b|\bweight (loss|management)\b|\bbaby\b|\bformula\b|\bpet\b|\bcleaning\b/,
  // Not long-lived. Both retailers leak a few chilled and frozen lines onto a
  // pantry shelf (Woolworths "CHILLED MEAL COMPONENTS", "VALUE ADD VEG",
  // "MILK - FLAVOURED"; Coles files water ice under Ice Cream).
  /\bchilled\b|\bfrozen\b|\bice cream\b|\bwater ice\b|\bvalue add veg\b|\bmilk ?- ?flavoured\b|\bflavoured milk\b|\bpoultry\b|\bdeli\b/,
]
export const OUT_OF_SCOPE_NAME = [
  /\bprotein powder\b|\bmeal replacement\b|\bwhey\b/,
  /\bdog |\bcat |\bpet food\b/,
]

// ---------------------------------------------------------------- brands
// Spellings to one canonical form. Keys and values are normalised (lowercase,
// apostrophes dropped, "&"/"and" removed, no spaces).
export const BRAND_ALIASES = {
  johnwest: 'johnwest',
  sanremo: 'sanremo',
  san: 'sanremo',
  masterfoods: 'masterfoods',
  mckenzies: 'mckenzies',
  mckenzie: 'mckenzies',
  tridentfoods: 'trident',
  ayam: 'ayambrand',
  ayambrand: 'ayambrand',
  lagina: 'lagina',
  ardmona: 'ardmona',
  spc: 'spc',
  spcardmona: 'spc',
}

// A parent company in the brand column with the real brand leading the name.
// Coles files lines under the parent where Woolworths uses the sub-brand — the
// same pattern as Nestle/KitKat on the snack shelf.
export const PARENT_BRANDS = ['simplot', 'simplotaustralia', 'nestle', 'unilever', 'mars', 'marsfood', 'goodmanfielder', 'mccormick', 'kraftheinz', 'heinz', 'campbells', 'conagra']
export const SUB_BRANDS = {
  edgell: 'edgell', 'john west': 'johnwest', johnwest: 'johnwest', leggos: 'leggos', 'leggo s': 'leggos',
  birdseye: 'birdseye', 'chiko': 'chiko', ardmona: 'ardmona', spc: 'spc', goulburn: 'goulburn',
  dolmio: 'dolmio', 'uncle bens': 'bensoriginal', 'bens original': 'bensoriginal', masterfoods: 'masterfoods',
  continental: 'continental', 'keens': 'keens', 'raguletto': 'raguletto', 'praise': 'praise',
  'white wings': 'whitewings', 'defiance': 'defiance', 'helgas': 'helgas',
}

// A brand column that names a range rather than just the maker: the extra
// words belong to the product name.
export const BRAND_WITH_LINE = {
  macroorganic: { brand: 'macro', line: ['organic'] },
  colessimply: { brand: 'coles simply', line: [] },
}

// ---------------------------------------------------------------- phrases
// Multi-word spellings to one token, applied after normalising ("&" has already
// become "and"). Longer first. Each one is a statement that these words are one
// fact about the product, so word order cannot break the match.
export const PHRASES = [
  [/\bno added salt\b/g, 'no_added_salt'],
  [/\bsalt reduced\b/g, 'reduced_salt'],
  [/\breduced salt\b/g, 'reduced_salt'],
  [/\bno added sugar\b/g, 'no_added_sugar'],
  [/\bless sugar\b/g, 'less_sugar'],
  [/\bin spring ?water\b/g, 'springwater'],
  [/\bspring water\b/g, 'springwater'],
  [/\bin brine\b/g, 'brine'],
  [/\bin olive oil blend\b/g, 'olive_oil_blend'],
  [/\bolive oil blend\b/g, 'olive_oil_blend'],
  // A cooking SPRAY is not a bottle of oil, and the two retailers name it
  // differently ("Canola Oil Cooking Spray" / "Canola Cooking Spray"). These
  // run before the oil phrases below, so the spray keeps the bare seed word.
  [/\b(canola|olive|vegetable|sunflower|rice bran) oil (cooking )?spray\b/g, '$1 spray'],
  [/\bextra virgin olive oil\b/g, 'extra_virgin_olive_oil'],
  [/\bextra virgin\b/g, 'extra_virgin'],
  [/\bolive oil\b/g, 'olive_oil'],
  [/\bvegetable oil\b/g, 'vegetable_oil'],
  [/\bcanola oil\b/g, 'canola_oil'],
  [/\bsunflower oil\b/g, 'sunflower_oil'],
  [/\bin juice\b/g, 'juice'],
  [/\bin syrup\b/g, 'syrup'],
  [/\bnatural juice\b/g, 'juice'],
  [/\bfour bean mix\b/g, 'four_bean_mix'],
  [/\bmixed beans\b/g, 'four_bean_mix'],
  [/\bbaked beans\b/g, 'baked_bean'],
  [/\bwhole peeled\b/g, 'whole_peeled'],
  [/\btomato paste\b/g, 'tomato_paste'],
  [/\btomato puree\b/g, 'passata'],
  [/\bchick ?peas?\b/g, 'chickpea'],
  [/\bred kidney beans?\b/g, 'kidney_bean'],
  [/\bkidney beans?\b/g, 'kidney_bean'],
  [/\bbutter beans?\b/g, 'butter_bean'],
  [/\bcannellini beans?\b/g, 'cannellini_bean'],
  [/\bborlotti beans?\b/g, 'borlotti_bean'],
  [/\bbroad beans?\b/g, 'broad_bean'],
  [/\bgreen beans?\b/g, 'green_bean'],
  [/\bbaked bean\b/g, 'baked_bean'],
  [/\bcreamed corn\b/g, 'creamed_corn'],
  [/\bcorn kernels?\b/g, 'corn_kernel'],
  [/\bsuper sweet\b/g, 'super_sweet'],
  [/\bcoconut milk\b/g, 'coconut_milk'],
  [/\bcoconut cream\b/g, 'coconut_cream'],
  [/\bcondensed milk\b/g, 'condensed_milk'],
  [/\bevaporated milk\b/g, 'evaporated_milk'],
  [/\bbasmati rice\b/g, 'basmati'],
  [/\bjasmine rice\b/g, 'jasmine'],
  [/\barborio rice\b/g, 'arborio'],
  [/\blong grain\b/g, 'long_grain'],
  [/\bshort grain\b/g, 'short_grain'],
  [/\bbrown rice\b/g, 'brown_rice'],
  [/\bwhite rice\b/g, 'white_rice'],
  [/\bplain flour\b/g, 'plain_flour'],
  [/\bself raising\b/g, 'self_raising'],
  [/\bcorn flour\b/g, 'cornflour'],
  [/\bcaster sugar\b/g, 'caster_sugar'],
  [/\bcastor sugar\b/g, 'caster_sugar'],
  [/\bicing sugar\b/g, 'icing_sugar'],
  [/\braw sugar\b/g, 'raw_sugar'],
  [/\bbrown sugar\b/g, 'brown_sugar'],
  [/\bwhite sugar\b/g, 'white_sugar'],
  [/\bgluten free\b/g, 'gluten_free'],
  [/\bwhole ?grain\b/g, 'wholegrain'],
  [/\bwhole ?meal\b/g, 'wholemeal'],
  // "2 Minute Noodles", "Instant Noodles" and plain "Noodles" are one product
  // word: the two retailers pick different ones for the same packet, and
  // "instant" is already dropped as redundant in the dry form. Keeping them
  // apart cost the Indomie Mi Goreng pair.
  [/\b2 ?minute noodles?\b/g, 'noodle'],
  [/\binstant noodles?\b/g, 'noodle'],
  [/\bmi goreng\b/g, 'mi_goreng'],
  [/\bsweet chill?i\b/g, 'sweet_chilli'],
  [/\btomato sauce\b/g, 'tomato_sauce'],
  [/\bpasta sauce\b/g, 'pasta_sauce'],
  // Barilla, Carman's, Green's, Kellogg's and Maggi, 29 Nov.
  [/\bchoc\b/g, 'chocolate'],             // Green's "Deluxe Choc Mud Cake" = "Chocolate Mud Cake"
  [/\bwith whole grain pieces\b/g, ''],   // Kellogg's Just Right descriptor
  [/\b2 ?minutes?\b/g, ''],               // Maggi's "2 Minute" claim
  [/\bdry recipe bases?\b/g, 'recipe base'],
  [/\byour meal your way\b/g, ''],
  // John West, Sirena, Kan Tong, Leggo's and Nando's, 29 Nov.
  [/\bready to eat meal\b/g, ''],         // Coles' prefix on Sirena's meals
  [/\blimited edition\b/g, ''],
  [/\bstir fry\b/g, ''],                  // "Honey Soy Stir Fry Meal Base" = "Honey Soy Meal Base"
  [/\bbutter chicken\b/g, 'butter_chicken'],
  [/\bsald\b/g, 'salad'],                 // Coles' typo, "Italian Style Sald With Tuna"
  // Aeroplane, Edgell, McKenzie's and San Remo, 29 Nov.
  [/\bflavou?rs?\b/g, ''],                // only "flavoured" was stripped before
  [/\bcanned vegetables?\b/g, ''],        // Woolworths appends Edgell's shelf to the name
  [/\bdried veg\b/g, ''],                 // McKenzie's shelf, likewise
  [/\bbaking aids?\b/g, ''],
  [/\bsalad topper\b/g, ''],              // Edgell's Snack Time range
  [/\bfibre rich\b/g, ''],                // keeps `rich` alive for Ardmona's "Rich & Thick"
  [/\b4 bean mix\b/g, 'four_bean_mix'],
  [/\bseasalt\b/g, 'sea salt'],
  [/\bchargrilled\b/g, 'charred'],
  [/\bbi carbonate\b/g, 'bicarb'],
  [/\bbicarbonate\b/g, 'bicarb'],
  [/\bbi carb\b/g, 'bicarb'],
  [/\bpeppercorns?\b/g, 'pepper'],        // a grinder of peppercorns is still pepper
  [/\blasagna\b/g, 'lasagne'],
  [/\bangel hair\b/g, 'angel_hair'],
  // San Remo numbers its shapes ("Penne Pasta No 18", "Thin Spaghetti No. 4")
  // and each retailer prints the number or leaves it out. The shape word is
  // always there too, so the number carries no information the key needs.
  [/\bno\.? ?\d+\b/g, ''],
  // Spellings and range names read off the Heinz, Continental, Uncle Tobys
  // and Maggi candidate lists, 29 Nov.
  [/\bbeanz\b/g, 'bean'],                 // Heinz spells its baked beans "Beanz"
  [/\bbign\b/g, 'big n'],                 // "Big'n Chunky" normalises to one word
  [/\bcup a soup\b/g, 'soup'],            // Continental's range, written by one side only
  [/\blots of\b/g, ''],                   // "Chicken & Corn With Lots Of Noodles"
  [/\bmacc\b/g, 'macaroni'],              // "Macc & Cheese" = "Macaroni Cheese"
  [/\bbolognaise\b/g, 'bolognese'],
  [/\bsweetcorn\b/g, 'sweet corn'],
  [/\bmayo\b/g, 'mayonnaise'],
  [/\btomato ketchup\b/g, 'ketchup'],
  [/\bbarbeque\b/g, 'barbecue'],
  [/\bbar b q\b/g, 'barbecue'],
  [/\bveggies\b/g, 'vegetable'],
  [/\bveg\b/g, 'vegetable'],
  [/\bfour\b/g, '4'],
  [/\bthree\b/g, '3'],
  // Coles writes its own RANGE into the product name, and Woolworths does not:
  // "Herbs And Spices Oregano Leaves Jar 10g" is "MasterFoods Oregano Leaves
  // 10g", and "H&S Garlic Powder Jar" is "Garlic Powder". Stripping the range
  // phrase is surgical; dropping `herb` as a word would eat "Mixed Herbs",
  // where it is the product.
  [/\bherbs and spices\b/g, ''],
  [/\bh and s\b/g, ''],
  [/\bcafe style\b/g, ''],
  [/\bslow cook(ed|ing)?\b/g, ''],
  [/\bfive\b/g, '5'],
  // PEPPERS (plural) is the vegetable, which Woolworths calls capsicum;
  // PEPPER (singular) is the spice and must survive untouched.
  [/\bpeppers\b/g, 'capsicum'],
  [/\bcapsicums\b/g, 'capsicum'],
  // "Corn Spears Young" (Coles) is "Baby Corn Spears" (Woolworths).
  [/\byoung\b/g, 'baby'],
  [/\bflavou?red\b/g, ''],
  [/\ball natural\b/g, ''],
  [/\bready to eat\b/g, ''],
  [/\bready to use\b/g, ''],
  [/\bchili\b/g, 'chilli'],
]

// ---------------------------------------------------------------- form
// The PACKED FORM. A can of chickpeas is not a bag of dried chickpeas, and
// nothing else in the key separates them: the content words are identical. The
// name's own form word wins; a name with none takes its retailer's subcategory
// (FORM_FROM_SUBCATEGORY). Form words are then removed, so "Canned Diced
// Tomatoes" and "Diced Tomatoes" read the same.
export const FORM_WORDS = {
  can: ['canned', 'tinned', 'can', 'tin'],
  jar: ['jar', 'jarred'],
  bottle: ['bottle', 'bottled'],
  pouch: ['pouch', 'sachet', 'sachets'],
  // `dried` and `dry` are NOT here: they are kept as ordinary words so that
  // "Dried Chickpeas" cannot share a key with a can of chickpeas now that the
  // form has left the key (key.js). This is the one distinction the form was
  // introduced for, and the product's own name is a better witness than its
  // shelf.
  // "Pickled" is how a jar of pickles says what it is: "Giardiniera Pickled"
  // (Coles) is "Hoyt's Giardiniera", "Polskie Ogorki Cucumbers" is "Always
  // Fresh Pickled Polskie Ogorki Cucumbers". 13 near-miss rows, 29 Nov.
  jarPickled: ['pickled'],
}
// `jarPickled` is `jar` — a second spelling of the same form, kept separate
// above only so the word list reads as what it is.
export const FORM_ALIAS = { jarPickled: 'jar' }

// Retailer subcategory -> form, for a name that states none. Matched on the
// normalised subcategory text (Coles ships display shelves, "Fish & Seafood";
// Woolworths ships buying groups in caps, "CANNED FISH"), first hit wins.
// Built from the subcategory strings both shelves actually carry.
// THE RULE THESE ENTRIES MUST OBEY: the two retailers' shelves for the SAME
// goods must land on the SAME form, or the form stops the match instead of the
// product doing it. The two taxonomies do not agree on container words —
// Woolworths files simmer sauces under "RECIPE BASES" and Coles under
// "Sauces", its oils under "COOKING OILS" where Coles says "Pantry … CANOLA" —
// so each line below was checked against both shelves' real subcategory
// strings from the 29 Nov crawl, not written from the shelf names alone.
export const FORM_FROM_SUBCATEGORY = [
  [/\bcanned\b|\bbaked beans\b|\bspaghetti\b|\bsoups?\b|\bfish and seafood\b|\bcanned fish\b|\bcanned meat\b|\bbeans and legumes\b|\bcondensed and evaporated milk\b/, 'can'],
  [/\bpickled\b|\brelish|\bpickles?\b|\bolives?\b|\bantipasto\b|\bjams?\b|\bhoney\b|\bspreads?\b|\bpeanut butter\b|\bcondiments?\b/, 'jar'],
  // Recipe bases and cooking sauces are the same goods in the same jars and
  // bottles; both retailers' shelves have to agree on one form.
  [/\boils?\b|\bvinegar\b|\bsauces?\b|\bdressing|\brecipe bases?\b|\bcooking oils?\b/, 'bottle'],
  [/\bnoodles?\b|\bpasta\b|\brice\b|\bgrains?\b|\blegumes?\b|\bflour\b|\bsugar\b|\bsweetener|\bbread mix\b/, 'dry'],
  [/\bherbs?\b|\bspices?\b|\bstocks?\b|\bgravy\b|\bbaking\b|\bbreakfast\b|\bcereal\b|\bdessert/, 'dry'],
  [/\binstant meals?\b|\bside dishes?\b|\bprepared and ready meals\b|\bready meals?\b/, 'can'],
]

// ---------------------------------------------------------------- shelves
// The SHELF an item is browsed under on the aisle page — "Canned vegetables",
// "Pasta rice & grains", "Herbs & spices". This is NOT the match key and not
// the packed form: the key is one exact product (so every product would be its
// own shelf) and the form is only five words, none of which a shopper browses.
//
// It is the one place the two retailers' own shelf names are mapped to a single
// vocabulary — Coles ships display shelves ("Canned Vegetables"), Woolworths
// buying groups in caps ("CANNED VEGETABLES"), and a page grouped on the raw
// strings would list both. First match wins, so the specific lines come before
// the general ones.
export const SHELF_FROM_SUBCATEGORY = [
  [/\bcanned fish\b|\bfish and seafood\b|\bcanned seafood\b/, 'canned-fish'],
  [/\bcanned meat\b|\bham\b/, 'canned-meat'],
  [/\bcanned fruit\b/, 'canned-fruit'],
  [/\bcanned vegetables?\b/, 'canned-vegetables'],
  [/\bbeans and legumes\b|\blegumes?\b/, 'beans-and-legumes'],
  [/\bbaked beans\b|\bspaghetti\b/, 'baked-beans-and-spaghetti'],
  [/\bsoups?\b/, 'soup'],
  [/\bnoodles?\b/, 'noodles'],
  [/\brice\b/, 'rice'],
  [/\bpasta\b/, 'pasta'],
  [/\bgrains?\b|\bcous ?cous\b|\bquinoa\b/, 'grains'],
  [/\bflour\b|\bbaking\b|\bcake\b|\bbread mix\b/, 'baking'],
  [/\bsugar\b|\bsweetener/, 'sugar-and-sweeteners'],
  [/\bherbs?\b|\bspices?\b|\bsalt\b|\bpepper\b/, 'herbs-and-spices'],
  [/\bstocks?\b|\bgravy\b/, 'stocks-and-gravy'],
  [/\boils?\b|\bvinegar\b/, 'oils-and-vinegar'],
  [/\bpickled\b|\bpickles?\b|\bolives?\b|\bantipasto\b/, 'pickles-and-olives'],
  [/\bjams?\b|\bhoney\b|\bspreads?\b|\bpeanut butter\b/, 'jams-and-spreads'],
  [/\bbreakfast\b|\bcereals?\b|\bmuesli\b|\boats\b/, 'breakfast-cereal'],
  [/\bsauces?\b|\brecipe bases?\b|\bcondiments?\b|\bmayonnaise\b|\bdressing/, 'sauces-and-condiments'],
  [/\bdessert|\bcustard\b|\bjelly\b/, 'desserts'],
  [/\binstant meals?\b|\bside dishes?\b|\bready meals?\b|\bprepared/, 'instant-meals'],
  [/\bcondensed and evaporated milk\b|\bcoconut\b/, 'cooking-milks'],
]

// Last resort, when neither the name nor the subcategory names a container.
// Coles files its own-label oils under a bare "Pantry" subcategory where
// Woolworths says "COOKING OILS", so without this the same bottle of canola oil
// carries two different forms and never matches. Keyed on the CONTENT token,
// which is a weaker claim than a container word and so is tried last.
export const FORM_FROM_TOKEN = [
  [['olive_oil', 'extra_virgin_olive_oil', 'olive_oil_blend', 'canola_oil', 'vegetable_oil', 'sunflower_oil', 'oil', 'vinegar', 'passata'], 'bottle'],
]

// ---------------------------------------------------------------- words out
// Packaging and marketing words: they describe the pack, which the weight and
// the count already state, or the shelf. Each is a ruling.
//
// `can`, `tin`, `canned` and `tinned` are safe to drop ONLY because the form
// carries that fact — "Woolworths Canned Diced Beetroot" is Coles' "Diced
// Beetroot", and both are form `can`.
export const IGNORABLE = new Set([
  'pack', 'packs', 'packet', 'packets', 'bag', 'bags', 'box', 'boxes', 'tub', 'tubs', 'tube',
  'bottle', 'bottles', 'jar', 'jars', 'can', 'cans', 'tin', 'tins', 'canned', 'tinned',
  'pouch', 'pouches', 'value', 'size', 'sized', 'new', 'the', 'of', 'with', 'in', 'a', 'and', 'to',
  'style',
  // Each of these was measured on the 29 Nov crawl: one retailer writes it and
  // the other does not, on a listing that is otherwise word-for-word identical
  // in the same pack (data/review/pantry/unmatched.csv, the NEAR_MISS buckets).
  'family',                 // "Family Pasta & Sauce 145g" is "Pasta & Sauce 145g" — a pack word
  'liquid',                 // Campbell's "Real Stock Beef" is Coles' "Liquid Stock Beef" — the form
  'grown',                  // "Australian Grown Sliced Beetroot" = "Australian Sliced Beetroot"
  'serve', 'serves',        // "Cup A Soup … Serves 4" is a count, not a product
  'natural',                // "All Natural Food Colours" = "Food Colours"
  'real',                   // Coles' "Liquid Real Stock Beef" = "Beef Liquid Stock"
  'seasoning',              // "Seasoning Lemon & Pepper" = "Lemon Pepper" — a shelf word
  'cooking',                // "Canola Cooking Spray" = "Canola Spray"; "Cooking Sauce" = "Sauce"
  'cereal',                 // Woolworths appends "Breakfast Cereal" to every Kellogg's name
  'chocolatey', 'delight',  // marketing
  'kit', 'christmas',       // "Christmas Gingerbread Cookie Kit" = "Gingerbread Cookie Mix"
  'for',                    // "Gravy Granules For Chicken" = "Gravy Granules Chicken"
  'resealable', 'cannister', 'canister',   // packaging
  'single', 'snack',        // "La Pasta Chicken Curry Single Snack" = "... Pasta & Sauce"
  'fibre', 'plant',         // "Black Beans Plant Protein" = "Black Beans"
  'garden',                 // "Peas Garden" = "Green Peas"; `baby` peas stay apart
  // Moved here from the form-scoped table above, so they fire on both sides:
  'sauce',                  // "Hot Chilli Sauce" = "Hot Chilli"; the flavour is the product
  'mix',                    // "French Onion Soup Mix" = "French Onion Soup"
  'pasta',                  // "Spaghetti Pasta No 5" = "Spaghetti No 5"
  'instant',
  // Read off the MasterFoods candidate list, 29 Nov — 65 pairs, almost all of
  // them one of these words:
  'blend',                  // "Avocado Smash Spice Blend" = "Avocado Smash Blend"
  'spice',                  // "Coriander Seeds Ground" = "Coriander Seed Ground Jar"
  'simmer',                 // a simmer sauce and a cooking sauce are one jar here
  // Marketing and packaging words, each found on one side only of a pair in
  // the same pack at the same price (Heinz, Continental, 29 Nov):
  'squeezy', 'squeeze',     // "Smokey Barbecue Squeezy Bottle" = "Smokey Barbeque Sauce"
  'ready',                  // Woolworths appends "Canned Ready Meal" to Heinz soups
  'hearty', 'crouton',      // "Roast Chicken Hearty Soup" = "Roast Chicken Soup"
  'oriental', 'asian',      // Continental renamed "Oriental Fried Rice" to "Fried Rice"
  'tasty', 'superb', 'lover', '2s',
  // AUSTRALIAN IS IGNORABLE; ITALIAN IS NOT. Read the pair lists and the two
  // words behave differently: "Australian" is a sourcing claim each retailer
  // adds or omits at will on the same product (pear slices, apricot halves,
  // panko crumbs, sliced beetroot — 16 pairs blocked by it alone), while
  // "Italian" names a LINE both of them run beside an Australian one at a
  // different price (Coles' own Italian diced tomatoes $1.10 against its
  // Australian $1.30). Dropping `australian` cannot merge those two: the
  // Italian line still says Italian.
  'australian',
])

// The unflavoured, unqualified product. A listing that names no variant IS the
// original: Coles' "Diced Tomatoes Sofrito Style" is NOT this, but "Tuna Chunks
// Original" would be "Tuna Chunks".
// "Traditional" joined this list on measurement: Green's "Cake Mix Traditional
// Chocolate" is Coles' "Chocolate Cake Mix", Maille's "Mustard Dijon" is
// "Traditional Dijon Mustard" (14 near-miss rows).
export const DEFAULT_WORDS = new Set(['original', 'plain', 'classic', 'regular', 'traditional'])

// Words that say nothing in one form, once the form is known.
// NOTHING IS FORM-SCOPED ANY MORE.
//
// These rules used to read "`sauce` says nothing in a bottle, `mix` and
// `pasta` say nothing in a dry pack". But the form comes from the retailer's
// own shelf, and the two shelves disagree (key.js), so a form-scoped rule fires
// on ONE side of a pair and not the other — which is worse than either keeping
// the word or dropping it. MasterFoods showed it plainly: "Hot Chilli Sauce
// 250mL" at both retailers, word for word, did not match because one side's
// shelf said bottle and dropped `sauce` while the other's said jar and kept it.
//
// So the words moved into IGNORABLE, where they apply to both sides equally,
// and this table is empty. Anything added here must be a fact about the
// PRODUCT, never about the shelf it was crawled from.
export const REDUNDANT_IN_FORM = {}

// A word made redundant by a more specific one in the same name.
export const REDUNDANT_WITH = {
  extra_virgin_olive_oil: ['olive_oil', 'extra_virgin', 'olive'],
  olive_oil_blend: ['olive_oil', 'olive', 'oil', 'blend'],
  olive_oil: ['oil'],
  vegetable_oil: ['oil'],
  canola_oil: ['oil'],
  sunflower_oil: ['oil'],
  corn_kernel: ['corn', 'kernel'],
  creamed_corn: ['corn', 'creamed'],
  four_bean_mix: ['bean', 'mixed', 'mix', 'four'],
  kidney_bean: ['bean', 'kidney', 'red'],
  butter_bean: ['bean', 'butter'],
  cannellini_bean: ['bean', 'cannellini'],
  borlotti_bean: ['bean', 'borlotti'],
  broad_bean: ['bean', 'broad'],
  green_bean: ['bean', 'green'],
  whole_peeled: ['whole', 'peeled'],
  tomato_paste: ['tomato', 'paste'],
  noodle: ['instant', '2'],
  plain_flour: ['flour', 'plain'],
  self_raising: ['flour'],
  caster_sugar: ['sugar', 'caster'],
  icing_sugar: ['sugar', 'icing'],
  raw_sugar: ['sugar', 'raw'],
  brown_sugar: ['sugar', 'brown'],
  white_sugar: ['sugar', 'white'],
  brown_rice: ['rice', 'brown'],
  white_rice: ['rice', 'white'],
  coconut_milk: ['coconut', 'milk'],
  coconut_cream: ['coconut', 'cream'],
  condensed_milk: ['milk', 'condensed'],
  evaporated_milk: ['milk', 'evaporated'],
  springwater: ['water'],
  super_sweet: ['sweet', 'super'],
  tomato_sauce: ['sauce'],
  pasta_sauce: ['sauce'],
  // Baked beans are all in a sauce, so the word names nothing: Heinz "Baked
  // Beans Smoky BBQ Sauce 420g" is Coles' "Baked Beans Smoky BBQ 420g". The
  // flavour word (smoky, bbq, fuego, chilli) is what distinguishes them, and it
  // stays. 16 near-miss rows.
  baked_bean: ['bean', 'baked', 'sauce', 'tomato_sauce'],
  // "Passata", "tomato puree" and "tomato passata" are one thing.
  // A named fruit makes the shelf word "fruit" redundant: Golden Circle's
  // "Australian Canned Fruit Tinned Pineapple Pieces in Syrup" is Coles'
  // "Australian Pineapple Pieces In Syrup". "Fruit salad" keeps its own words
  // because no single fruit is named in it.
  pineapple: ['fruit'], peach: ['fruit'], pear: ['fruit'], apricot: ['fruit'],
  mango: ['fruit'], cherry: ['fruit'], lychee: ['fruit'], mandarin: ['fruit'],
  plum: ['fruit'], prune: ['fruit'], berry: ['fruit'],
  // All dried pasta is durum wheat, and only one side ever says so ("Durum
  // Wheat Pasta Spaghetti 500g" vs "Pasta Spaghetti 500g" — five own-label
  // pairs). Scoped to the pasta shapes, because "wheat" is the CONTENT of a
  // wheat biscuit or puffed wheat cereal and must survive there.
  spaghetti: ['durum', 'wheat'], penne: ['durum', 'wheat'], macaroni: ['durum', 'wheat'],
  fusilli: ['durum', 'wheat'], spiral: ['durum', 'wheat'], lasagne: ['durum', 'wheat'],
  fettuccine: ['durum', 'wheat'], rigatoni: ['durum', 'wheat'], farfalle: ['durum', 'wheat'],
  shell: ['durum', 'wheat'], elbow: ['durum', 'wheat'], vermicelli: ['durum', 'wheat'],
  // "Breakfast" says nothing beside "cereal".
  cereal: ['breakfast'],
  // Read off the own-label candidate list, 29 Nov — each of these is one word
  // that one retailer writes and the other does not, on the same product in
  // the same pack:
  balsamic: ['modena'],              // "Balsamic Vinegar Of Modena" = "Balsamic Vinegar"
  jelly: ['crystal'],                // "Jelly Crystals Raspberry" = "Jelly Raspberry"
  mandarin: ['segment'],             // "Mandarin Segments In Syrup" = "Mandarin In Syrup"
  brown_rice: ['grain'],             // "Brown Rice" = "Brown Rice Grain"
  white_rice: ['grain'],
  dressing: ['salad'],               // a salad dressing is a dressing
  crumb: ['bread'],                  // "Panko Crumb" = "Panko Bread Crumbs"
  lime: ['citrus'],                  // "Lime Juice" = "Citrus Juice Lime"
  lemon: ['citrus'],
  himalayan: ['table', 'cut'],       // "Himalayan Pink Fine Salt" = "Himalayan Pink Fine Table Salt"
  arrabbiata: ['chilli'],            // arrabbiata IS the chilli one
  genovese: ['basil', 'alla'],       // pesto genovese is basil pesto
  basilico: ['basil', 'tomato'],
  deluxe: ['crispy', 'gluten_free'], // Carman's Crispy Deluxe muesli is gluten free
  muesli: ['toasted'],               // toasted is the default muesli
  bread: ['loaf'],                   // "Banana Bread Loaf Mix" = "Banana Bread"
  loaf: ['cake'],
  pudding: ['sponge'],
  bran: ['wheat'],                   // All-Bran Wheat Flakes = All-Bran Flakes
  bubble: ['puffed'],                // Rice Bubbles are puffed rice
  sustain: ['flake', 'wholegrain'],
  tart: ['frosted'],                 // every Pop Tart is frosted
  base: ['gluten_free'],             // Maggi's recipe bases are gluten free
  bake: ['gluten_free'],             // ... and so are its side-dish potato bakes
  butter_chicken: ['curry'],         // butter chicken is a curry
  tomato_paste: ['triple', 'concentrate'],
  passata: ['tomato', 'puree', 'smooth'],
  pesto: ['pecorino', 'cheese', 'red', 'pasta_sauce'],
  salmon: ['skinless', 'boneless'],  // salmon slices are both
  marinade: ['quick'],
  rub: ['medium'],
  infused: ['oil'],
  crispy: ['oil'],                   // "Tuna With Crispy Chilli" = "Tuna In Crispy Chilli Oil"
  mousse: ['creamy'],
  pea: ['green'],                    // garden, green and plain peas are one can
  lentil: ['split'],                 // retail red lentils are always split
  gelatine: ['powder'],
  rock: ['himalayan'],               // pink rock salt IS himalayan
  pulse: ['gluten_free'],            // San Remo's pulse pasta is gluten free by definition
  angel_hair: ['spaghetti', 'short'],
  trivelle: ['spiral'],              // trivelle are spirals
  lasagne: ['sheet'],
  tagliatelle: ['noodle'],
  carbonara: ['bacon'],              // carbonara is made with bacon
  ketchup: ['tomato_sauce', 'tomato'],
  soup: ['meal', 'ready'],           // "Canned Ready Meal" is the shelf, not the soup
  protein: ['meal'],                 // "High Protein Meal Cajun Mince" = "High Protein Cajun Mince"
  // EVERY JARRED HERB IS DRIED, and only Woolworths says so ("Dried Mixed
  // Herbs 40g" against "Mixed Herbs 40g"). `dried` still separates a bag of
  // dried chickpeas from a can of them, because `chickpea` is not in this list
  // — the word is only redundant beside a herb or a ground spice.
  ...Object.fromEntries(['herb', 'oregano', 'basil', 'parsley', 'rosemary', 'thyme', 'sage',
    'mint', 'chive', 'bay', 'tarragon', 'coriander', 'marjoram', 'dill', 'chilli', 'paprika',
    'cumin', 'turmeric', 'ginger', 'garlic', 'onion'].map((h) => [h, ['dried']])),
}

// Extra words of a canonical brand, where the two brand columns disagree. A
// brand's own words are never product words (names.js).
export const BRAND_WORDS = {
  // "Sensations" and "Classics" are Continental's own range names, written by
  // Woolworths and left out by Coles ("Chicken Stock Pot" against
  // "Continental Sensations Chicken Stock Pot").
  continental: ['sensation', 'sensations', 'classics'],
  // Aeroplane decorates its jelly flavours ("Cool Lime", "Mango Mania",
  // "Orange Orbit", "Lemon Delicious") where Woolworths prints the plain
  // flavour. The decoration is the brand's, not the product's.
  aeroplane: ['cool', 'mania', 'orbit', 'delicious'],
  // McKenzie's sells dried goods and nothing else, so `dried` cannot
  // distinguish two of its products. Elsewhere the word is kept — it is what
  // separates a bag of dried chickpeas from a can of them.
  mckenzies: ['dried', 'veg'],
  sanremo: ['la'],                   // "La Pasta" is the range
  // Nando's writes "Peri-Peri" and "Chilli" on almost every label and the two
  // retailers keep or drop them freely. The heat word (mild / medium / hot)
  // and the flavour still separate the range.
  nandos: ['peri', 'chilli'],
  // John West's own catch and species claims, printed by one retailer and not
  // the other on the same can: "Yellowfin Tuna Slices In Springwater" is
  // "Tuna Slices in Springwater". A `skipjack` line would still read skipjack.
  johnwest: ['john', 'west', 'tempters', 'tempter', 'fiery', 'yellowfin', 'naturally', 'wild', 'caught'],
  bensoriginal: ['bens', 'uncle', 'original'],
  ayambrand: ['ayam', 'brand'],
}

// DELIBERATELY NOT IGNORABLE, because each names a real product somewhere on
// these shelves, and discovery measured what keeping them costs
// (data/PANTRY_DISCOVERY.md §5.5):
//
//   australian, italian   both retailers price an Australian own-label diced
//                         tomato differently from an Italian one ($1.30 vs
//                         $1.10). Costs ~4 own-label pairs where one side
//                         states origin and the other says nothing.
//   chunk, slice, piece,  the cut of canned fruit and fish, priced differently
//   half, segment         (peach slices vs halves).
//   whole, pitted         "Whole Peeled Tomatoes" is not "Diced Tomatoes".
//   smoked, mix           "Smoked Mussels" is not "Mussels"; "Soup Mix" is a
//                         dry sachet where "Soup" may be a can.
//   yellowfin, pacific,   tuna species and catch claims.
//   skipjack, light
//   organic               also a key segment in its own right (isOrganic).
//   premium               TRIED AND REVERTED, 29 Nov. As marketing it is noise
//                         ("Dole Premium Pineapple Slices" = "Pineapple
//                         Slices", ~4 pairs), but it also NAMES A RANGE: with
//                         it ignorable, Coles' own "Premium Mushroom Sauce
//                         200mL" at $4.00 compared with Woolworths' plain
//                         "Mushroom Sauce 200g" at $2.60 and published a 35%
//                         gap between two different products. A word that can
//                         name a range cannot be ignorable here, whatever it
//                         buys elsewhere.
export const KEPT_WORDS_NOTE = 'see docs/PANTRY_DATA_TODO.md for the open rulings on these'
