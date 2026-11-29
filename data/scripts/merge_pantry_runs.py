#!/usr/bin/env python3
"""Merge the per-shelf pantry crawls into ONE run per retailer.

    python data/scripts/merge_pantry_runs.py \
        --in data/scratch/pantry --out data/scratch/pantry-merged

WHY THIS EXISTS
---------------
The server's unit of capture is a RUN, and one run covers one category per
retailer (index.py, server/data/categories.js). `collapseRuns` therefore treats
two runs of the same `retailer:category` that start within an hour as the same
capture photographed twice and KEEPS ONLY ONE — dropping the other's rows.

Canned & pantry is the first aisle that cannot be crawled as one node: Woolworths
reports 9,885 listings over 275 pages and Coles 6,167 over 129
(data/PANTRY_DISCOVERY.md), so it is crawled shelf by shelf. Fifteen shelf runs
of category `pantry` started inside an hour collapse to one, which is why the
first report run saw 237 of ~7,700 rows.

The fix in the deployed path is for ONE Lambda invocation per retailer to crawl
all of that retailer's pantry nodes and write one CSV under one run_id, with
every node listed in the manifest's `requested_nodes` — the field is already a
list. Until index.py does that (PANTRY_PLAN phase 8), this script produces
exactly that shape from the shelf-by-shelf local crawls, so the matcher is
built and reviewed against the same data layout the Lambda will emit.

What it does, per retailer:
  * concatenates the product CSVs, rewriting `run_id` to one id for the retailer
    (the earliest shelf run's id, so it stays traceable to a real crawl);
  * drops a row whose (retailer, sku) was already written by an earlier shelf —
    a product listed on two shelves is one product, and `source_category_id`
    keeps the shelf it was first seen on;
  * merges the manifests: counts summed, `requested_nodes` unioned, status
    `complete` only when every shelf was complete.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

RETAILERS = ("coles", "woolworths")


def shelf_files(src: Path, retailer: str) -> list[Path]:
    out = []
    for p in sorted(src.glob(f"{retailer}_*.csv")):
        if "cheapest-by-subcategory" in p.name:
            continue
        out.append(p)
    return out


def merge_retailer(src: Path, dst: Path, retailer: str) -> dict | None:
    files = shelf_files(src, retailer)
    if not files:
        return None

    manifests = []
    for p in files:
        mp = p.with_suffix("").with_suffix(".manifest.json")
        mp = p.parent / (p.stem + ".manifest.json")
        if mp.exists():
            manifests.append(json.loads(mp.read_text(encoding="utf-8")))

    run_ids = sorted(m["run_id"] for m in manifests) or ["merged"]
    run_id = run_ids[0]

    header = None
    rows: list[dict] = []
    seen: set[str] = set()
    dupes = 0
    for p in files:
        with p.open(newline="", encoding="utf-8-sig") as fh:
            r = csv.DictReader(fh)
            if header is None:
                header = r.fieldnames
            elif r.fieldnames != header:
                print(f"  !! {p.name}: different columns, skipped", file=sys.stderr)
                continue
            for row in r:
                key = f'{row["retailer"]}:{row["retailer_sku"]}'
                if key in seen:
                    dupes += 1
                    continue
                seen.add(key)
                row["run_id"] = run_id
                rows.append(row)

    dst.mkdir(parents=True, exist_ok=True)
    out_csv = dst / f"{retailer}_pantry_{run_id}.csv"
    with out_csv.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=header)
        w.writeheader()
        w.writerows(rows)

    nodes, counts = [], {}
    for m in manifests:
        for n in m.get("requested_nodes") or []:
            if n not in nodes:
                nodes.append(n)
        for k, v in (m.get("counts") or {}).items():
            if isinstance(v, (int, float)):
                counts[k] = counts.get(k, 0) + v
    counts["rows_written"] = len(rows)
    counts["shelves_merged"] = len(files)
    counts["duplicate_skus_dropped"] = dupes

    base = dict(manifests[0]) if manifests else {}
    base.update({
        "run_id": run_id,
        "status": "complete" if all(m.get("status") == "complete" for m in manifests) else "partial",
        "requested_nodes": nodes,
        "counts": counts,
        "merged_from": [m["run_id"] for m in manifests],
        "merged_by": "data/scripts/merge_pantry_runs.py",
    })
    (dst / f"{retailer}_pantry_{run_id}.manifest.json").write_text(
        json.dumps(base, indent=2), encoding="utf-8")

    print(f"  {retailer:12} {len(files):2} shelves -> {len(rows)} rows "
          f"({dupes} duplicate SKUs dropped), status {base['status']}, run {run_id}")
    return base


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", default="data/scratch/pantry")
    ap.add_argument("--out", dest="dst", default="data/scratch/pantry-merged")
    a = ap.parse_args()
    src, dst = Path(a.src), Path(a.dst)
    if not src.exists():
        print(f"no such directory: {src}", file=sys.stderr)
        return 1
    print(f"merging {src} -> {dst}")
    any_done = False
    for retailer in RETAILERS:
        any_done = merge_retailer(src, dst, retailer) is not None or any_done
    if not any_done:
        print("nothing to merge", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
