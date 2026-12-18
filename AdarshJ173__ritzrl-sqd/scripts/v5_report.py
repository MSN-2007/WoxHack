"""Phase 5 scoreboard from the confirmatory run (rules from PREREGISTRATION_V5.md and the freeze entry).

python scripts/v5_report.py results/v5/raw/confirm.json > results/v5/metrics/confirm.md
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from math import comb

import numpy as np

BUDGETS = ("80", "160", "240")


def load(path):
    rows = json.load(open(path))
    by = defaultdict(dict)  # (mol, r) -> draw -> m
    for o in rows:
        by[(o["mol"], o["r"])][o["draw"]] = o["m"]
    return by


def series(by, geo, meth, B, key="err"):
    d = by[geo]
    return np.array([d[k][meth][B][key] for k in sorted(d)])


def sign_p(n_pos, n):
    return sum(comb(n, k) for k in range(n_pos, n + 1)) / 2 ** n


def boot(diffs_by_geo, n=4000, seed=0):
    rng = np.random.default_rng(seed)
    geos = list(diffs_by_geo)
    means = []
    for _ in range(n):
        g = rng.choice(len(geos), len(geos))
        vals = [diffs_by_geo[geos[i]][rng.integers(0, len(diffs_by_geo[geos[i]]), len(diffs_by_geo[geos[i]]))].mean() for i in g]
        means.append(np.mean(vals))
    return np.percentile(means, [2.5, 97.5])


def t1(by, geos, cand, base="pt2"):
    out = []
    for B in BUDGETS:
        npass, diffs, lines = 0, {}, []
        for g in geos:
            d = series(by, g, base, B) - series(by, g, cand, B)  # positive = candidate lower
            diffs[g] = d
            ok = d.mean() >= 0.1 and (d > 0).sum() >= 4
            npass += ok
            lines.append(f"{g[0]} {g[1]:.3f}: {d.mean():+.3f} ({(d > 0).sum()}/{len(d)} lower, sign p={sign_p(int((d > 0).sum()), len(d)):.3f}){' PASS' if ok else ''}")
        lo, hi = boot(diffs)
        mc = np.mean([series(by, g, cand, B).mean() for g in geos])
        mb = np.mean([series(by, g, base, B).mean() for g in geos])
        verdict = "PASS" if npass >= 4 else "FAIL"
        out.append(f"- B={B}: {cand} {mc:.3f} vs {base} {mb:.3f} mHa; geometries passing {npass}/{len(geos)} -> {verdict}; "
                   f"mean paired gain {mb - mc:+.3f} [95% CI {lo:+.3f}, {hi:+.3f}]")
        out += ["  - " + x for x in lines]
    return out


def t3(by, geos, cand, base="pt2", B="240"):
    lc = np.mean([series(by, g, cand, B, "lookups").mean() for g in geos])
    lb = np.mean([series(by, g, base, B, "lookups").mean() for g in geos])
    ec = np.mean([series(by, g, cand, B).mean() for g in geos])
    eb = np.mean([series(by, g, base, B).mean() for g in geos])
    ok = lc <= 0.05 * lb and ec - eb <= 0.2
    return [f"- {cand}: lookups {lc:,.0f} = {100 * lc / lb:.2f}% of {base} ({lb:,.0f}); error {ec:.3f} vs {eb:.3f} "
            f"(diff {ec - eb:+.3f}) -> {'PASS' if ok else 'FAIL'}"]


def t4(by, geos, cand, base="pt2", B="240"):
    out, npass = [], 0
    for g in geos:
        wc, wb = series(by, g, cand, B, "wall_sec").mean(), series(by, g, base, B, "wall_sec").mean()
        ec, eb = series(by, g, cand, B).mean(), series(by, g, base, B).mean()
        ok = wc <= 0.5 * wb and ec - eb <= 0.1
        npass += ok
        out.append(f"  - {g[0]} {g[1]:.3f}: {wc:.1f}s vs {wb:.1f}s ({wc / wb:.2f}x), error {ec:.3f} vs {eb:.3f}{' PASS' if ok else ''}")
    return [f"- {cand}: geometries passing {npass}/{len(geos)} -> {'PASS' if npass >= 4 else 'FAIL'}"] + out


def table(by, geos, meths, B="240"):
    out = ["| Method | mean error mHa | mean lookups | mean solves | mean wall s |", "|---|---|---|---|---|"]
    for m in meths:
        e = np.mean([series(by, g, m, B).mean() for g in geos])
        lk = np.mean([series(by, g, m, B, "lookups").mean() for g in geos])
        so = np.mean([series(by, g, m, B, "solves").mean() for g in geos])
        w = np.mean([series(by, g, m, B, "wall_sec").mean() for g in geos])
        out.append(f"| {m} | {e:.3f} | {lk:,.0f} | {so:.1f} | {w:.1f} |")
    return out


def q(by, geos, pairs, B="240"):
    out = []
    for quantum, classical in pairs:
        helps = 0
        for g in geos:
            d = series(by, g, classical, B) - series(by, g, quantum, B)
            helps += d.mean() >= 0.1 and (d >= 0.1).sum() >= 4
            out.append(f"  - {g[0]} {g[1]:.3f}: {quantum} {series(by, g, quantum, B).mean():.3f} vs {classical} "
                       f"{series(by, g, classical, B).mean():.3f}")
        out.insert(len(out) - len(geos), f"- {quantum} vs {classical}: quantum start helps on {helps}/{len(geos)} geometries")
    return out


def main():
    by = load(sys.argv[1])
    n2 = sorted(g for g in by if g[0] == "N2")
    zs = sorted(g for g in by if g[0] != "N2")
    meths = list(next(iter(next(iter(by.values())).values())).keys())
    L = [f"# Phase 5 confirmatory scoreboard ({sys.argv[1]})", "",
         f"N2 geometries {len(n2)}, zero-shot geometries {len(zs)}, draws per geometry "
         f"{sorted({len(v) for v in by.values()})}", ""]
    for name, geos in (("N2 (confirmatory bonds)", n2), ("HF and CO (zero-shot, T6)", zs)):
        if not geos:
            continue
        L += [f"## {name}", "", "### All methods at 240 strings", ""] + table(by, geos, meths) + [""]
        for B in ("80", "160"):
            L += [f"### All methods at {B} strings", ""] + table(by, geos, meths, B) + [""]
        L += ["### T1 fixed K (vs pt2)", ""]
        for c in ("natorb+hb+asci", "natorb+pt2", "attain"):
            L += t1(by, geos, c)
        if geos is n2:
            s = np.mean([series(by, g, "natorb+hb+asci", "240").mean() for g in geos])
            L += [f"- Stretch (natorb+hb+asci mean <= 1.60 mHa at 240): {s:.3f} -> {'PASS' if s <= 1.60 else 'FAIL'}"]
        L += ["", "### T3 screening cost (240 strings)", ""] + t3(by, geos, "natorb+hb") + t3(by, geos, "hb")
        L += ["", "### T4 wall-clock (240 strings)", ""] + t4(by, geos, "natorb+hb")
        L += ["", "### T5 representation (240 strings): canonical vs identity control vs natural orbitals", ""]
        L += table(by, geos, ["pt2", "control+pt2", "natorb+pt2", "hb", "control+hb", "natorb+hb",
                              "hb+asci", "control+hb+asci", "natorb+hb+asci"])
        L += ["", "### Q quantum value (240 strings)", ""]
        L += q(by, geos, [("natorb+hb+asci", "Q:natorb+hb+asci"), ("pt2", "Q:pt2")]) + [""]
    print("\n".join(L))


if __name__ == "__main__":
    main()
