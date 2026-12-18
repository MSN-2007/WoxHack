"""Draw the README charts as SVG from docs/data/bench.json (real runs only).
Writes docs/assets/readme/{budget,cost,zeroshot}.svg. Usage: python scripts/readme_charts.py"""
import json
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 11, "axes.spines.top": False, "axes.spines.right": False,
                     "svg.fonttype": "none", "axes.edgecolor": "#8a94a6", "axes.labelcolor": "#2b3340", "xtick.color": "#4a5568", "ytick.color": "#4a5568"})
C = {"hb": "#197295", "rl3": "#e65638", "pt2": "#00a892", "more_shots": "#3b6fd8", "sci": "#506183"}
L = {"hb": "Heat-bath CI", "rl3": "RitzRL rl3 (learned)", "pt2": "PT2 (full screening)", "more_shots": "Plain SQD", "sci": "Classical SCI"}
NOISE = "0.05"
runs = json.load(open("docs/data/bench.json"))["runs"]
OUT = "docs/assets/readme/"


def n_strings(b):
    k0, r, p = map(int, b.split(","))
    return k0 + r * p


def mean(rows):
    v = [x["err"] for x in rows if x]
    return float(np.mean(v)) if v else None


n2 = sorted([r for r in runs if r["mol"] == "N2" and NOISE in r["data"]], key=lambda r: n_strings(r["budget"]))

# 1. error vs budget
fig, ax = plt.subplots(figsize=(7.2, 4.0))
xs = [n_strings(r["budget"]) for r in n2]
for m in ("more_shots", "hb", "rl3", "pt2"):
    ys = [mean(r["data"][NOISE].get(m, [])) for r in n2]
    ax.plot(xs, ys, "o-", color=C[m], label=L[m], lw=2.2, ms=6)
ax.axhline(1.6, color="#08795b", lw=1, ls="--"); ax.text(xs[-1], 1.75, "chemical accuracy 1.6 mHa", ha="right", color="#08795b", fontsize=9)
ax.set_xticks(xs); ax.set_xlabel("strings kept per spin"); ax.set_ylabel("mean error vs exact FCI (mHa)")
ax.set_title("N$_2$ held-out bonds, 5% readout noise, 5 seeds", fontsize=11, loc="left")
ax.legend(frameon=False, fontsize=9); fig.tight_layout(); fig.savefig(OUT + "budget.svg"); plt.close(fig)

# 2. error vs screening work
fig, ax = plt.subplots(figsize=(7.2, 4.0))
for m in ("hb", "rl3", "pt2"):
    pts = [(mean_lk, mean(r["data"][NOISE][m])) for r in n2 for mean_lk in [np.mean([x["lookups"] for x in r["data"][NOISE][m] if x])]]
    ax.plot([p[0] for p in pts], [p[1] for p in pts], "o-", color=C[m], label=L[m], lw=2.2, ms=6)
    for (x, y), r in zip(pts, n2):
        if m == "pt2":
            ax.annotate(str(n_strings(r["budget"])), (x, y), textcoords="offset points", xytext=(6, 4), fontsize=8, color="#4a5568")
ax.set_xscale("log"); ax.set_xlabel("determinants screened per run (log scale)"); ax.set_ylabel("mean error vs FCI (mHa)")
ax.set_title("Heat-bath lands within 1.5 mHa of PT2 at 2.5% of its screening work", fontsize=11, loc="left")
ax.legend(frameon=False, fontsize=9); fig.tight_layout(); fig.savefig(OUT + "cost.svg"); plt.close(fig)

# 3. zero-shot torsions
zs = [r for r in runs if r["mol"] in ("C2H4", "FORMAMIDE") and NOISE in r["data"]]
fig, axes = plt.subplots(1, len(zs), figsize=(7.2, 3.4), sharey=False)
for ax, r in zip(np.atleast_1d(axes), zs):
    rs = r["rs"]; w = 0.26; x = np.arange(len(rs))
    for k, m in enumerate(("hb", "rl3", "pt2")):
        ax.bar(x + (k - 1) * w, [v["err"] if v else 0 for v in r["data"][NOISE][m]], w, color=C[m], label=L[m])
    ax.set_xticks(x); ax.set_xticklabels([f"{int(a)}°" for a in rs])
    ax.set_title(("Ethylene C=C twist" if r["mol"] == "C2H4" else "Formamide C–N twist") + ", zero-shot", fontsize=10, loc="left")
    ax.set_ylabel("error vs FCI (mHa)")
np.atleast_1d(axes)[0].legend(frameon=False, fontsize=8)
fig.tight_layout(); fig.savefig(OUT + "zeroshot.svg"); plt.close(fig)
print("wrote", OUT, "budget.svg cost.svg zeroshot.svg")
