"""Run the full evaluation matrix on one machine with every core.

Builds any missing data (active space, exact FCI, CCSD, noisy LUCJ samples),
then runs every (bond length, noise, seed, method) job in a process pool and
writes one JSON record per job, the same format as scripts/evaluate.py.

Example (pod with 24 cores):
  python scripts/run_matrix.py --mol N2 --rs 0.9,1.0,...,3.0 --noise 0,0.005,0.01,0.02,0.03,0.05 \
      --seeds 0,1,2,3,4 --methods more_shots,pt2,pt2_diag,pt2_random,sci,selector \
      --selector results/selector_n2/model.pt --out results/matrix_n2.json
"""
import os, sys, json, time, pickle, argparse, base64, gzip
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np

SHOTS = 20000
SEL = {}


def build_one(args):
    mol, r, noise = args
    from ritzrl.chem import build
    from ritzrl.sqd import lucj_state, noisy_samples
    path = f"data/{mol}_{r:.3f}.pkl"
    d = pickle.load(open(path, "rb")) if os.path.exists(path) else None
    if d is None:
        a = build(mol, r)
        d = {"space": a, "samples": {}}
    missing = [p for p in noise if p not in d["samples"]]
    if missing:
        st = lucj_state(d["space"])
        for p in missing:
            d["samples"][p] = noisy_samples(d["space"], SHOTS, p, seed=int(r * 1000), state=st)
        pickle.dump(d, open(path, "wb"))
    s = d["space"]
    return dict(r=r, e_hf=s.e_hf, e_ccsd=s.e_ccsd, e_fci=s.e_fci)


def job(args):
    try:
        return _job(args)
    except Exception as e:  # one failed job must not kill the matrix
        mol, r, p, seed, method, _ = args
        return dict(mol=mol, r=r, p=p, seed=seed, method=method, error=repr(e))


def _job(args):
    mol, r, p, seed, method, ckpt = args
    import torch
    from ritzrl.methods import grow, classical_sci
    model = None
    if method == "selector":
        if ckpt not in SEL:
            from ritzrl.selector import Selector
            m = Selector(); m.load_state_dict(torch.load(ckpt)); m.eval(); SEL[ckpt] = m
        model = SEL[ckpt]
    if method == "rl3":
        if "rl3" not in SEL:
            from ritzrl.rl3 import Policy3
            m = Policy3(); m.load_state_dict(torch.load(os.environ.get("RL3_CKPT", "results/rl3_n2/model.pt"))); m.eval(); SEL["rl3"] = m
        model = SEL["rl3"]
    from ritzrl.rl3 import COST, reset_cost
    reset_cost()
    t = time.time()
    if method == "sci":
        from ritzrl.methods import K0, ROUNDS, PER_ROUND
        space, traj = classical_sci(mol, r, K0 + ROUNDS * PER_ROUND)
    else:
        space, traj = grow(mol, r, p, seed, method, model=model)
    return dict(mol=mol, r=r, p=p, seed=seed, method=method, e_fci=space.e_fci, sec=time.time() - t, cost=dict(COST),
                traj=[(n, e, (e - space.e_fci) * 1000) for n, e in traj])


def compact(d):
    """Small lossless-enough form for log readback: errors in units of 0.001 mHa (1e-6 Ha) as ints."""
    ms = sorted({x["method"] for x in d["records"]})
    rows, bad = [], []
    for x in d["records"]:
        if "error" in x:
            bad.append(x); continue
        rows.append([x["r"], x["p"], x["seed"], ms.index(x["method"]), round(x["sec"], 1),
                     [n for n, _, _ in x["traj"]], [round(e * 1000) for _, _, e in x["traj"]]])
    return dict(fmt="compact1: [r, p, seed, method_index, sec, n_per_round, err_per_round in 1e-3 mHa]",
                mol=d["records"][0]["mol"] if d["records"] else None, budget=d.get("budget"),
                refs=d["refs"], methods=ms, rows=rows, failed=bad)


def dump(path, tag):
    """Print a results file to stdout as gzip+base64 chunks (compact form), so it can be read back from container logs."""
    c = json.dumps(compact(json.load(open(path))), separators=(",", ":")).encode()
    raw = base64.b64encode(gzip.compress(c, 9)).decode()
    n = 3000
    parts = [raw[i:i + n] for i in range(0, len(raw), n)]
    for i, x in enumerate(parts):
        print(f"@@{tag} {i}/{len(parts)} {x}", flush=True)
    print(f"@@{tag} END {len(parts)}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mol", default="N2")
    ap.add_argument("--rs", required=True)
    ap.add_argument("--noise", default="0.0,0.02,0.05")
    ap.add_argument("--seeds", default="0,1,2")
    ap.add_argument("--methods", default="more_shots,pt2,sci")
    ap.add_argument("--selector", default="results/selector_n2/model.pt")
    ap.add_argument("--workers", type=int, default=os.cpu_count())
    ap.add_argument("--out", required=True)
    ap.add_argument("--budget", default="40,4,10", help="k0,rounds,per_round: start strings, rounds, strings per round")
    ap.add_argument("--dump", default="", help="tag: also print the output file as chunks for log readback")
    a = ap.parse_args()
    os.environ["RITZRL_BUDGET"] = a.budget  # read by ritzrl.methods when the workers import it
    rs = [float(x) for x in a.rs.split(",")]
    noise = [float(x) for x in a.noise.split(",")]
    seeds = [int(x) for x in a.seeds.split(",")]
    methods = a.methods.split(",")
    os.makedirs("data", exist_ok=True)
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    t0 = time.time()
    with Pool(a.workers) as pool:
        refs = pool.map(build_one, [(a.mol, r, noise) for r in rs], chunksize=1)
        print(f"data ready for {len(rs)} geometries in {time.time()-t0:.0f}s", flush=True)
        for x in refs:
            print("ref", json.dumps(x), flush=True)
        jobs = []
        for r in rs:
            for m in methods:
                if m == "sci":  # deterministic, no samples
                    jobs.append((a.mol, r, None, 0, m, None))
                    continue
                if m in ("pt2_random", "pt2_diag"):  # classical start: noise does not enter
                    for s in (seeds if m == "pt2_random" else seeds[:1]):
                        jobs.append((a.mol, r, None, s, m, None))
                    continue
                for p in noise:
                    for s in seeds:
                        jobs.append((a.mol, r, p, s, m, a.selector))
        jobs.sort(key=lambda j: -j[1])  # stretched geometries are slowest: start them first
        res = []
        for i, x in enumerate(pool.imap_unordered(job, jobs, chunksize=1)):
            res.append(x)
            if (i + 1) % 50 == 0 or i + 1 == len(jobs):
                print(f"{i+1}/{len(jobs)} jobs, {time.time()-t0:.0f}s", flush=True)
                json.dump(dict(refs=refs, records=res), open(a.out, "w"))
    json.dump(dict(refs=refs, records=res, budget=a.budget), open(a.out, "w"))
    print(f"done: {len(res)} records in {time.time()-t0:.0f}s -> {a.out}", flush=True)
    if a.dump:
        dump(a.out, a.dump)


if __name__ == "__main__":
    main()
