"""Start states and the four ways of growing an SQD subspace."""
from __future__ import annotations

import os
import pickle
from functools import lru_cache

import numpy as np
import torch

from .sqd import all_strings, popcount, sqd, subspace_energy
from .generator import Generator, bits_to_int, orbital_features

# subspace budget: K0 start strings, then ROUNDS rounds of PER_ROUND (override with RITZRL_BUDGET="k0,rounds,per_round")
K0, ROUNDS, PER_ROUND = (int(x) for x in os.environ.get("RITZRL_BUDGET", "40,4,10").split(","))


@lru_cache(maxsize=None)
def load(name: str, r: float):
    with open(f"data/{name}_{r:.3f}.pkl", "rb") as f:
        return pickle.load(f)


def sample_occ(space, alpha, beta):
    raw = np.concatenate([alpha, beta])
    good = raw[popcount(raw) == space.nelec[0]]
    return ((good[:, None] >> np.arange(space.norb)) & 1).mean(axis=0)


@lru_cache(maxsize=None)
def start(name: str, r: float, p: float, seed: int, k0: int = K0):
    d = load(name, r)
    space = d["space"]
    al, be = d["samples"][p]
    rng = np.random.default_rng(seed)
    idx = rng.choice(len(al), size=len(al) // 2, replace=False)  # seed = which half of the shots
    e, strs, occ = sqd(space, al[idx], be[idx], k0, seed=seed)
    return space, e, strs, occ, sample_occ(space, al[idx], be[idx])


def propose_random(space, strs, occ, occ_samp, n, rng, **_):
    pool = np.setdiff1d(all_strings(space.norb, space.nelec[0]), strs)
    return rng.choice(pool, size=min(n, len(pool)), replace=False)


def propose_heuristic(space, strs, occ, occ_samp, n, rng, **_):
    pool = np.setdiff1d(all_strings(space.norb, space.nelec[0]), strs)
    o = np.clip(occ, 1e-6, 1 - 1e-6)
    bits = (pool[:, None] >> np.arange(space.norb)) & 1
    score = bits @ np.log(o) + (1 - bits) @ np.log(1 - o)
    return pool[np.argsort(-score)[:n]]


def propose_generator(space, strs, occ, occ_samp, n, rng, model=None, n_draw=256, **_):
    feats = torch.tensor(orbital_features(space, occ, occ_samp, strs))
    torch.manual_seed(int(rng.integers(1 << 30)))
    with torch.no_grad():
        bits, logp = model(feats, space.nelec[0], n_draw)
    ints = bits_to_int(bits)
    lp = logp.numpy()
    best = {}
    for s, l in zip(ints, lp):
        if s not in best or l > best[s]:
            best[s] = l
    have = set(int(x) for x in strs)
    cand = sorted((l, s) for s, l in best.items() if s not in have)[::-1]
    out = [s for _, s in cand[:n]]
    if len(out) < n:  # top up from heuristic if the model collapsed
        extra = propose_heuristic(space, np.union1d(strs, out), occ, occ_samp, n - len(out), rng)
        out += list(extra)
    return np.array(out, dtype=np.int64)


def propose_pt2(space, strs, occ, occ_samp, n, rng, **_):
    """AS-SQD-style Epstein-Nesbet acquisition: the n strings with the largest PT2 score."""
    import time
    from .pt2 import solve, string_scores
    from .rl3 import COST
    t = time.time()
    e, c, s, _ = solve(space, strs)
    pool, sc, _ = string_scores(space, e, c, s)
    n_str = len(pool) + len(s)
    COST["proposals"] += 1; COST["candidates"] += len(pool)
    COST["lookups"] += n_str * n_str  # sigma over every determinant of the full space
    COST["select_sec"] += time.time() - t
    return pool[np.argsort(-sc)[:n]]


def classical_sci(name, r, n_total, per_round=PER_ROUND):
    """Purely classical selected CI in string space: start from the HF string and
    add the per_round best PT2 strings until n_total strings. No quantum samples."""
    from .pt2 import solve, string_scores
    space = load(name, r)["space"]
    strs = np.array([(1 << space.nelec[0]) - 1], dtype=np.int64)
    e, c, strs, _ = solve(space, strs)
    traj = [(len(strs), e)]
    while len(strs) < n_total:
        pool, sc, _ = string_scores(space, e, c, strs)
        k = min(per_round, n_total - len(strs))
        e, c, strs, _ = solve(space, np.union1d(strs, pool[np.argsort(-sc)[:k]]))
        traj.append((len(strs), e))
    return space, traj


def sample_counts(name, r, p, seed):
    """Counts of valid strings in the same half of the shots that start() uses."""
    d = load(name, r)
    al, be = d["samples"][p]
    idx = np.random.default_rng(seed).choice(len(al), size=len(al) // 2, replace=False)
    raw = np.concatenate([al[idx], be[idx]])
    raw = raw[popcount(raw) == d["space"].nelec[0]]
    v, c = np.unique(raw, return_counts=True)
    return dict(zip(v.tolist(), c.tolist()))


def propose_selector(space, strs, occ, occ_samp, n, rng, model=None, counts=None, **_):
    """Frozen RitzRL selector, greedy (top-n by policy score)."""
    from .pt2 import solve
    from .selector import candidate_features
    e, c, s, o = solve(space, strs)
    pool, f = candidate_features(space, e, c, s, o, counts or {})
    return pool[model.greedy(torch.tensor(f), n)]


from .rl3 import propose_hb, propose_rl3  # noqa: E402

PROPOSERS = {"hb": propose_hb, "rl3": propose_rl3, "selector": propose_selector, "pt2": propose_pt2, "random": propose_random, "heuristic": propose_heuristic, "ritzrl": propose_generator}


def classical_start(name, r, kind, seed, k0=K0):
    """Controls for the PT2 arm that use no quantum samples, with the same 40-string start size.
    kind="random": k0 uniformly random valid strings (always including HF).
    kind="diag": the k0 strings whose closed-shell determinant |s,s> has the lowest diagonal energy."""
    from .pt2 import _ham
    space = load(name, r)["space"]
    pool = all_strings(space.norb, space.nelec[0])
    hf = (1 << space.nelec[0]) - 1
    if kind == "random":
        rng = np.random.default_rng(seed + 777)
        rest = rng.choice(pool[pool != hf], size=k0 - 1, replace=False)
        strs = np.union1d(rest, [hf])
    elif kind == "diag":
        _, hdiag = _ham(space)
        idx = np.argsort(np.diag(hdiag))[:k0]
        strs = np.sort(pool[idx])
    else:
        raise ValueError(kind)
    e, occ = subspace_energy(space, strs)
    return space, e, strs, occ


def grow(name, r, p, seed, method, model=None, added=None):
    """Return energy trajectory (list over rounds) for one method.
    If `added` is a list, (round, string, energy drop mHa) records are appended to it.
    Methods pt2_random and pt2_diag replace the quantum start by a classical one, then run PT2 rounds."""
    if method in ("pt2_random", "pt2_diag"):
        space, e, strs, occ = classical_start(name, r, method.split("_")[1], seed)
        occ_samp, method = None, "pt2"
    else:
        space, e, strs, occ, occ_samp = start(name, r, p, seed)
    counts = sample_counts(name, r, p, seed) if method in ("selector", "hb", "rl3") else None
    rng = np.random.default_rng(seed + 12345)
    traj = [(len(strs), e)]
    if method == "more_shots":
        d = load(name, r)
        al, be = d["samples"][p]
        idx = np.random.default_rng(seed).choice(len(al), size=len(al) // 2, replace=False)
        for k in range(1, ROUNDS + 1):
            ek, s, _ = sqd(space, al[idx], be[idx], K0 + k * PER_ROUND, seed=seed)
            traj.append((len(s), ek))
        return space, traj
    for _ in range(ROUNDS):
        new = PROPOSERS[method](space, strs, occ, occ_samp, PER_ROUND, rng, model=model, counts=counts)
        strs = np.union1d(strs, new)
        e_prev = e
        e, occ = subspace_energy(space, strs)
        traj.append((len(strs), e))
        if added is not None:
            added += [(len(traj) - 1, int(x), (e_prev - e) * 1000) for x in new]
    return space, traj
