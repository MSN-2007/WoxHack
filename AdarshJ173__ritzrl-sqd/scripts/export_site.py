"""Bake real results into docs/data/results.json for the static site.

Every number in the output comes from a file in results/ or from the exact
references stored in data/. Nothing is interpolated or invented: a missing
value is written as null and the site shows it as missing."""
import os, sys, json, glob, pickle, argparse
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
import numpy as np
from ritzrl.methods import load
from ritzrl.vqe import ansatz_energy, mixed_energy, noisy_vqe_energy

TRAIN = [1.0, 1.3, 1.6, 1.9, 2.2]
HELD = [1.15, 1.45, 1.75, 2.05, 2.4]
CHEM_ACC = 1.594  # mHa, 1 kcal/mol

LABELS = {
    "more_shots": "Plain SQD",
    "random": "Random strings",
    "heuristic": "Occupation heuristic",
    "ritzrl": "GRU generator (test 1)",
    "pt2": "PT2 acquisition",
    "sci": "Classical selected CI",
    "selector": "RitzRL selector",
    "mle": "Selector, likelihood only",
    "pt2_diag": "PT2, classical start",
    "pt2_random": "PT2, random start",
}
NOISE_FREE = {"sci", "pt2_diag", "pt2_random"}


def read_records(paths):
    """Accept evaluate.py lists and run_matrix.py {refs, records} files.
    Noise-free methods (p is None) are repeated at every noise level, since noise does not enter them."""
    recs, refs = [], {}
    for f in paths:
        d = json.load(open(f))
        if isinstance(d, dict):
            refs.update({x["r"]: x for x in d.get("refs", [])})
            d = d["records"]
        for x in d:
            if "error" in x:
                continue
            x["file"] = f
            recs.append(x)
    noise = sorted({x["p"] for x in recs if x["p"] is not None})
    out = []
    for x in recs:
        if x["p"] is None:
            out += [dict(x, p=p) for p in noise]
        else:
            out.append(x)
    return out, refs


def stats(v):
    v = np.asarray(v, float)
    if len(v) == 0:
        return None
    q1, med, q3 = np.percentile(v, [25, 50, 75])
    return dict(mean=float(v.mean()), sd=float(v.std(ddof=1)) if len(v) > 1 else 0.0,
                median=float(med), q1=float(q1), q3=float(q3), n=int(len(v)),
                hit=float(np.mean(v <= CHEM_ACC)), values=[float(x) for x in v])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--evals", default="results/eval_*.json", help="glob, or comma-separated globs")
    ap.add_argument("--supplement", default="", help="glob: files that only add methods missing from --evals (e.g. test 1 arms)")
    ap.add_argument("--out", default="docs/data/results.json")
    a = ap.parse_args()
    paths = sorted({f for g in a.evals.split(",") for f in glob.glob(g)})
    recs, refs = read_records(paths)
    if a.supplement:
        have = {x["method"] for x in recs}
        extra, _ = read_records(sorted(glob.glob(a.supplement)))
        recs += [x for x in extra if x["method"] not in have and x["p"] in {y["p"] for y in recs}]
    rs = sorted({x["r"] for x in recs})
    noise = sorted({x["p"] for x in recs})
    methods = [m for m in LABELS if any(x["method"] == m for x in recs)]
    spaces = {r: load("N2", r)["space"] for r in rs if os.path.exists(f"data/N2_{r:.3f}.pkl")}
    vq = {r: (ansatz_energy(s), mixed_energy(s)) for r, s in spaces.items()}

    def ref(r, k):
        if r in refs:
            return refs[r][k]
        return getattr(spaces[r], k) if r in spaces else None
    W = pickle.load(open("data/fci_weights_all.pkl", "rb")) if os.path.exists("data/fci_weights_all.pkl") else {}

    err, traj, start = {}, {}, {}
    for p in noise:
        P = str(p)
        err[P], traj[P], start[P] = {}, {}, []
        for m in methods:
            err[P][m] = []
            traj[P][m] = []
            for r in rs:
                xs = [x for x in recs if x["r"] == r and x["p"] == p and x["method"] == m]
                err[P][m].append(stats([x["traj"][-1][2] for x in xs]))
                if xs:
                    L = min(len(x["traj"]) for x in xs)
                    n = [xs[0]["traj"][i][0] for i in range(L)]
                    e = [float(np.mean([x["traj"][i][2] for x in xs])) for i in range(L)]
                    traj[P][m].append(dict(n=n, err=e))
                else:
                    traj[P][m].append(None)
        for r in rs:
            xs = [x for x in recs if x["r"] == r and x["p"] == p and x["method"] == "more_shots"]
            start[P].append(stats([x["traj"][0][2] for x in xs]))

    out = dict(
        molecule="N2", basis="cc-pVDZ", active="CAS(10e,12o)", n_det=627264, n_strings=792,
        rs=rs, train=[r in TRAIN for r in rs], held=[r in HELD for r in rs], noise=noise,
        chem_acc_mha=CHEM_ACC,
        exact=dict(hf=[ref(r, "e_hf") for r in rs], ccsd=[ref(r, "e_ccsd") for r in rs], fci=[ref(r, "e_fci") for r in rs]),
        hf_weight=[float(W[r]["hf_weight"]) if r in W else None for r in rs],
        vqe={str(p): [noisy_vqe_energy(vq[r][0], vq[r][1], p, 24) if r in vq else None for r in rs] for p in noise},
        methods=[dict(id=m, label=LABELS[m]) for m in methods],
        err=err, traj=traj, sqd_start=start,
        sources=sorted({x["file"] for x in recs}),
    )
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(out, open(a.out, "w"), separators=(",", ":"))
    print("wrote", a.out, "methods", methods, "rs", rs, "noise", noise)


if __name__ == "__main__":
    main()
