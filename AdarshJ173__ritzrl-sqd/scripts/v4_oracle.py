"""Phase 4 oracle headroom at fixed subspace size, CPU only.

For each geometry (seed 0, 5% noise):
  weight_oracle   top-B strings by exact FCI marginal weight, no quantum start (a heuristic oracle,
                  not a proven optimum: FCI weight ranking is not the best fixed-size subspace)
  start_fill      the 40-string quantum start plus the B-40 heaviest outside strings by FCI weight
  pt2             PT2 growth from the same start (10 per round)
  swap            fixed-size swap refinement of the PT2 subspace: drop the m lightest strings,
                  add the m best PT2 candidates, keep the swap only if the energy goes down
At one budget it also runs the exact single-string oracle: the true variational drop of
adding each outside string alone, against which PT2 and the heat-bath pool are scored.

    python scripts/v4_oracle.py --rs 1.15,1.75,2.4 --exact-at 240 --out results/v4/raw/oracle.json
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool  # noqa: E402

import numpy as np  # noqa: E402

BUDGETS = (40, 80, 120, 160, 240, 320, 400)
_G = {}


def fci_weights(space):
    from pyscf import fci
    s = fci.direct_spin1.FCI(); s.conv_tol = 1e-10
    e0, v = s.kernel(space.h1, space.h2, space.norb, space.nelec, ecore=space.ecore)
    v = np.asarray(v)
    return float(e0), 0.5 * ((v ** 2).sum(1) + (v ** 2).sum(0))


def mha(space, e):
    return (e - space.e_fci) * 1000


def pt2_grow(space, strs, upto, per=10):
    from ritzrl.pt2 import solve, string_scores
    e, c, strs, _ = solve(space, strs)
    while len(strs) < upto:
        pool, sc, _ = string_scores(space, e, c, strs)
        e, c, strs, _ = solve(space, np.union1d(strs, pool[np.argsort(-sc)[:min(per, upto - len(strs))]]))
    return e, c, strs


def swap_refine(space, e, c, strs, m=10, iters=8, keep=None):
    """Fixed-size refinement. keep: strings that may not be dropped (none by default)."""
    from ritzrl.pt2 import solve, string_scores
    log, solves = [], 0
    for it in range(iters):
        w = 0.5 * ((c ** 2).sum(1) + (c ** 2).sum(0))
        movable = np.ones(len(strs), bool) if keep is None else ~np.isin(strs, keep)
        idx = np.where(movable)[0]
        drop = strs[idx[np.argsort(w[idx])[:m]]]
        pool, sc, _ = string_scores(space, e, c, strs)
        add = pool[np.argsort(-sc)[:m]]
        trial = np.union1d(np.setdiff1d(strs, drop), add)
        e2, c2, s2, _ = solve(space, trial); solves += 1
        log.append([it, m, round(mha(space, e2), 4), bool(e2 < e - 1e-12)])
        if e2 < e - 1e-12:
            e, c, strs = e2, c2, s2
        elif m > 1:
            m = max(1, m // 2)
        else:
            break
    return e, c, strs, log, solves


def _drop(s):
    from ritzrl.pt2 import solve
    space, strs, e = _G["space"], _G["strs"], _G["e"]
    return (e - solve(space, np.union1d(strs, [s]))[0]) * 1000


def _init(space, strs, e):
    _G.update(space=space, strs=strs, e=e)


def exact_single(space, e, c, strs, workers):
    """True variational drop of adding each outside string alone (mHa)."""
    from ritzrl.pt2 import string_scores
    from ritzrl.heatbath import hb_candidates
    pool, sc, _ = string_scores(space, e, c, strs)
    t = time.time()
    with Pool(workers, initializer=_init, initargs=(space, strs, e)) as P:
        drop = np.array(P.map(_drop, pool, chunksize=8))
    ex = np.argsort(-drop); pt = np.argsort(-sc)
    out = {"n_outside": int(len(pool)), "sec": round(time.time() - t, 1),
           "spearman": float(np.corrcoef(np.argsort(np.argsort(sc)), np.argsort(np.argsort(drop)))[0, 1])}
    for t_ in (10, 20, 50, 100):
        out[f"pt2_vs_exact_overlap@{t_}"] = len(set(ex[:t_]) & set(pt[:t_])) / t_
    for k in (8, 32, len(strs)):
        cand = hb_candidates(space, c, strs, k=k)[0]
        inpool = np.isin(pool, cand)
        name = f"hb{k if k != len(strs) else 'all'}"
        out[f"{name}_pool"] = int(inpool.sum())
        out[f"{name}_exact_drop_share"] = float(drop[inpool].sum() / drop.sum())
        for t_ in (10, 20, 50, 100):
            out[f"{name}_recall_exact@{t_}"] = float(inpool[ex[:t_]].mean())
    from ritzrl.pt2 import solve
    e_pt = solve(space, np.union1d(strs, pool[pt[:10]]))[0]
    e_ex = solve(space, np.union1d(strs, pool[ex[:10]]))[0]
    out["round_drop_pt2_top10_mha"] = (e - e_pt) * 1000
    out["round_drop_exact_top10_mha"] = (e - e_ex) * 1000
    return out


def hb_swap(space, e, c, strs, m=10, iters=8):
    """Fixed-size refinement using only heat-bath candidates and heat-bath scores (no PT2)."""
    from ritzrl.pt2 import solve
    from ritzrl.heatbath import hb_candidates
    log, look = [], 0
    for it in range(iters):
        w = 0.5 * ((c ** 2).sum(1) + (c ** 2).sum(0))
        drop = strs[np.argsort(w)[:m]]
        cand, score, _, cost = hb_candidates(space, c, strs, k=8)
        look += cost["lookups"]
        add = cand[np.argsort(-score)[:m]]
        e2, c2, s2, _ = solve(space, np.union1d(np.setdiff1d(strs, drop), add))
        log.append([it, m, round(mha(space, e2), 4), bool(e2 < e - 1e-12)])
        if e2 < e - 1e-12:
            e, c, strs = e2, c2, s2
        elif m > 1:
            m = max(1, m // 2)
        else:
            break
    return e, c, strs, log, look


def one(r, seed, p, exact_at, workers, mol="N2"):
    from ritzrl.methods import start
    from ritzrl.pt2 import solve, string_scores
    from ritzrl.heatbath import hb_candidates
    from ritzrl.sqd import all_strings
    space, _, s0, _, _ = start(mol, r, p, seed)
    e0, w = fci_weights(space)
    assert abs(e0 - space.e_fci) < 1e-7
    full = all_strings(space.norb, space.nelec[0])
    order = np.argsort(-w)
    s0set = set(s0.tolist())
    outside = [i for i in order if full[i] not in s0set]
    ep, cp, sp = solve(space, s0)[:3]
    eh, ch, sh = ep, cp, sp
    rows, ex = [], None
    for B in BUDGETS:
        while len(sp) < B:
            pool, sc, _ = string_scores(space, ep, cp, sp)
            ep, cp, sp, _ = solve(space, np.union1d(sp, pool[np.argsort(-sc)[:min(10, B - len(sp))]]))
        while len(sh) < B:
            cand, score, _, _ = hb_candidates(space, ch, sh, k=8)
            eh, ch, sh, _ = solve(space, np.union1d(sh, cand[np.argsort(-score)[:min(10, B - len(sh))]]))
        eo = solve(space, full[order[:B]])[0]
        ef = solve(space, np.union1d(s0, full[outside[:max(0, B - len(s0))]]))[0]
        es, _, _, slog, nsol = swap_refine(space, ep, cp, sp)
        ehs, _, _, hlog, hlook = hb_swap(space, eh, ch, sh)
        rows.append(dict(B=B, weight_oracle=mha(space, eo), start_fill=mha(space, ef), pt2=mha(space, ep),
                         swap=mha(space, es), swap_solves=nsol, swap_log=slog,
                         hb=mha(space, eh), hb_swap=mha(space, ehs), hb_swap_lookups=hlook, hb_swap_log=hlog))
        print(f"r={r} B={B}: oracle {rows[-1]['weight_oracle']:.2f} start+fill {rows[-1]['start_fill']:.2f} "
              f"pt2 {rows[-1]['pt2']:.2f} pt2+swap {rows[-1]['swap']:.2f} hb {rows[-1]['hb']:.2f} "
              f"hb+swap {rows[-1]['hb_swap']:.2f}", flush=True)
        if exact_at == B:
            ex = exact_single(space, ep, cp, sp, workers)
            print(f"r={r} exact@{B}: {json.dumps(ex)}", flush=True)
    return dict(mol=mol, r=r, seed=seed, p=p, e_fci=space.e_fci, rows=rows, exact=ex, exact_at=exact_at)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rs", default="1.15,1.75,2.4")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--p", type=float, default=0.05)
    ap.add_argument("--exact-at", type=int, default=240)
    ap.add_argument("--workers", type=int, default=os.cpu_count())
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    res = []
    for r in a.rs.split(","):
        res.append(one(float(r), a.seed, a.p, a.exact_at, a.workers))
        json.dump(dict(budgets=BUDGETS, records=res), open(a.out, "w"))


if __name__ == "__main__":
    main()
