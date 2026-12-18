"""Simulated noisy quantum sampler + sample-based quantum diagonalization (SQD).

Sampler: an LUCJ circuit built from CCSD amplitudes (ffsim), applied to the
Hartree-Fock state and measured in the computational basis. Hardware noise is
modelled as independent bit flips with probability p on every measured qubit
(a readout-error model; not a depolarizing channel). This is a simulation, not hardware.

A configuration is an integer whose bit p says whether spatial orbital p is
occupied for one spin. Closed-shell molecules use the same string set for
alpha and beta, so a subspace of K strings has K*K determinants.
"""
from __future__ import annotations

import numpy as np
import ffsim
from pyscf.fci import selected_ci, cistring

from .chem import ActiveSpace


def popcount(x: np.ndarray) -> np.ndarray:
    x = np.asarray(x, dtype=np.int64)
    c = np.zeros_like(x)
    while np.any(x):
        c += x & 1
        x = x >> 1
    return c


def lucj_state(space: ActiveSpace, n_reps: int = 2) -> np.ndarray:
    op = ffsim.UCJOpSpinBalanced.from_t_amplitudes(space.t2, t1=space.t1, n_reps=n_reps)
    vec = ffsim.hartree_fock_state(space.norb, space.nelec)
    return ffsim.apply_unitary(vec, op, space.norb, space.nelec)


def noisy_samples(space: ActiveSpace, shots: int, p_flip: float, seed: int = 0,
                  state: np.ndarray | None = None):
    """Return (alpha_ints, beta_ints) after independent bit-flip noise."""
    rng = np.random.default_rng(seed)
    if state is None:
        state = lucj_state(space)
    raw = ffsim.sample_state_vector(state, norb=space.norb, nelec=space.nelec, shots=shots,
                                    bitstring_type=ffsim.BitstringType.INT, seed=rng)
    raw = np.asarray(raw, dtype=np.int64)
    n = 2 * space.norb
    if p_flip > 0:
        flips = rng.random((shots, n)) < p_flip
        mask = (flips * (1 << np.arange(n))).sum(axis=1).astype(np.int64)
        raw = raw ^ mask
    full = (1 << space.norb) - 1
    return raw & full, raw >> space.norb


def recover(strings: np.ndarray, n_el: int, occ: np.ndarray, norb: int, rng) -> np.ndarray:
    """Configuration recovery: fix strings with the wrong electron count by
    removing electrons from orbitals likely empty / adding to likely full ones,
    guided by the current orbital occupations occ (in [0,1]).
    Vectorized weighted sampling without replacement (Efraimidis-Spirakis keys)."""
    bits = ((strings[:, None] >> np.arange(norb)) & 1).astype(np.int8)
    excess = bits.sum(1) - n_el
    u = rng.random(bits.shape)
    # remove: among occupied, weight (1-occ); add: among empty, weight occ
    w_rm = (1 - occ) + 1e-3
    w_add = occ + 1e-3
    key_rm = np.where(bits == 1, np.log(u) / w_rm, -np.inf)
    key_add = np.where(bits == 0, np.log(u) / w_add, -np.inf)
    rank_rm = np.argsort(-key_rm, axis=1)
    rank_add = np.argsort(-key_add, axis=1)
    cols = np.arange(norb)[None, :]
    rm_sel = np.zeros_like(bits, dtype=bool)
    add_sel = np.zeros_like(bits, dtype=bool)
    np.put_along_axis(rm_sel, rank_rm, cols < np.maximum(excess, 0)[:, None], axis=1)
    np.put_along_axis(add_sel, rank_add, cols < np.maximum(-excess, 0)[:, None], axis=1)
    bits = np.where(rm_sel, 0, np.where(add_sel, 1, bits)).astype(np.int64)
    return (bits << np.arange(norb)).sum(axis=1)


def subspace_energy(space: ActiveSpace, strs) -> tuple[float, np.ndarray]:
    """Rayleigh-Ritz: lowest eigenvalue of H projected on strs x strs.
    Returns (energy, per-orbital occupation in [0,1] averaged over spins)."""
    strs = np.array(sorted(set(int(s) for s in strs)), dtype=np.int64)
    myci = selected_ci.SCI()
    myci.conv_tol = 1e-9
    e, civec = selected_ci.kernel_fixed_space(myci, space.h1, space.h2, space.norb, space.nelec,
                                              ci_strs=(strs, strs), ecore=space.ecore)
    c = np.asarray(civec).reshape(len(strs), len(strs))
    w_a = (c ** 2).sum(axis=1)
    w_b = (c ** 2).sum(axis=0)
    bits = ((strs[:, None] >> np.arange(space.norb)) & 1).astype(float)
    occ = 0.5 * (w_a @ bits + w_b @ bits)
    return float(e), occ


def sqd(space: ActiveSpace, alpha, beta, k: int, n_iter: int = 3, seed: int = 0):
    """Plain SQD with iterative configuration recovery. Keeps the k most
    frequent valid strings. Returns (energy, strings, occupations)."""
    rng = np.random.default_rng(seed)
    n_el = space.nelec[0]
    raw = np.concatenate([alpha, beta])
    good = raw[popcount(raw) == n_el]
    if len(good) == 0:
        good = np.array([(1 << n_el) - 1])
    occ = ((good[:, None] >> np.arange(space.norb)) & 1).mean(axis=0)
    strs = None
    e = np.inf
    for _ in range(n_iter):
        fixed = recover(raw, n_el, occ, space.norb, rng)
        vals, counts = np.unique(fixed, return_counts=True)
        strs = vals[np.argsort(-counts)][:k]
        e, occ = subspace_energy(space, strs)
    return e, np.array(sorted(strs)), occ


def all_strings(norb: int, n_el: int) -> np.ndarray:
    return np.asarray(cistring.make_strings(range(norb), n_el), dtype=np.int64)
