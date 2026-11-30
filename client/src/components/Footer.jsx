import styles from "./Footer.module.css";

// Only pages that exist are listed, and each one is a real link. This used to be
// eight destinations set as plain text — it read as navigation, none of it was
// clickable, and two of the eight ("Cheapest today", "My basket") were live
// pages all along. The list is called "My list" here and in the masthead; it had
// two names for one page.
const LINKS = [
  ["Fruit & vegetables", "#/category/vegetables"],
  ["Meat & seafood", "#/category/meat"],
  ["Canned & pantry", "#/category/canned"],
  ["Cheapest today", "#/cheapest"],
  ["My list", "#/list"],
];

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerNav}>
        <a href="#/" className={styles.wordmark}>Cost of Living AU</a>
        <nav className={styles.links} aria-label="Footer">
          {LINKS.map(([label, href], i) => (
            <span key={href}>
              {i > 0 && <span className={styles.sep} aria-hidden="true"> · </span>}
              <a href={href}>{label}</a>
            </span>
          ))}
        </nav>
      </div>
      <hr className={styles.rule} />
      <p className={styles.note}>Prices are observed, not advertised. Source and capture time shown on every price.</p>
    </footer>
  );
}
