import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { STORE_LABEL, formatUnit, money } from "../lib/format";
import { listCount, onListChange } from "../lib/list/storage.js";
import styles from "./Masthead.module.css";

// Nav items with a page get an href; the rest are not yet built.
// "My list" became a real page the moment the list could be priced — see
// pages/List.jsx — so it is the one that stopped being a placeholder.
//
// A placeholder is NOT rendered as a link. An <a> that takes focus, announces
// itself as a link, does nothing on Enter and goes home on ctrl-click is worse
// than plain text: it promises a page that is not there. These are spans,
// aria-disabled, out of the tab order, with the reason in text rather than a
// title tooltip no touch user will ever see.
const NAV = [["Categories"], ["Cheapest today", "#/cheapest"], ["Shrinkflation"], ["Specials checker"], ["My list", "#/list"], ["Methodology"]];

/** How many items are on the list right now, kept in step with every page. */
function useListCount() {
  const [n, setN] = useState(() => listCount());
  useEffect(() => onListChange((lines) => setN(listCount(lines))), []);
  return n;
}

/** Masthead from the Figma frame: wordmark, nav, and the product search. */
export default function Masthead({ productCount }) {
  const onList = useListCount();
  return (
    <header className={styles.masthead}>
      <div className={styles.primaryNav}>
        <a href="#/" className={styles.wordmark}>Cost of Living AU</a>
        <nav className={styles.navLinks} aria-label="Sections">
          {NAV.map(([n, href]) => href
            ? <a key={n} href={href}>{n === "My list" && onList ? `${n} (${onList})` : n}</a>
            : <span key={n} className={styles.navSoon} aria-disabled="true">
                {n}<span className={styles.soon}> not built yet</span>
              </span>)}
        </nav>
      </div>
      <Search productCount={productCount} />
    </header>
  );
}

/**
 * Live search over the crawler's product records (/api/search). Results are
 * real SKUs from the latest capture; choosing one opens its product page.
 */
function Search({ productCount }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return; }
    let alive = true;
    const t = setTimeout(() => {
      api.search(term, { limit: 10 })
        .then((r) => { if (alive) { setRes(r); setOpen(true); setActive(-1); } })
        .catch(() => alive && setRes({ error: true, results: [] }));
    }, 150);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  useEffect(() => {
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const go = (p) => { window.location.hash = `#/product/${p.retailer}/${p.sku}`; setOpen(false); setQ(""); };

  const onKey = (e) => {
    if (!res?.results?.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, res.results.length - 1)); setOpen(true); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); go(res.results[active]); }
    else if (e.key === "Escape") setOpen(false);
  };

  const placeholder = productCount
    ? `Search ${productCount.toLocaleString()} products — try 'potatoes'`
    : "Search products — try 'potatoes'";

  return (
    <div className={styles.searchWrap} ref={box}>
      {/* It behaved like a combobox already — arrow keys, an active option,
          Escape. The markup now says so, so a screen reader follows the
          arrow keys instead of announcing a lone text field. */}
      <label className={styles.search}>
        <img src="/images/home/search.svg" alt="" className={styles.searchIcon} />
        <input type="search" value={q} placeholder={placeholder} autoComplete="off"
               onChange={(e) => setQ(e.target.value)} onFocus={() => res && setOpen(true)} onKeyDown={onKey}
               aria-label="Search products"
               role="combobox" aria-expanded={open} aria-controls="masthead-search-results"
               aria-autocomplete="list"
               aria-activedescendant={open && active >= 0 ? `masthead-search-opt-${active}` : undefined} />
        {q && <span className={styles.count}>{res ? `${res.total} match${res.total === 1 ? "" : "es"}` : "…"}</span>}
      </label>
      {/* Result counts spoken without stealing focus from the input. */}
      <span className={styles.srOnly} role="status">
        {open && res ? (res.error ? "Search failed" : `${res.total} match${res.total === 1 ? "" : "es"}`) : ""}
      </span>

      {open && res && (
        <div className={styles.results} role="listbox" id="masthead-search-results" aria-label="Product matches">
          {res.error && <p className={styles.empty}>Search failed — is the API running?</p>}
          {!res.error && res.results.length === 0 && <p className={styles.empty}>Nothing matched “{q}” in the last capture.</p>}
          {res.results.map((p, i) => (
            <a key={p.key} href={`#/product/${p.retailer}/${p.sku}`} role="option" aria-selected={i === active}
               id={`masthead-search-opt-${i}`}
               className={`${styles.result} ${i === active ? styles.resultActive : ""}`}
               onMouseEnter={() => setActive(i)} onClick={(e) => { e.preventDefault(); go(p); }}>
              <span className={styles.thumb}>{p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" />}</span>
              <span className={styles.resultBody}>
                <span className={styles.resultName}>{p.displayName}</span>
                <span className={styles.resultMeta}>
                  <span className={styles.store} style={{ color: `var(--${p.retailer})` }}>{STORE_LABEL[p.retailer]?.toUpperCase() || p.retailer}</span>
                  {p.brand && <span> · {p.brand}</span>}
                  {p.subcategory && <span> · {p.subcategory.toLowerCase()}</span>}
                </span>
              </span>
              <span className={styles.resultPrice}>
                <span className={styles.price}>{money(p.latest.price)}</span>
                <span className={styles.unit}>{formatUnit(p.latest)}</span>
                {p.latest.isOnSpecial && <span className={styles.special}>SPECIAL</span>}
              </span>
            </a>
          ))}
          {res.total > res.results.length && (
            <p className={styles.more}>{res.total - res.results.length} more — keep typing to narrow it down.</p>
          )}
        </div>
      )}
    </div>
  );
}
