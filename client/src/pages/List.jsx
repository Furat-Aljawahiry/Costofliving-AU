// The grocery list, priced.
//
// ROUGH ON PURPOSE. docs/GROCERY_LIST_PLAN.md step 8: an unstyled page so the
// logic can be clicked and the real totals seen, without committing to a design
// before the Figma receipt frames are available. The receipt metaphor from
// FIGMA_DESIGN_BRIEF.md (thermal paper, perforated edge, the yellow shelf-edge
// ticket for a recommendation) is the next round; what is here is plumbing.
//
// Every number on this page came from /api/list/price. The page formats cents
// into dollars and does no other arithmetic — no subtotal, no saving, no
// percentage is computed in the browser.
import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import Masthead from "../components/Masthead.jsx";
import Footer from "../components/Footer.jsx";
import { STORE_LABEL, STORE_COLOUR } from "../lib/format.js";
import {
  readList, onListChange, setListQty, removeFromList, clearList, acceptRecommendation, listCount,
} from "../lib/list/storage.js";
import styles from "./List.module.css";

// Cents in, dollars out. The server does money in integer cents so a $0.00
// saving can never render as "SAVE $0.01"; this is the only place it becomes
// a string.
const aud = (cents) => (cents == null ? "—" : `$${(cents / 100).toFixed(2)}`);

