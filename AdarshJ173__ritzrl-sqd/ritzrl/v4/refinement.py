"""Fixed-size refinement of a closed-shell string set (Architecture E).

Deterministic rules, both used as baselines before any learned policy:

- swap: drop the m lightest strings, add the m best outside strings by a ranking
  (PT2 or heat-bath), keep the move only if the variational energy drops.
- keep_top (ASCI-style, Tubman et al. 1603.02686 / 1807.00821): estimate the weight of
  every outside string from first-order amplitudes, pool it with the current weights,
  keep the B heaviest, re-solve, repeat until the set stops changing.

Every solve goes through `solve`, which keeps the variational guard of ritzrl.pt2.
`warm=True` starts Davidson from the previous vector mapped onto the new strings.
"""
import time

import numpy as np
from pyscf.fci import cistring, direct_spin1, selected_ci

from ritzrl.pt2 import _ham
from ritzrl.sqd import all_strings


class Ledger:
    """Counts what a refinement costs: solves, sum of K^2 per solve, lookups, seconds."""

    def __init__(self):
        self.solves = 0
        self.dets = 0
        self.lookups = 0
        self.sec = 0.0
        self.score_sec = 0.0

    def as_dict(self):
        return dict(solves=self.solves, dets=self.dets, lookups=self.lookups, sec=round(self.sec, 3),
                    score_sec=round(self.score_sec, 3))


def solve(space, strs, prev=None, ledger=None):
    """Rayleigh-Ritz on strs x strs. prev=(old_strs, old_c) gives a warm start."""
    t0 = time.perf_counter()
    strs = np.array(sorted(set(int(s) for s in strs)), dtype=np.int64)
    myci = selected_ci.SCI()
    myci.conv_tol = 1e-9
    ci0 = None
    if prev is not None:
        old, c_old = prev
        pos = {int(s): i for i, s in enumerate(strs)}
        keep = np.array([int(s) in pos for s in old])
        idx = np.array([pos[int(s)] for s in old[keep]], dtype=int)
        guess = np.zeros((len(strs), len(strs)))
        guess[np.ix_(idx, idx)] = c_old[np.ix_(keep, keep)]
        nrm = np.linalg.norm(guess)
        if nrm > 1e-8:
            ci0 = selected_ci._as_SCIvector(guess / nrm, (strs, strs))
    e, civec = selected_ci.kernel_fixed_space(myci, space.h1, space.h2, space.norb, space.nelec,
                                              ci_strs=(strs, strs), ci0=ci0, ecore=space.ecore)
    if space.e_fci is not None and e < space.e_fci - 1e-9:
        raise RuntimeError(f"variational violation: E={e} < E_FCI={space.e_fci}")
    c = np.asarray(civec).reshape(len(strs), len(strs))
    if ledger is not None:
        ledger.solves += 1
        ledger.dets += len(strs) ** 2
        ledger.sec += time.perf_counter() - t0
    return float(e), c, strs


def weights(c):
    return 0.5 * ((c ** 2).sum(1) + (c ** 2).sum(0))


def first_order(space, e, c, strs):
    """Outside strings, their PT2 score (mHa) and first-order weight estimate.

    Lookups are counted as (n_outside + n_inside)^2, the same convention as v3 PT2.
    """
    h2e, hd = _ham(space)
    full = all_strings(space.norb, space.nelec[0])
    n = len(full)
    addr = cistring.strs2addr(space.norb, space.nelec[0], strs)
    C = np.zeros((n, n))
    C[np.ix_(addr, addr)] = c
    sig = direct_spin1.contract_2e(h2e, C, space.norb, space.nelec).reshape(n, n)
    den = np.minimum((e - space.ecore) - hd, -1e-8)
    inS = np.zeros(n, bool)
    inS[addr] = True
    pool = np.where(~inS)[0]
    pt = sig ** 2 / den
    amp2 = (sig / den) ** 2
    score = -(pt[np.ix_(pool, addr)].sum(1) + pt[np.ix_(addr, pool)].sum(0) + pt[pool, pool]) * 1000
    w1 = 0.5 * (amp2[np.ix_(pool, addr)].sum(1) + amp2[np.ix_(addr, pool)].sum(0)) + amp2[pool, pool]
    return full[pool], score, w1, (len(pool) + len(strs)) ** 2


