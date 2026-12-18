"""Phase 5 paper figures from results/v5/metrics/confirm_summary.json (no other input).

usage: python scripts/paper_fig_phase5.py OUTDIR
"""
import json
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.ticker
import numpy as np

C = dict(pt="#0072B2", hb="#E69F00", rl="#CC3311", gr="#777777", ok="#009E73")
plt.rcParams.update({"font.size": 7.5, "font.family": "serif", "axes.spines.top": False,
                     "axes.spines.right": False, "pdf.fonttype": 42})
d = json.load(open("results/v5/metrics/confirm_summary.json"))
out = sys.argv[1]


def geos(mol):
    return [g for g in d["geometries"] if g["mol"] in mol]


def mean_over(gs, m, B, k):
    return float(np.mean([g["m"][m][B][k] for g in gs]))


# Figure A: N2 per bond at 80 and 240 strings
n2 = geos(["N2"])
rs = [g["r"] for g in n2]
fig, axs = plt.subplots(1, 2, figsize=(3.5, 1.75))
series = [("pt2", "PT2 growth", C["pt"], "o"), ("hb+asci", "HB + ASCI", C["hb"], "s"),
          ("control+hb+asci", "HB + ASCI, 20k shots, no rotation", C["gr"], "x"),
          ("natorb+pt2", "Natural orbitals + PT2", C["rl"], "^"),
          ("natorb+hb+asci", "Natural orbitals + HB + ASCI", C["ok"], "D")]
for ax, B in zip(axs, ["80", "240"]):
    for m, lab, col, mk in series:
        if B not in n2[0]["m"][m]:
            continue
        y = np.array([g["m"][m][B][0] for g in n2])
        lo = y - np.array([g["m"][m][B][1] for g in n2])
        hi = np.array([g["m"][m][B][2] for g in n2]) - y
        ax.errorbar(rs, y, yerr=[lo, hi], color=col, marker=mk, ms=3, lw=0.9, capsize=1.5,
                    label=lab, mfc="none" if mk == "x" else col)
    ax.set_title(f"{B} strings", fontsize=7.5)
    ax.set_xlabel("N$_2$ bond (Å)")
    ax.set_xticks(rs)
    ax.set_xticklabels([f"{r:g}" for r in rs], fontsize=5.5, rotation=60)
axs[0].set_ylabel("error (mHa)")
axs[1].axhline(1.594, color=C["gr"], lw=0.6, ls=":")
axs[1].text(rs[0], 1.72, "1.6 mHa", fontsize=6, color=C["gr"])
h, l = axs[1].get_legend_handles_labels()
fig.legend(h, l, loc="lower center", ncol=2, fontsize=6, frameon=False, bbox_to_anchor=(0.5, -0.14))
fig.tight_layout(rect=(0, 0.13, 1, 1))
fig.savefig(f"{out}/phase5_n2.pdf", bbox_inches="tight")

# Figure B: error vs lookups (N2 mean), all budgets
fig, ax = plt.subplots(figsize=(3.5, 2.1))
for m, lab, col, mk in [("pt2", "PT2 growth", C["pt"], "o"), ("hb", "heat-bath growth", C["hb"], "s"),
                        ("natorb+hb", "Natural orbitals + HB", C["rl"], "^"),
                        ("natorb+hb+asci", "Natural orbitals + HB + ASCI", C["ok"], "D")]:
    bs = [B for B in ["80", "160", "240"] if B in n2[0]["m"][m]]
    x = [mean_over(n2, m, B, 3) for B in bs]
    y = [mean_over(n2, m, B, 0) for B in bs]
    ax.plot(x, y, marker=mk, color=col, lw=0.9, ms=3.5, label=lab)
    for xi, yi, B in zip(x, y, bs):
        ax.annotate(B, (xi, yi), textcoords="offset points", xytext=(3, 2), fontsize=5.5, color=col)
ax.set_xscale("log")
ax.set_yscale("log")
ax.set_yticks([1, 2, 5, 10])
ax.yaxis.set_major_formatter(matplotlib.ticker.ScalarFormatter())
ax.yaxis.set_minor_formatter(matplotlib.ticker.NullFormatter())
ax.set_xlabel("screening lookups per run (all stages charged)")
ax.set_ylabel("mean error (mHa)")
ax.legend(fontsize=6, frameon=False, loc="upper center", bbox_to_anchor=(0.5, -0.3), ncol=2)
fig.tight_layout()
fig.savefig(f"{out}/phase5_cost.pdf", bbox_inches="tight")
print("ok")