export default function List({ status }) {
  const [lines, setLines] = useState(readList);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => onListChange(setLines), []);

  const price = useCallback((ls) => {
    if (!ls.length) { setReceipt(null); setError(null); return; }
    setBusy(true);
    api.priceList(ls)
      .then((r) => { setReceipt(r); setError(null); })
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => { price(lines); }, [lines, price]);

  if (!lines.length) return (
    <>
      <Masthead productCount={status?.productCount} />
      <main className={styles.wrap}>
        <h1 className={styles.h1}>Your list</h1>
        <p className={styles.empty}>
          Nothing on it yet. Open an aisle and press <strong>+ List</strong> on anything you buy.
          {" "}<a href="#/category/fruitAndVeg" className={styles.link}>Fruit &amp; vegetables →</a>
        </p>
      </main>
      <Footer />
    </>
  );

  return (
    <>
      <Masthead productCount={status?.productCount} />
      <main className={styles.wrap}>
        <h1 className={styles.h1}>Your list</h1>
        <p className={styles.sub}>
          {listCount(lines)} item{listCount(lines) === 1 ? "" : "s"} across {receipt?.sections.length ?? 0} store
          {(receipt?.sections.length ?? 0) === 1 ? "" : "s"}
          {receipt?.capturedAt && <> · prices captured {receipt.capturedAt.slice(0, 10)}</>}
          {busy && <> · pricing…</>}
        </p>

        {error && <p className={styles.error}>Couldn't price the list ({error}).</p>}

        {receipt?.sections.map((section) => (
          <section key={section.retailer} className={styles.store}>
            <h2 className={styles.storeName} style={{ color: STORE_COLOUR[section.retailer] }}>
              {STORE_LABEL[section.retailer] ?? section.retailer}
            </h2>

            {section.lines.map((l) => (
              <div key={l.id} className={styles.line}>
                <div className={styles.lineMain}>
                  <input
                    className={styles.qty} type="number" min="1" value={l.qty}
                    aria-label={`Quantity of ${l.name ?? l.sku}`}
                    onChange={(e) => setListQty(l.id, e.target.value)}
                  />
                  <a className={styles.lineName} href={`#/product/${l.retailer}/${l.sku}`}>
                    {l.name ?? l.sku}
                    {l.size && <span className={styles.size}> {l.size}</span>}
                  </a>
                  <span className={styles.lineCost}>{aud(l.lineCost)}</span>
                  <button className={styles.remove} type="button" aria-label="Remove" onClick={() => removeFromList(l.id)}>×</button>
                </div>

                <div className={styles.lineMeta}>
                  {l.unitPrice != null && <span>{aud(l.unitPrice)} each</span>}
                  {l.unitRate != null && <span> · {aud(l.unitRate)}/{l.unitRateBasis}</span>}
                </div>

                {/* D5: a line that has left the shelf keeps its place and its last
                    known price, and is not in the subtotal. */}
                {l.status === "not-on-shelf" && (
                  <p className={styles.flag}>
                    {l.reason}{l.lastSeen && <> — last seen {l.lastSeen.slice(0, 10)}</>}
                  </p>
                )}
                {(l.status === "unknown" || l.status === "invalid" || l.status === "no-price") && (
                  <p className={styles.flag}>{l.reason}</p>
                )}

                {/* D3/D6: the shelf-edge ticket. Opening it shows the real swap,
                    and accepting it moves the line to that store's section. */}
                {l.recommendation && <Ticket line={l} />}

                {/* D4: the reason, verbatim from the matcher. Not reworded here. */}
                {l.status === "priced" && !l.compared && l.notComparableReason && (
                  <p className={styles.notCompared}>not compared — {l.notComparableReason}</p>
                )}
                {l.status === "priced" && l.compared && !l.recommendation && (
                  <p className={styles.verdict}>
                    {l.verdict === "same-price" ? "same price at the other store"
                      : l.verdict === "cheapest-here" ? "cheapest here"
                      : "cheaper elsewhere, but not in a comparable pack"}
                  </p>
                )}
              </div>
            ))}

            <div className={styles.subtotal}>
              <span>Subtotal</span>
              <span>{aud(section.subtotal)}</span>
            </div>
            {section.pricedLines !== section.totalLines && (
              <p className={styles.coverage}>covers {section.pricedLines} of {section.totalLines} lines</p>
            )}
          </section>
        ))}

        {receipt && (
          <div className={styles.foot}>
            <div className={styles.total}>
              <span>Total</span>
              <span>{aud(receipt.total)}</span>
            </div>
            {receipt.savingsTotal > 0 && (
              <p className={styles.savings}>
                {aud(receipt.savingsTotal)} of swaps available on {receipt.recommendations.length} line
                {receipt.recommendations.length === 1 ? "" : "s"}.
              </p>
            )}
            {receipt.notCompared.count > 0 && (
              <details className={styles.why}>
                <summary>{receipt.notCompared.count} line{receipt.notCompared.count === 1 ? "" : "s"} we could not compare</summary>
                <ul>
                  {receipt.notCompared.byReason.map(({ reason, count }) => (
                    <li key={reason}>{count} — {reason}</li>
                  ))}
                </ul>
              </details>
            )}
            <button className={styles.clear} type="button" onClick={() => clearList()}>Clear list</button>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

/**
 * One recommendation, as the yellow shelf-edge ticket.
 *
 * Collapsed it states the saving; opened it states the actual purchase that
 * produces it — how many packs, at what price, and how much extra food that
 * buys when the pack sizes do not divide evenly. That disclosure is not
 * optional: a saving that requires buying 500 g more than you wanted is still
 * a saving, but never a silent one.
 */
function Ticket({ line }) {
  const r = line.recommendation;
  const store = STORE_LABEL[r.toRetailer] ?? r.toRetailer;
  return (
    <details className={styles.ticket}>
      <summary className={styles.ticketHead}>
        <strong>SAVE {aud(r.saving)}</strong> at {store}
      </summary>
      <div className={styles.ticketBody}>
        <p>
          {r.buyQty} × {r.toName ?? r.toSku}{r.toSize ? ` ${r.toSize}` : ""} at {store} —{" "}
          <strong>{aud(r.swapCost)}</strong>, against {aud(line.lineCost)} here.
        </p>
        {r.overshootLabel && <p className={styles.overshoot}>Buys {r.overshootLabel} more than your line.</p>}
        <p className={styles.compared}>Compared per {r.basis === "each" ? "item" : r.basis}.</p>
        <button type="button" className={styles.accept} onClick={() => acceptRecommendation(line.id, r)}>
          Move to {store}
        </button>
        <a className={styles.link} href={`#/product/${r.toRetailer}/${r.toSku}`}>See it →</a>
      </div>
    </details>
  );
}
