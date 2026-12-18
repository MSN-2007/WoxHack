"""Summary statistics for a run_matrix.py results file.

Per (method, bond length, noise): mean, sd, median, IQR, bootstrap 95% CI of the mean,
chemical-accuracy hit rate. Paired comparisons (method vs reference, matched on r, p, seed):
Wilcoxon signed-rank on per-seed differences, Cliff's delta, and a sign test over geometries.

  python scripts/stats.py results/matrix_n2.json --held 1.15,1.45,1.75,2.05,2.4 --out results/stats_n2.json
"""
import json, argparse, itertools
import numpy as np
from scipy import stats

CHEM_ACC = 1.594  # mHa, 1 kcal/mol


def boot_ci(x, n=5000, seed=0):
    x = np.asarray(x, float)
    if len(x) < 2:
        return [float(x.mean())] * 2
    rng = np.random.default_rng(seed)
    m = rng.choice(x, (n, len(x))).mean(1)
    return [float(np.percentile(m, 2.5)), float(np.percentile(m, 97.5))]


def describe(x):
    x = np.asarray(x, float)
    q1, med, q3 = np.percentile(x, [25, 50, 75])
    return dict(n=len(x), mean=float(x.mean()), sd=float(x.std(ddof=1)) if len(x) > 1 else 0.0,
                median=float(med), q1=float(q1), q3=float(q3), ci95=boot_ci(x),
                hit=float((x <= CHEM_ACC).mean()))


def cliffs_delta(a, b):
    a, b = np.asarray(a), np.asarray(b)
    gt = (a[:, None] > b[None]).sum(); lt = (a[:, None] < b[None]).sum()
    return float((gt - lt) / (len(a) * len(b)))


def final_err(rec):
    return rec["traj"][-1][2]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("path"); ap.add_argument("--held", default=""); ap.add_argument("--out", required=True)
    ap.add_argument("--ref", default="pt2,sci")
    a = ap.parse_args()
    d = json.load(open(a.path))
    recs = [r for r in d["records"] if "error" not in r]
    failed = [r for r in d["records"] if "error" in r]
    held = {float(x) for x in a.held.split(",") if x}
    noise_free = {"sci", "pt2_diag", "pt2_random"}
    noises = sorted({r["p"] for r in recs if r["p"] is not None})
    methods = sorted({r["method"] for r in recs})
    rs = sorted({r["r"] for r in recs})

    def errs(m, r, p):
        pp = None if m in noise_free else p
        return {x["seed"]: final_err(x) for x in recs if x["method"] == m and x["r"] == r and x["p"] == pp}

    table = {m: {str(p): {str(r): describe(list(errs(m, r, p).values())) for r in rs if errs(m, r, p)}
                 for p in noises} for m in methods}

    comps = {}
    for m, ref in itertools.product(methods, a.ref.split(",")):
        if m == ref or ref not in methods:
            continue
        for p in noises:
            per_r, diffs = {}, []
            for r in rs:
                e_m, e_ref = errs(m, r, p), errs(ref, r, p)
                if not e_m or not e_ref:
                    continue
                # a deterministic reference (one value) is compared with every seed of m
                pairs = [(e_m[s], e_ref[s] if s in e_ref else next(iter(e_ref.values()))) for s in e_m]
                dm = np.array([x - y for x, y in pairs])
                per_r[str(r)] = dict(mean_diff=float(dm.mean()), wins=int((dm < 0).sum()), n=len(dm),
                                     cliffs=cliffs_delta([x for x, _ in pairs], [y for _, y in pairs]),
                                     held=r in held)
                diffs.append((r, float(dm.mean())))  # pre-registered: lower MEAN error per geometry
            sub = [dv for r, dv in diffs if not held or r in held]
            allpairs = [dv for _, dv in diffs]
            w = stats.wilcoxon(allpairs).pvalue if len(allpairs) > 5 and any(allpairs) else None
            k = sum(dv < 0 for dv in sub)
            comps[f"{m}_vs_{ref}@{p}"] = dict(
                per_r=per_r, geoms_better=k, geoms=len(sub),
                sign_p=float(stats.binomtest(k, len(sub), 0.5, alternative="greater").pvalue) if sub else None,
                wilcoxon_p_all_geoms=None if w is None else float(w))
    out = dict(source=a.path, chem_acc_mha=CHEM_ACC, rs=rs, noise=noises, methods=methods,
               held=sorted(held), n_records=len(recs), n_failed=len(failed),
               failed=[{k: f[k] for k in ("r", "p", "seed", "method", "error")} for f in failed[:20]],
               table=table, comparisons=comps, refs=d.get("refs"))
    json.dump(out, open(a.out, "w"), indent=1)
    print(f"{len(recs)} records, {len(failed)} failed -> {a.out}")


if __name__ == "__main__":
    main()