def cen2(space, e, c, strs, pool="all", hb_k=8, delta=1e-12):
    """Collective second-order EN score (CEN2, Yamamoto et al. 2611.12672, Eqs. S7-S10),
    summed to strings the same way as `first_order` sums PT2.

    Determinant pool P: every determinant outside strs x strs built from strs and the
    candidate strings (all outside strings, or the heat-bath top-hb_k pool). Amplitudes
    a0 = r/D are propagated twice through off-diagonal couplings inside P, with the
    baseline (e, c) held fixed. Returns candidate strings, score (mHa, larger is better),
    lookups counted as 3 * (n_pool + n_inside)^2 (three sigma builds).
    """
    h2e, hd = _ham(space)
    full = all_strings(space.norb, space.nelec[0])
    n = len(full)
    addr = cistring.strs2addr(space.norb, space.nelec[0], strs)
    inS = np.zeros(n, bool)
    inS[addr] = True
    if pool == "all":
        cand = np.where(~inS)[0]
    else:
        from ritzrl.heatbath import hb_candidates
        cs, _, _, _ = hb_candidates(space, c, strs, k=hb_k)
        cand = cistring.strs2addr(space.norb, space.nelec[0], np.asarray(cs, dtype=np.int64))
    sub = np.zeros(n, bool)
    sub[addr] = True
    sub[cand] = True
    P = np.outer(sub, sub) & ~np.outer(inS, inS)
    C = np.zeros((n, n))
    C[np.ix_(addr, addr)] = c
    sig = lambda v: direct_spin1.contract_2e(h2e, v, space.norb, space.nelec).reshape(n, n)  # noqa: E731
    r = np.where(P, sig(C), 0.0)
    d = hd.reshape(n, n) - (e - space.ecore)
    d = np.where(d >= 0, 1.0, -1.0) * np.maximum(np.abs(d), delta)
    D = -d
    a0 = np.where(P, r / D, 0.0)
    b1 = np.where(P, sig(a0) - hd.reshape(n, n) * a0, 0.0)
    a1 = np.where(P, (r + b1) / D, 0.0)
    b2 = np.where(P, sig(a1) - hd.reshape(n, n) * a1, 0.0)
    S = np.where(P, (r + b2) ** 2 / np.abs(D), 0.0)
    score = (S[np.ix_(cand, addr)].sum(1) + S[np.ix_(addr, cand)].sum(0) + S[cand, cand]) * 1000
    return full[cand], score, 3 * (len(cand) + len(strs)) ** 2


def keep_top(space, e, c, strs, iters=8, warm=True, ledger=None):
    """ASCI-style fixed-size update. Returns e, c, strs, log."""
    B = len(strs)
    log = []
    for it in range(iters):
        t0 = time.perf_counter()
        pool, _, w1, look = first_order(space, e, c, strs)
        if ledger is not None:
            ledger.lookups += look
            ledger.score_sec += time.perf_counter() - t0
        allw = np.concatenate([weights(c), w1])
        alls = np.concatenate([strs, pool])
        new = np.sort(alls[np.argsort(-allw)[:B]])
        if np.array_equal(new, strs):
            log.append([it, 0, False])
            break
        e2, c2, s2 = solve(space, new, prev=(strs, c) if warm else None, ledger=ledger)
        moved = int(len(np.setdiff1d(new, strs)))
        log.append([it, moved, bool(e2 < e - 1e-12)])
        if e2 < e - 1e-12:
            e, c, strs = e2, c2, s2
        else:
            break
    return e, c, strs, log


def swap(space, e, c, strs, rank="pt2", m=10, iters=8, warm=True, ledger=None, hb_k=8):
    """Drop the m lightest strings, add the m best outside strings, keep it if E drops."""
    from ritzrl.heatbath import hb_candidates
    log = []
    for it in range(iters):
        w = weights(c)
        drop = strs[np.argsort(w)[:m]]
        t0 = time.perf_counter()
        if rank == "pt2":
            pool, sc, _, look = first_order(space, e, c, strs)
        elif rank in ("cen2", "cen2_hb"):
            pool, sc, look = cen2(space, e, c, strs, pool="all" if rank == "cen2" else "hb8", hb_k=hb_k)
        else:
            pool, sc, _, cost = hb_candidates(space, c, strs, k=hb_k)
            look = cost["lookups"]
        if ledger is not None:
            ledger.lookups += look
            ledger.score_sec += time.perf_counter() - t0
        add = pool[np.argsort(-sc)[:m]]
        trial = np.union1d(np.setdiff1d(strs, drop), add)
        e2, c2, s2 = solve(space, trial, prev=(strs, c) if warm else None, ledger=ledger)
        ok = e2 < e - 1e-12
        log.append([it, m, bool(ok)])
        if ok:
            e, c, strs = e2, c2, s2
        elif m > 1:
            m = max(1, m // 2)
        else:
            break
    return e, c, strs, log
