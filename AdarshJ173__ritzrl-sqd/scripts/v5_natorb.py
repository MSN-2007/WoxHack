"""Phase 5 Track D pilot: approximate natural orbitals from a cheap subspace, no FCI input.

1. SQD start from the quantum samples (canonical orbitals) -> subspace CI vector -> spin-summed 1-RDM.
   Optionally grow it by PT2 to --ref-k strings first.
2. Natural orbitals U (eigenvectors of the 1-RDM, descending occupation). Rotate h1, h2.
   The FCI energy of the active space is unchanged (checked against E_FCI when --check-fci).
3. Fresh samples in the new basis: the same LUCJ circuit followed by the orbital rotation, sampled
   with the same 5% independent bit-flip noise and the same shot count as one Phase-4 seed (10,000).
   The old bitstrings are NOT reused (they were measured in the other basis).
4. SQD start + PT2 growth to 240 strings in the new basis; canonical PT2 growth on the same seed
   for comparison. Everything charged: rotation seconds, extra solves, the new samples (counted).
"""
from __future__ import annotations

import argparse
import copy
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
PER = 10
CHECK = (40, 80, 120, 160, 200, 240)


def rdm1(space, c, strs):
    from pyscf.fci import cistring, direct_spin1
    from ritzrl.sqd import all_strings
    n = len(all_strings(space.norb, space.nelec[0]))
    addr = cistring.strs2addr(space.norb, space.nelec[0], strs)
    C = np.zeros((n, n)); C[np.ix_(addr, addr)] = c
    return direct_spin1.make_rdm1(C, space.norb, space.nelec)


def rotate(space, U):
    s = copy.copy(space)
    s.h1 = U.T @ space.h1 @ U
    s.h2 = np.einsum("pqrs,pi,qj,rk,sl->ijkl", space.h2, U, U, U, U, optimize=True)
    s.fci_vec = None
    return s


def grow_pt2(space, strs, kmax, led):
    from ritzrl.pt2 import string_scores
    from ritzrl.v4.refinement import solve
    e, c, strs = solve(space, strs, ledger=led)
    hist = []
    while True:
        if len(strs) in CHECK:
            hist.append([len(strs), (e - space.e_fci) * 1000, led.lookups, round(led.sec, 2)])
        if len(strs) >= kmax:
            return e, c, strs, hist
        pool, sc, _ = string_scores(space, e, c, strs)
        led.lookups += (len(pool) + len(strs)) ** 2
        e, c, strs = solve(space, np.concatenate([strs, pool[np.argsort(-sc)[:PER]]]), prev=(strs, c), ledger=led)


def job(args):
    mol, r, seed, ref_k, kmax, check_fci = args
    import ffsim
    from ritzrl.methods import start
    from ritzrl.sqd import lucj_state, sqd
    from ritzrl.v4.refinement import Ledger, solve
    t0 = time.time()
    out = dict(mol=mol, r=r, seed=seed, ref_k=ref_k)
    # canonical
    space, _, strs0, _, _ = start(mol, r, 0.05, seed)
    led = Ledger()
    _, _, _, out["canonical"] = grow_pt2(space, strs0, kmax, led)
    # reference subspace for the 1-RDM
    tr = time.time(); led2 = Ledger()
    if ref_k > len(strs0):
        e, c, s, _ = grow_pt2(space, strs0, ref_k, led2)
    else:
        e, c, s = solve(space, strs0, ledger=led2)
    g = rdm1(space, c, s)
    occ, U = np.linalg.eigh(g)
    U = U[:, np.argsort(-occ)]; occ = np.sort(occ)[::-1]
    sp = rotate(space, U)
    out["no_occ"] = [round(float(x), 5) for x in occ]
    if check_fci:
        from pyscf import fci
        efci = fci.direct_spin1.kernel(sp.h1, sp.h2, sp.norb, sp.nelec, ecore=sp.ecore, conv_tol=1e-11)[0]
        out["fci_check_mha"] = (efci - space.e_fci) * 1000
    # fresh samples: LUCJ state rotated into the new basis, same noise model and shot count
    vec = lucj_state(space)
    ok = None
    from pyscf.fci import direct_spin1
    h2e0 = direct_spin1.absorb_h1e(space.h1, space.h2, space.norb, space.nelec, 0.5)
    h2e1 = direct_spin1.absorb_h1e(sp.h1, sp.h2, sp.norb, sp.nelec, 0.5)
    n = int(round(np.sqrt(len(vec))))
    v0 = np.asarray(vec).reshape(n, n)
    e_ref = float(np.vdot(v0, direct_spin1.contract_2e(h2e0, v0, space.norb, space.nelec)).real)
    for name, M in (("U", U), ("U^T", U.T)):
        v1 = np.asarray(ffsim.apply_orbital_rotation(vec, M, sp.norb, sp.nelec)).reshape(n, n)
        e1 = float(np.vdot(v1, direct_spin1.contract_2e(h2e1, v1, sp.norb, sp.nelec)).real)
        if abs(e1 - e_ref) < 1e-8:
            ok = (name, v1.ravel()); break
    if ok is None:
        raise RuntimeError("orbital rotation of the circuit state did not preserve its energy")
    out["state_rotation"] = ok[0]
    rng = np.random.default_rng(10_000 + seed)
    shots = 10_000
    raw = np.asarray(ffsim.sample_state_vector(ok[1], norb=sp.norb, nelec=sp.nelec, shots=shots,
                                               bitstring_type=ffsim.BitstringType.INT, seed=rng), dtype=np.int64)
    flips = rng.random((shots, 2 * sp.norb)) < 0.05
    raw = raw ^ (flips * (1 << np.arange(2 * sp.norb))).sum(1).astype(np.int64)
    full = (1 << sp.norb) - 1
    _, strs1, _ = sqd(sp, raw & full, raw >> sp.norb, len(strs0), seed=seed)
    out["rotation_sec"] = round(time.time() - tr, 2)
    out["ref_lookups"] = led2.lookups
    led3 = Ledger()
    _, _, _, out["natorb"] = grow_pt2(sp, strs1, kmax, led3)
    out["sec"] = round(time.time() - t0, 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mol", default="N2")
    ap.add_argument("--rs", default="2.05")
    ap.add_argument("--seeds", default="0")
    ap.add_argument("--ref-k", default="40")
    ap.add_argument("--kmax", type=int, default=240)
    ap.add_argument("--check-fci", action="store_true")
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    jobs = [(a.mol, float(r), int(s), int(k), a.kmax, a.check_fci) for k in a.ref_k.split(",")
            for r in a.rs.split(",") for s in a.seeds.split(",")]
    res = []
    with ProcessPoolExecutor(a.workers) as ex:
        for i, o in enumerate(ex.map(job, jobs), 1):
            res.append(o)
            cb = {h[0]: round(h[1], 2) for h in o["canonical"]}
            nb = {h[0]: round(h[1], 2) for h in o["natorb"]}
            print(f"{i}/{len(jobs)} r={o['r']} s={o['seed']} ref={o['ref_k']} canonical {cb} natorb {nb} "
                  f"fci_check={o.get('fci_check_mha')} rot={o['state_rotation']} {o['sec']}s", flush=True)
            Path(a.out).write_text(json.dumps(res))


if __name__ == "__main__":
    main()
