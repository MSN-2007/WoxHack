"""Phase 4 diagnostics, CPU only: where does heat-bath / rl3 lose to PT2?

Grows subspaces from the same noisy quantum start to 400 strings (10 per round) with:
  pt2          exhaustive Epstein-Nesbet ranking over every outside string
  hb           heat-bath score over candidates from the top-8 parents (the v3 baseline)
  pt2_in_hb8   PT2 ranking restricted to the top-8-parent heat-bath pool
  pt2_in_hb32  PT2 ranking restricted to a top-32-parent pool
  pt2_in_hbK   PT2 ranking restricted to a pool built from every string in the subspace
  pt2_trunc64  Arch B probe: Epstein-Nesbet string score with the wavefunction cut to its 64
               largest determinants, ranked inside the top-8 heat-bath pool
  hb_en        Arch B probe: heat-bath score squared over the Epstein-Nesbet gap of |x,x>, top-8 pool
  hb_sum_en    Arch B probe: sum over parents of squared heat-bath terms over the same gap, top-8 pool
so the loss of hb against pt2 splits into
  candidate-generation loss = pt2_in_hb8 - pt2   (what the top-8 pool cannot offer)
  ranking loss              = hb - pt2_in_hb8    (heat-bath score vs PT2 score inside the pool)
At every checkpoint of the pt2 run it also records recall of the PT2 top-k by each pool.

    python scripts/v4_diagnostics.py grow --rs 1.15,1.75,2.4 --seeds 0,1,2 --out results/v4/raw/grow.json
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

CHECK = (40, 80, 120, 160, 240, 320, 400)
PER = 10


def pool_of(space, c, strs, k):
    from ritzrl.heatbath import hb_candidates
    cand, score, _, cost = hb_candidates(space, c, strs, k=k)
    return cand, score, cost["lookups"]


def recall_row(space, e, c, strs):
    """Recall of the exhaustive PT2 ranking by heat-bath pools of growing parent count."""
    from ritzrl.pt2 import string_scores
    pool, sc, _ = string_scores(space, e, c, strs)
    order = np.argsort(-sc)
    tot = sc.sum()
    out = {"n_outside": int(len(pool)), "pt2_total_mha": float(tot)}
    for k in (8, 16, 32, len(strs)):
        cand, _, look = pool_of(space, c, strs, k)
        inpool = np.isin(pool, cand)
        row = {"pool": int(len(cand)), "lookups": int(look),
               "energy_share": float(sc[inpool].sum() / tot)}
        for t in (10, 20, 50, 100):
            row[f"recall@{t}"] = float(inpool[order[:t]].mean())
        out[f"k{k if k != len(strs) else 'all'}"] = row
    return out


def grow(args):
    mol, r, p, seed, method, kmax = args
    from ritzrl.methods import start
    from ritzrl.pt2 import solve, string_scores
    t0 = time.time()
    space, _, strs, _, _ = start(mol, r, p, seed)
    e, c, strs, _ = solve(space, strs)
    hist, recall, lookups = [], {}, 0
    while True:
        n = len(strs)
        if n in CHECK:
            hist.append([n, e, (e - space.e_fci) * 1000, lookups])
            if method == "pt2" and n in (80, 160, 240, 400):
                recall[n] = recall_row(space, e, c, strs)
        if n >= kmax:
            break
        if method == "pt2":
            pool, sc, _ = string_scores(space, e, c, strs)
            lookups += (len(pool) + n) ** 2
            new = pool[np.argsort(-sc)[:PER]]
        elif method == "hb":
            cand, score, look = pool_of(space, c, strs, 8)
            lookups += look
            new = cand[np.argsort(-score)[:PER]]
        elif method.split("_")[0] in ("sgn", "inc", "sgnnum", "incnum"):
            # Track A (Phase 5): partial H*psi over the P largest determinants, ranked in the top-8 pool.
            # sgn: (sum_J H_IJ c_J)^2 / gap; inc: sum_J (H_IJ c_J)^2 / gap; *num: numerator only.
            # Both summed over the determinants a new string x adds, (x,t), (t,x), (x,x).
            from math import comb
            from pyscf.fci import cistring, direct_spin1
            from ritzrl.pt2 import _ham
            from ritzrl.sqd import all_strings
            kind, P = method.split("_")[0], int(method.split("_")[1])
            cand, _, look = pool_of(space, c, strs, 8)
            h2e, hd = _ham(space)
            full = all_strings(space.norb, space.nelec[0]); nfull = len(full)
            addr = cistring.strs2addr(space.norb, space.nelec[0], strs)
            flat = np.argsort(-np.abs(c).ravel())[:min(P, c.size)]
            ia, ib = np.unravel_index(flat, c.shape)
            if kind.startswith("sgn"):
                C = np.zeros((nfull, nfull)); C[addr[ia], addr[ib]] = c[ia, ib]
                num = direct_spin1.contract_2e(h2e, C, space.norb, space.nelec).reshape(nfull, nfull) ** 2
            else:
                num = np.zeros((nfull, nfull))
                for a_, b_ in zip(ia, ib):
                    C = np.zeros((nfull, nfull)); C[addr[a_], addr[b_]] = c[a_, b_]
                    num += direct_spin1.contract_2e(h2e, C, space.norb, space.nelec).reshape(nfull, nfull) ** 2
            cad = cistring.strs2addr(space.norb, space.nelec[0], cand)
            # a gap is needed only where the numerator is nonzero; each costs 2 n_el from its parent's diagonal
            ngap = int((num[np.ix_(cad, addr)] != 0).sum() + (num[np.ix_(addr, cad)] != 0).sum() + (num[cad, cad] != 0).sum())
            if kind in ("sgn", "inc"):
                num = num / np.maximum(hd - (e - space.ecore), 1e-6)
            sc = num[np.ix_(cad, addr)].sum(1) + num[np.ix_(addr, cad)].sum(0) + num[cad, cad]
            no = space.nelec[0]; nv = space.norb - no
            ns, nd = no * nv, comb(no, 2) * comb(nv, 2)
            # kept dets charged all connections; incremental diagonal 2*n_el per (x,t) determinant
            lookups += look + len(flat) * (2 * ns + 2 * nd + ns * ns) + (ngap * 2 * no if kind in ("sgn", "inc") else 0)
            new = cand[np.argsort(-sc)[:PER]]
        elif method.startswith("pt2_trunc"):
            from math import comb
            P = int(method[len("pt2_trunc"):])
            cand, _, look = pool_of(space, c, strs, 8)
            ct = c.copy()
            if ct.size > P:
                thr = np.sort(np.abs(ct).ravel())[-P]
                ct[np.abs(ct) < thr] = 0.0
            pool, sc, _ = string_scores(space, e, ct, strs)
            keep = np.isin(pool, cand)
            pool, sc = pool[keep], sc[keep]
            no = space.nelec[0]; nv = space.norb - no
            ns, nd = no * nv, comb(no, 2) * comb(nv, 2)
            # each kept determinant connects to 2 ns + 2 nd + ns^2 determinants (one integral each)
            lookups += look + int((ct != 0).sum()) * (2 * ns + 2 * nd + ns * ns) + len(cand) * space.norb ** 2
            new = pool[np.argsort(-sc)[:PER]]
        elif method in ("hb_en", "hb_sum_en"):
            from ritzrl.heatbath import diag_energy, hb_candidates
            cand, score, ex, cost = hb_candidates(space, c, strs, k=8)
            gap = np.maximum(diag_energy(space, cand) - (e - space.ecore), 1e-6)
            num = score ** 2 if method == "hb_en" else ex["ssq"]
            lookups += cost["lookups"] + len(cand) * space.norb ** 2
            new = cand[np.argsort(-(num / gap))[:PER]]
        else:  # pt2 ranking restricted to a heat-bath pool
            k = {"pt2_in_hb8": 8, "pt2_in_hb32": 32, "pt2_in_hbK": n}[method]
            cand, _, look = pool_of(space, c, strs, k)
            pool, sc, _ = string_scores(space, e, c, strs)
            keep = np.isin(pool, cand)
            pool, sc = pool[keep], sc[keep]
            lookups += look
            new = pool[np.argsort(-sc)[:PER]]
        e, c, strs, _ = solve(space, np.union1d(strs, new))
    return dict(mol=mol, r=r, p=p, seed=seed, method=method, e_fci=space.e_fci,
                sec=round(time.time() - t0, 1), hist=hist, recall=recall)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["grow"])
    ap.add_argument("--mol", default="N2")
    ap.add_argument("--rs", default="1.15,1.75,2.4")
    ap.add_argument("--seeds", default="0,1,2")
    ap.add_argument("--p", type=float, default=0.05)
    ap.add_argument("--methods", default="pt2,hb,pt2_in_hb8,pt2_in_hb32,pt2_in_hbK")
    ap.add_argument("--kmax", type=int, default=400)
    ap.add_argument("--workers", type=int, default=os.cpu_count())
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    jobs = [(a.mol, float(r), a.p, int(s), m, a.kmax)
            for r in a.rs.split(",") for s in a.seeds.split(",") for m in a.methods.split(",")]
    jobs.sort(key=lambda j: (j[4] == "hb", -j[1]))
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    res, t0 = [], time.time()
    with Pool(a.workers) as P:
        for x in P.imap_unordered(grow, jobs, chunksize=1):
            res.append(x)
            print(f"{len(res)}/{len(jobs)} {x['method']} r={x['r']} s={x['seed']} "
                  f"err@{x['hist'][-1][0]}={x['hist'][-1][2]:.2f} mHa {x['sec']}s", flush=True)
            json.dump(dict(budget_step=PER, checkpoints=CHECK, records=res), open(a.out, "w"))
    print(f"done {len(res)} in {time.time()-t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
