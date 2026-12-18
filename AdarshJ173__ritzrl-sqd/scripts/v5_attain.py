"""Phase 5 Track C (development only): is a better fixed-size string set reachable than PT2 growth?

Grow by PT2 (10 strings per round) to an over-size K_over, then prune back to the target B by
repeatedly dropping the d lightest strings (marginal weight) and re-solving (warm start), then a
PT2 swap polish. Compared with plain PT2 growth to B on the same start. Not a production method:
it spends more than PT2 growth, and reports how much.

python scripts/v5_attain.py --rs 1.15,2.4 --seeds 0 --targets 80,240 --overs 1.5,2 --out x.json
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
PER = 10


def job(args):
    mol, r, p, seed, B, over = args
    from ritzrl.methods import start
    from ritzrl.pt2 import string_scores
    from ritzrl.v4.refinement import Ledger, solve, swap, weights
    t0 = time.time()
    space, _, strs, _, _ = start(mol, r, p, seed)
    led = Ledger()
    e, c, strs = solve(space, strs, ledger=led)
    K = int(round(B * over))
    traj = {}
    while len(strs) < K:
        pool, sc, _ = string_scores(space, e, c, strs)
        led.lookups += (len(pool) + len(strs)) ** 2
        new = np.concatenate([strs, pool[np.argsort(-sc)[:PER]]])
        e, c, strs = solve(space, new, prev=(strs, c), ledger=led)
        if len(strs) == B:
            traj["pt2"] = (e - space.e_fci) * 1000
    traj[f"pt2@{K}"] = (e - space.e_fci) * 1000
    while len(strs) > B:
        d = min(PER, len(strs) - B)
        keep = np.sort(strs[np.argsort(-weights(c))[:len(strs) - d]])
        e, c, strs = solve(space, keep, prev=(strs, c), ledger=led)
    traj["prune"] = (e - space.e_fci) * 1000
    e, c, strs, _ = swap(space, e, c, strs, rank="pt2", ledger=led)
    traj["prune+swap"] = (e - space.e_fci) * 1000
    return dict(mol=mol, r=r, seed=seed, B=B, over=over, K=K, err=traj, lookups=led.lookups,
                solves=led.solves, sec=time.time() - t0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mol", default="N2")
    ap.add_argument("--p", type=float, default=0.05)
    ap.add_argument("--rs", default="1.15,1.45,1.75,2.05,2.4")
    ap.add_argument("--seeds", default="0")
    ap.add_argument("--targets", default="80,240")
    ap.add_argument("--overs", default="1.5,2")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    jobs = [(a.mol, float(r), a.p, int(s), int(B), float(o)) for B in a.targets.split(",")
            for o in a.overs.split(",") for r in a.rs.split(",") for s in a.seeds.split(",")]
    out = []
    with ProcessPoolExecutor(a.workers) as ex:
        for i, res in enumerate(ex.map(job, jobs), 1):
            out.append(res)
            print(f"{i}/{len(jobs)} r={res['r']} s={res['seed']} B={res['B']} K={res['K']} "
                  + " ".join(f"{k}={v:.2f}" for k, v in res["err"].items()) + f" {res['sec']:.0f}s", flush=True)
            Path(a.out).write_text(json.dumps(out))


if __name__ == "__main__":
    main()
