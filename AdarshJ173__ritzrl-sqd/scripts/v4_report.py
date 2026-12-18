"""Turn results/v4/raw/*.json into the markdown tables of research/phase4_diagnostics.md.

Every number printed here is computed from the raw JSON; nothing is typed in by hand.
Usage: python scripts/v4_report.py results/v4/raw/grow_dev.json [--oracle results/v4/raw/oracle.json]
"""
import argparse
import json
from collections import defaultdict

import numpy as np

METHODS = ["pt2", "pt2_in_hbK", "pt2_in_hb32", "pt2_in_hb8", "hb"]


def load(path):
    with open(path) as f:
        return json.load(f)["records"]


def err_table(recs):
    by = defaultdict(list)  # (method, n) -> errs
    for x in recs:
        for n, _, err, _ in x["hist"]:
            by[(x["method"], n)].append(err)
    ns = sorted({n for (_, n) in by})
    ms = [m for m in METHODS if any((m, n) in by for n in ns)]
    out = ["| Strings | " + " | ".join(ms) + " | runs |", "|---" * (len(ms) + 2) + "|"]
    for n in ns:
        cells = [f"{np.mean(by[(m, n)]):.2f}" if by.get((m, n)) else "" for m in ms]
        out.append(f"| {n} | " + " | ".join(cells) + f" | {len(by.get(('pt2', n), []))} |")
    return "\n".join(out), by, ns


def decomposition(by, ns):
    out = ["| Strings | hb - PT2 (total) | candidate generation (PT2 in top-8 pool - PT2) | ranking (hb - PT2 in top-8 pool) | share from candidates |",
           "|---|---|---|---|---|"]
    for n in ns:
        if not all(by.get((m, n)) for m in ("pt2", "pt2_in_hb8", "hb")):
            continue
        p, p8, h = (np.mean(by[(m, n)]) for m in ("pt2", "pt2_in_hb8", "hb"))
        tot = h - p
        share = (p8 - p) / tot if abs(tot) > 1e-9 else float("nan")
        out.append(f"| {n} | {tot:.2f} | {p8 - p:.2f} | {h - p8:.2f} | {share:.0%} |")
    return "\n".join(out)


def per_bond(recs, n):
    by = defaultdict(list)
    for x in recs:
        for m, _, err, _ in x["hist"]:
            if m == n:
                by[(x["r"], x["method"])].append(err)
    rs = sorted({r for r, _ in by})
    ms = [m for m in METHODS if any((r, m) in by for r in rs)]
    out = [f"| Bond (Å) | " + " | ".join(ms) + " |", "|---" * (len(ms) + 1) + "|"]
    for r in rs:
        out.append(f"| {r} | " + " | ".join(f"{np.mean(by[(r, m)]):.2f}" for m in ms) + " |")
    return "\n".join(out)


def recall_table(recs, rsel=None):
    rows = defaultdict(lambda: defaultdict(list))
    for x in recs:
        if x["method"] != "pt2" or (rsel is not None and x["r"] != rsel):
            continue
        for n, rr in x["recall"].items():
            for key in ("k8", "k16", "k32", "kall"):
                for f, v in rr[key].items():
                    rows[(int(n), key)][f].append(v)
                rows[(int(n), key)]["n_outside"].append(rr["n_outside"])
    out = ["| Strings | Parents | Pool size | Outside strings | Lookups | PT2 energy share in pool | recall@10 | @20 | @50 | @100 |",
           "|---|---|---|---|---|---|---|---|---|---|"]
    for (n, key) in sorted(rows):
        d = rows[(n, key)]
        out.append(f"| {n} | {key[1:]} | {np.mean(d['pool']):.0f} | {np.mean(d['n_outside']):.0f} | {np.mean(d['lookups']):,.0f} | "
                   f"{np.mean(d['energy_share']):.1%} | {np.mean(d['recall@10']):.0%} | {np.mean(d['recall@20']):.0%} | "
                   f"{np.mean(d['recall@50']):.0%} | {np.mean(d['recall@100']):.0%} |")
    return "\n".join(out)


