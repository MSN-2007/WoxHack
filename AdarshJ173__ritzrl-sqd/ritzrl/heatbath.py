"""PT2-free candidate generation and screening (Amendment 3).

Candidates are singles and same-spin doubles of the top-k strings of the
current subspace. Nothing here enumerates all outside strings or builds a
sigma vector over the full space: cost is polynomial in the number of
orbitals, O(k * n_occ^2 * n_vir^2) integral lookups per round.

hb_candidates() returns the candidate strings, their heat-bath scores
(max over parents of sqrt(w_parent) * |coupling|, HCI-style) and a cost
record. cheap_features() adds per-candidate features that are also cheap.
"""
from __future__ import annotations

import numpy as np

K_PARENTS = 8


def _occ(s, norb):
    return [i for i in range(norb) if (s >> i) & 1]


def hb_candidates(space, c, strs, k=K_PARENTS):
    norb = space.norb
    h1, h2 = space.h1, space.h2
    w = 0.5 * ((c ** 2).sum(1) + (c ** 2).sum(0))  # marginal weight per string
    order = np.argsort(-w)[:k]
    inS = set(int(s) for s in strs)
    best, npar, pw, ssq = {}, {}, {}, {}
    lookups = 0
    for j in order:
        y = int(strs[j]); sw = float(np.sqrt(w[j]))
        occ = _occ(y, norb); vir = [i for i in range(norb) if not (y >> i) & 1]
        occ_a = np.array(occ)
        for p in occ:
            for q in vir:
                # <(x,y)|H|(y,y)> for an alpha single p->q of a closed-shell pair
                f = h1[p, q] + sum(2 * h2[p, q, kk, kk] - h2[p, kk, kk, q] for kk in occ if kk != p) + h2[p, q, p, p]
                opp = np.abs(h2[p, q][np.ix_(occ_a, vir)]).max() if vir else 0.0  # pairs with an opposite-spin single
                lookups += 2 * len(occ) + len(occ) * len(vir)
                x = y ^ (1 << p) ^ (1 << q)
                if x in inS:
                    continue
                sc = sw * max(abs(f), opp)
                if sc > best.get(x, -1):
                    best[x] = sc
                ssq[x] = ssq.get(x, 0.0) + sc * sc
                npar[x] = npar.get(x, 0) + 1; pw[x] = max(pw.get(x, 0), sw)
        for a in range(len(occ)):
            for b in range(a + 1, len(occ)):
                p, r = occ[a], occ[b]
                for cc in range(len(vir)):
                    for d in range(cc + 1, len(vir)):
                        q, s = vir[cc], vir[d]
                        v = abs(h2[p, q, r, s] - h2[p, s, r, q])
                        lookups += 2
                        x = y ^ (1 << p) ^ (1 << r) ^ (1 << q) ^ (1 << s)
                        if x in inS:
                            continue
                        sc = sw * v
                        if sc > best.get(x, -1):
                            best[x] = sc
                        ssq[x] = ssq.get(x, 0.0) + sc * sc
                        npar[x] = npar.get(x, 0) + 1; pw[x] = max(pw.get(x, 0), sw)
    cand = np.array(sorted(best), dtype=np.int64)
    score = np.array([best[int(x)] for x in cand])
    extra = dict(npar=np.array([npar[int(x)] for x in cand], float), pw=np.array([pw[int(x)] for x in cand]),
                 ssq=np.array([ssq[int(x)] for x in cand]))
    return cand, score, extra, dict(candidates=len(cand), lookups=lookups)


def diag_energy(space, strs):
    """Diagonal energy (electronic) of the closed-shell determinant |x,x>, O(n_el^2) per string."""
    h1, h2, norb = space.h1, space.h2, space.norb
    J = np.einsum("iijj->ij", h2); K = np.einsum("ijji->ij", h2)
    bits = ((np.asarray(strs)[:, None] >> np.arange(norb)) & 1).astype(float)
    return 2 * bits @ np.diag(h1) + np.einsum("ni,ij,nj->n", bits, 2 * J - K, bits)


def _z(x):
    x = np.asarray(x, float)
    return (x - x.mean()) / (x.std() + 1e-9)


N_FEAT3 = 12


def cheap_features(space, e, c, strs, occ, samp_counts, k=K_PARENTS):
    """Return (candidates, features [n, N_FEAT3] float32, cost record)."""
    cand, hb, ex, cost = hb_candidates(space, c, strs, k)
    norb, nel = space.norb, space.nelec[0]
    bits = ((cand[:, None] >> np.arange(norb)) & 1).astype(float)
    hf = (1 << nel) - 1
    exc = np.array([bin(int(s) ^ hf).count("1") // 2 for s in cand], float)
    o = np.clip(occ, 1e-4, 1 - 1e-4)
    ll = bits @ np.log(o) + (1 - bits) @ np.log(1 - o)
    tot = max(1, sum(samp_counts.values()))
    cnt = np.array([samp_counts.get(int(s), 0) for s in cand], float)
    sbits = ((strs[:, None] >> np.arange(norb)) & 1)
    ham = (bits[:, None, :] != sbits[None, :, :]).sum(-1).min(1) / 2.0
    gap = diag_energy(space, cand) - (e - space.ecore)
    lhb = np.log10(hb + 1e-9)
    hfin = np.where(strs == hf)[0]
    hf_w = float(0.5 * ((c[hfin] ** 2).sum() + (c[:, hfin] ** 2).sum())) if len(hfin) else 0.0
    f = np.stack([
        _z(lhb),
        np.argsort(np.argsort(-hb)) / len(cand),
        np.log1p(cnt * 1e4 / tot),
        (cnt > 0).astype(float),
        _z(ll),
        exc / nel,
        _z(gap),
        ham / nel,
        ex["npar"] / k,
        ex["pw"],
        np.full(len(cand), np.log(len(strs)) / 5),
        np.full(len(cand), hf_w),
    ], 1).astype(np.float32)
    return cand, f, cost
