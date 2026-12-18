"""Bake the Amendment 3 results into docs/data/bench.json for /benchmarks/.

Inputs are run_matrix.py files, or slim readbacks of them (scripts/slim_decode.py), whose cost
is the per-method mean over the file. For every file and method:
seed-mean final error per geometry (mHa), its standard error, the final string count,
and mean screening cost per run (matrix-element lookups or determinants screened, and
selection wall-clock seconds). Nothing is interpolated; missing values are null."""
import json, glob, argparse, os
import numpy as np

LABELS = {"hb": "Heat-bath CI (equal cost)", "rl3": "RitzRL rl3 (PT2-free, learned)", "pt2": "PT2 acquisition (full screening)",
          "sci": "Classical selected CI", "more_shots": "Plain SQD"}


def summarise(path):
    d = json.load(open(path))
    recs = [x for x in d["records"] if "error" not in x]
    rs = sorted({x["r"] for x in recs}); ps = sorted({x["p"] for x in recs if x["p"] is not None})
    ms = [m for m in LABELS if any(x["method"] == m for x in recs)]
    out = dict(file=os.path.basename(path), mol=recs[0]["mol"], budget=d.get("budget"), rs=rs, noise=ps, methods=ms, n_failed=len(d["records"]) - len(recs),
               refs={str(x["r"]): x for x in d.get("refs", [])}, data={})
    for p in ps:
        P = str(p); out["data"][P] = {}
        for m in ms:
            rows = []
            for r in rs:
                xs = [x for x in recs if x["method"] == m and x["r"] == r and (x["p"] == p or x["p"] is None)]
                if not xs:
                    rows.append(None); continue
                e = np.array([x["traj"][-1][2] for x in xs])
                if all("sec" in x for x in xs):  # full file: per-run cost
                    c = [x.get("cost") or {} for x in xs]
                    sec = float(np.mean([x["sec"] for x in xs]))
                    lk = float(np.mean([y.get("lookups", 0) for y in c])); ss = float(np.mean([y.get("select_sec", 0) for y in c]))
                else:  # slim readback: method-level cost means over the whole file
                    cm = d.get("cost_means", {}).get(m)
                    sec, lk, ss = (cm["sec"], cm["lookups"], cm["select_sec"]) if cm else (None, None, None)
                n_tr = min(len(x["traj"]) for x in xs)
                if n_tr > 1:
                    traj = [[int(xs[0]["traj"][i][0]), float(np.mean([x["traj"][i][2] for x in xs]))] for i in range(n_tr)]
                else:
                    g = [t for t in d.get("mean_traj", []) if t["method"] == m and t["r"] == r and t["p"] in (p, None)]
                    traj = [[int(a), float(b)] for a, b in g[0]["traj"]] if g else None
                rows.append(dict(err=float(e.mean()), se=float(e.std(ddof=1) / np.sqrt(len(e))) if len(e) > 1 else 0.0, n=len(e),
                                 strings=int(xs[0]["traj"][-1][0]), sec=sec, lookups=lk, select_sec=ss, traj=traj))
            out["data"][P][m] = rows
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--files", default="results/a3_*.json,results/zs_*.json")
    ap.add_argument("--out", default="docs/data/bench.json")
    a = ap.parse_args()
    files = sorted({f for g in a.files.split(",") for f in glob.glob(g)})
    json.dump(dict(labels=LABELS, runs=[summarise(f) for f in files]), open(a.out, "w"), separators=(",", ":"))
    print("wrote", a.out, files)


if __name__ == "__main__":
    main()