def oracle_tables(path):
    recs = load(path)
    keys = ["weight_oracle", "start_fill", "pt2", "swap", "hb", "hb_swap"]
    head = ["FCI-weight top-B", "start + heaviest", "PT2 growth", "PT2 growth + swap", "heat-bath growth", "heat-bath growth + heat-bath swap"]
    out = []
    for x in recs:
        out.append(f"\n## Same-size headroom, N2 {x['r']} Å, seed {x['seed']}, {x['p']:.0%} noise (mHa)\n")
        out.append("| Strings | " + " | ".join(head) + " |")
        out.append("|---" * (len(head) + 1) + "|")
        for row in x["rows"]:
            out.append(f"| {row['B']} | " + " | ".join(f"{row[k]:.2f}" for k in keys) + " |")
        ex = x.get("exact")
        if ex:
            out.append(f"\n### Exact one-step drops at {x['exact_at']} strings, {x['r']} Å\n")
            out.append(f"Outside strings: {ex['n_outside']}. Spearman (PT2 score vs exact drop): {ex['spearman']:.3f}.\n")
            out.append("| | @10 | @20 | @50 | @100 | share of total exact drop |")
            out.append("|---|---|---|---|---|---|")
            out.append("| PT2 top-k overlap with exact top-k | " + " | ".join(f"{ex[f'pt2_vs_exact_overlap@{t}']:.0%}" for t in (10, 20, 50, 100)) + " | |")
            for name in ("hb8", "hb32", "hball"):
                out.append(f"| {name} pool ({ex[name + '_pool']} strings) contains exact top-k | "
                           + " | ".join(f"{ex[f'{name}_recall_exact@{t}']:.0%}" for t in (10, 20, 50, 100))
                           + f" | {ex[name + '_exact_drop_share']:.1%} |")
            out.append(f"\nAdding PT2's top 10 lowers E by {ex['round_drop_pt2_top10_mha']:.3f} mHa; "
                       f"adding the exact top 10 lowers it by {ex['round_drop_exact_top10_mha']:.3f} mHa.")
    return "\n".join(out)


def swapgrid_tables(path):
    """Same-size refinement over bonds and seeds: mean error, wins vs PT2 growth, mean cost."""
    d = json.load(open(path))
    recs = d["records"]
    out = []
    for B in d["checks"]:
        rows = [row for x in recs for row in x["rows"] if row["B"] == B]
        if not rows:
            continue
        keys = [k for k in rows[0] if k != "B"]
        out.append(f"### {B} strings, {len(rows)} (bond, seed) runs\n")
        out.append("| start + rule | mean err | min | max | beats PT2 growth by >=0.1 | solves | solve s | score s | lookups |")
        out.append("|---|---|---|---|---|---|---|---|---|")
        for k in keys:
            e = np.array([r[k]["err"] for r in rows])
            wins = sum(r[k]["err"] <= r["pt2"]["err"] - 0.1 for r in rows)
            cst = [r[k]["cost"] for r in rows]
            m = lambda f: np.mean([c[f] for c in cst])  # noqa: E731
            out.append(f"| {k} | {e.mean():.2f} | {e.min():.2f} | {e.max():.2f} | {wins}/{len(rows)} | "
                       f"{m('solves'):.1f} | {m('sec'):.1f} | {m('score_sec'):.1f} | {m('lookups'):,.0f} |")
        out.append("")
        out.append(f"Per bond, mean over seeds ({B} strings):\n")
        rs = sorted({x["r"] for x in recs})
        out.append("| start + rule | " + " | ".join(f"{r} Å" for r in rs) + " |")
        out.append("|---|" + "---|" * len(rs))
        for k in keys:
            vals = []
            for r in rs:
                e = [row[k]["err"] for x in recs if x["r"] == r for row in x["rows"] if row["B"] == B]
                vals.append(f"{np.mean(e):.2f}" if e else "-")
            out.append(f"| {k} | " + " | ".join(vals) + " |")
        out.append("")
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("grow", nargs="?")
    ap.add_argument("--oracle", nargs="*", default=[])
    ap.add_argument("--swapgrid", nargs="*", default=[])
    a = ap.parse_args()
    for path in a.swapgrid:
        print(swapgrid_tables(path))
    if a.grow is None:
        for path in a.oracle:
            print(oracle_tables(path))
        return
    for path in a.oracle:
        print(oracle_tables(path))
    recs = load(a.grow)
    t, by, ns = err_table(recs)
    print("## Mean error vs FCI (mHa)\n")
    print(t)
    print("\n## Where the heat-bath loss comes from (mHa)\n")
    print(decomposition(by, ns))
    for n in (80, 240, 400):
        if any(n == h[0] for x in recs for h in x["hist"]):
            print(f"\n## Per bond at {n} strings (mHa)\n")
            print(per_bond(recs, n))
    print("\n## Heat-bath pool recall of the exhaustive PT2 ranking (all bonds)\n")
    print(recall_table(recs))
    rs = sorted({x["r"] for x in recs})
    print(f"\n## Same, {rs[-1]} Å only\n")
    print(recall_table(recs, rs[-1]))


if __name__ == "__main__":
    main()
