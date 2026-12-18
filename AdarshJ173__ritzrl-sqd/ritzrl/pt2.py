"""First-order (Epstein-Nesbet) importance of strings outside an SQD subspace.

Given the subspace ground state |Psi> on strs x strs, every determinant D outside
the subspace gets e_D = |<D|H|Psi>|^2 / (E - H_DD). Adding a string s to a
closed-shell subspace adds the determinants (s,t) and (t,s) for t in strs plus
(s,s); the string's score is the summed |e_D| of those determinants (mHa).
This is the CIPSI / heat-bath selection idea applied to strings. It is a
classical feature: it needs H and the current subspace, not FCI.
"""
from __future__ import annotations

import numpy as np
from pyscf.fci import direct_spin1, cistring, selected_ci

from .sqd import all_strings

_CACHE = {}


def _ham(space):
    """Cached (h2e, hdiag) for one ActiveSpace object.

    The cache holds a reference to the space itself and checks identity, so a freed space's id
    can never be reused by another object (e.g. a rotated copy) to fetch the wrong Hamiltonian.
    Before 2026-12-17 the key was id(space) alone (bug found in Phase 5, see research/phase5_log.md).
    """
    key = id(space)
    hit = _CACHE.get(key)
    if hit is None or hit[0] is not space:
        h2e = direct_spin1.absorb_h1e(space.h1, space.h2, space.norb, space.nelec, 0.5)
        hd = direct_spin1.make_hdiag(space.h1, space.h2, space.norb, space.nelec)
        n = len(all_strings(space.norb, space.nelec[0]))
        hit = _CACHE[key] = (space, h2e, hd.reshape(n, n))
    return hit[1], hit[2]


def solve(space, strs):
    """Rayleigh-Ritz on strs x strs. Returns (E, c[K,K], sorted strs, occ)."""
    strs = np.array(sorted(set(int(s) for s in strs)), dtype=np.int64)
    myci = selected_ci.SCI(); myci.conv_tol = 1e-9
    e, civec = selected_ci.kernel_fixed_space(myci, space.h1, space.h2, space.norb, space.nelec,
                                              ci_strs=(strs, strs), ecore=space.ecore)
    c = np.asarray(civec).reshape(len(strs), len(strs))
    if space.e_fci is not None and e < space.e_fci - 1e-9:
        raise RuntimeError(f"variational violation: E={e} < E_FCI={space.e_fci}")
    bits = ((strs[:, None] >> np.arange(space.norb)) & 1).astype(float)
    occ = 0.5 * ((c ** 2).sum(1) @ bits + (c ** 2).sum(0) @ bits)
    return float(e), c, strs, occ


def string_scores(space, e, c, strs):
    """Return (pool strings not in strs, PT2 score in mHa >= 0, diag energy of (s,s))."""
    h2e, hd = _ham(space)
    full = all_strings(space.norb, space.nelec[0])
    n = len(full)
    addr = cistring.strs2addr(space.norb, space.nelec[0], strs)
    C = np.zeros((n, n))
    C[np.ix_(addr, addr)] = c
    sig = direct_spin1.contract_2e(h2e, C, space.norb, space.nelec).reshape(n, n)
    e_el = e - space.ecore
    pt = sig ** 2 / np.minimum(e_el - hd, -1e-8)  # <= 0
    inS = np.zeros(n, bool); inS[addr] = True
    pool = np.where(~inS)[0]
    score = pt[np.ix_(pool, addr)].sum(1) + pt[np.ix_(addr, pool)].sum(0) + pt[pool, pool]
    return full[pool], -score * 1000, hd[pool, pool]


def set_scores(space, e, c, strs):
    """Like string_scores, plus the pairwise term PT2 per string leaves out.
    Adding strings a and b together also creates (a,b) and (b,a); their EN
    contribution is pair[a,b] = |e_(a,b)| + |e_(b,a)| in mHa (diagonal zero).
    Returns (pool, single score mHa, diag energy, pair [n_pool, n_pool] mHa)."""
    h2e, hd = _ham(space)
    full = all_strings(space.norb, space.nelec[0])
    n = len(full)
    addr = cistring.strs2addr(space.norb, space.nelec[0], strs)
    C = np.zeros((n, n))
    C[np.ix_(addr, addr)] = c
    sig = direct_spin1.contract_2e(h2e, C, space.norb, space.nelec).reshape(n, n)
    pt = -(sig ** 2 / np.minimum((e - space.ecore) - hd, -1e-8)) * 1000  # >= 0, mHa
    inS = np.zeros(n, bool); inS[addr] = True
    pool = np.where(~inS)[0]
    single = pt[np.ix_(pool, addr)].sum(1) + pt[np.ix_(addr, pool)].sum(0) + pt[pool, pool]
    P = pt[np.ix_(pool, pool)]
    pair = P + P.T
    np.fill_diagonal(pair, 0.0)
    return full[pool], single, hd[pool, pool], pair


def set_pt2_pick(single, pair, k):
    """Greedy set selection: each pick maximises its single score plus the pair
    terms with strings already picked this round. Classical, no learning."""
    picked, gain = [], single.astype(float).copy()
    for _ in range(k):
        g = gain.copy(); g[picked] = -np.inf
        i = int(np.argmax(g)); picked.append(i)
        gain = gain + pair[i]
    return np.array(picked)
