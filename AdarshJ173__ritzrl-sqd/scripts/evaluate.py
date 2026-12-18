"""Pre-registered transfer test on held-out bond lengths (see PREREGISTRATION.md)."""
import os, sys, json, argparse
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np
import torch
from ritzrl.methods import grow, load, classical_sci
from ritzrl.generator import Generator

HELD_OUT = [1.15, 1.45, 1.75, 2.05, 2.4]
TRAIN = [1.0, 1.3, 1.6, 1.9, 2.2]
NOISE = [0.02, 0.05]
SEEDS = [0, 1, 2]
MODELS = {}

def job(args):
    r, p, seed, method, ckpt = args
    model = None
    if ckpt:
        if ckpt not in MODELS:
            m = Generator(); m.load_state_dict(torch.load(ckpt)); m.eval(); MODELS[ckpt] = m
        model = MODELS[ckpt]
    if method == "sci":  # classical selected CI from HF, no quantum samples (same for every p, seed)
        space, traj = classical_sci("N2", r, 80)
    else:
        space, traj = grow("N2", r, p, seed, "ritzrl" if ckpt else method, model=model)
    return dict(r=r, p=p, seed=seed, method=method, e_fci=space.e_fci,
                traj=[(n, e, (e - space.e_fci) * 1000) for n, e in traj])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", nargs="*", default=[], help="name=path")
    ap.add_argument("--rs", default="heldout")
    ap.add_argument("--out", default="results/eval_heldout.json")
    ap.add_argument("--baselines", type=int, default=1)
    ap.add_argument("--noise", default="0.02,0.05")
    ap.add_argument("--methods", default="more_shots,random,heuristic,pt2,sci")
    a = ap.parse_args()
    global NOISE
    NOISE = [float(x) for x in a.noise.split(",")]
    rs = HELD_OUT if a.rs == "heldout" else TRAIN if a.rs == "train" else sorted(HELD_OUT + TRAIN) if a.rs == "all" else [float(x) for x in a.rs.split(",")]
    jobs = []
    for r in rs:
        for p in NOISE:
            for s in SEEDS:
                if a.baselines:
                    for m in a.methods.split(","):
                        jobs.append((r, p, s, m, None))
                for spec in a.models:
                    name, path = spec.split("=")
                    jobs.append((r, p, s, name, path))
    with Pool(4) as pool:
        res = pool.map(job, jobs)
    json.dump(res, open(a.out, "w"), indent=1)
    # summary: mean final error per (r, p, method)
    import collections
    tab = collections.defaultdict(list)
    for x in res:
        tab[(x["r"], x["p"], x["method"])].append(x["traj"][-1][2])
    methods = sorted({x["method"] for x in res})
    for p in NOISE:
        print(f"\nnoise {p}: final error (mHa), mean of {len(SEEDS)} seeds, 80 strings")
        print("r     " + " ".join(f"{m:>12}" for m in methods))
        for r in rs:
            print(f"{r:<5} " + " ".join(f"{np.mean(tab[(r,p,m)]):12.2f}" for m in methods))

if __name__ == "__main__":
    main()
