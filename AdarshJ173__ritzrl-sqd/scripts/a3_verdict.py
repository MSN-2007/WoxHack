"""Print Amendment 3 numbers for a run_matrix file: per held bond, seed-mean final error (mHa)
for each method, mean selection seconds and lookups, and the pre-registered criterion
(rl3 beats hb by >= 0.1 mHa on >= 4/5 bonds AND within 0.5 mHa of pt2 on >= 4/5, at 5% noise)."""
import json, sys
from collections import defaultdict
import numpy as np

d = json.load(open(sys.argv[1]))
g = defaultdict(list); cost = defaultdict(list)
for x in d["records"]:
    if "error" in x:
        print("FAILED", x["method"], x["r"], x["p"], x["seed"], x["error"]); continue
    g[(x["method"], x["r"], x["p"])].append(x["traj"][-1][2])
    c = x.get("cost") or {}
    cost[x["method"]].append((x.get("sec", 0), c.get("lookups", 0), c.get("select_sec", 0)))
ms = sorted({k[0] for k in g}); rs = sorted({k[1] for k in g}); ps = sorted({k[2] for k in g}, key=lambda p: (p is None, p or 0))  # sci is noise-free: p None
for p in ps:
    print(f"@@A3 {sys.argv[1]} noise={p} " + " | ".join(
        f"r={r} " + " ".join(f"{m}={np.mean(g[(m, r, p)]):.3f}" for m in ms if (m, r, p) in g) for r in rs), flush=True)
for m in ms:
    a = np.array(cost[m]); print(f"@@A3COST {m} sec={a[:,0].mean():.2f} lookups={a[:,1].mean():.0f} select_sec={a[:,2].mean():.3f}", flush=True)
if {"rl3", "hb", "pt2"} <= set(ms) and 0.05 in ps:
    beat = sum(np.mean(g[("hb", r, 0.05)]) - np.mean(g[("rl3", r, 0.05)]) >= 0.1 for r in rs)
    near = sum(np.mean(g[("rl3", r, 0.05)]) - np.mean(g[("pt2", r, 0.05)]) <= 0.5 for r in rs)
    print(f"@@A3VERDICT beats_hb {beat}/{len(rs)} within_pt2 {near}/{len(rs)} -> "
          f"{'PASS' if beat >= 4 and near >= 4 and len(rs) == 5 else 'FAIL or not the pre-registered set'}", flush=True)
