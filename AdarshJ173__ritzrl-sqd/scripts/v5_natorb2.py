"""Phase 5 Track D, attribution run: is the natural-orbital gain the basis or the selector?

For each geometry, seed and selector (pt2, hb):
  canonical  grow by the selector from the canonical SQD start to 240 strings
  control    the same pipeline as natorb with U = identity: grow to --ref-k, then a FRESH draw of
             10,000 samples (same circuit, same 5% bit-flip noise, same rng) in the canonical basis,
             SQD start, grow to 240. Separates "a second draw and a restart" from "a new basis".
  natorb     grow to --ref-k by the SAME selector, spin-summed 1-RDM of that subspace (no FCI input),
             natural orbitals U, rotate h1/h2, fresh draw from the LUCJ state rotated by U (energy
             invariance checked), SQD start, grow to 240.
For hb the final 240-string set is also refined by ASCI keep_top (hb+asci).
Cost: control and natorb rows carry the reference growth (lookups, solves, seconds) plus the growth
after the restart; both use 20,000 shots in total against 10,000 for canonical.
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
sys.path.insert(0, str(Path(__file__).resolve().parent))
PER = 10
CHECK = (40, 80, 120, 160, 200, 240)


def grow(space, strs, kmax, led, sel):
    from ritzrl.heatbath import hb_candidates
    from ritzrl.pt2 import string_scores
    from ritzrl.v4.refinement import solve
    e, c, strs = solve(space, strs, ledger=led)
    hist = []
    while True:
        if len(strs) in CHECK:
            hist.append([len(strs), (e - space.e_fci) * 1000, led.lookups, led.solves, round(led.sec, 2)])
        if len(strs) >= kmax:
            return e, c, strs, hist
        t0 = time.perf_counter()
        if sel == "pt2":
            pool, sc, _ = string_scores(space, e, c, strs)
            led.lookups += (len(pool) + len(strs)) ** 2
        else:
            pool, sc, _, cost = hb_candidates(space, c, strs, k=8)
            led.lookups += cost["lookups"]
        led.score_sec += time.perf_counter() - t0
        e, c, strs = solve(space, np.concatenate([strs, pool[np.argsort(-sc)[:PER]]]), prev=(strs, c), ledger=led)


def restart(space, strs0, U, seed, nk):
    """Fresh 10,000-shot draw from the LUCJ state rotated by U, then the SQD start with nk strings."""
    import ffsim
    from pyscf.fci import direct_spin1
    from ritzrl.sqd import lucj_state, sqd
    from v5_natorb import rotate
    sp = rotate(space, U)
    vec = lucj_state(space)
    h2e0 = direct_spin1.absorb_h1e(space.h1, space.h2, space.norb, space.nelec, 0.5)
    h2e1 = direct_spin1.absorb_h1e(sp.h1, sp.h2, sp.norb, sp.nelec, 0.5)
    n = int(round(np.sqrt(len(vec))))
    v0 = np.asarray(vec).reshape(n, n)
    e_ref = float(np.vdot(v0, direct_spin1.contract_2e(h2e0, v0, space.norb, space.nelec)).real)
    ok = None
    for name, M in (("U", U), ("U^T", U.T)):
        v1 = np.asarray(ffsim.apply_orbital_rotation(vec, M, sp.norb, sp.nelec)).reshape(n, n)
        e1 = float(np.vdot(v1, direct_spin1.contract_2e(h2e1, v1, sp.norb, sp.nelec)).real)
        if abs(e1 - e_ref) < 1e-8:
            ok = (name, v1.ravel()); break
    if ok is None:
        raise RuntimeError("orbital rotation of the circuit state did not preserve its energy")
    rng = np.random.default_rng(10_000 + seed)
    shots = 10_000
    raw = np.asarray(ffsim.sample_state_vector(ok[1], norb=sp.norb, nelec=sp.nelec, shots=shots,
                                               bitstring_type=ffsim.BitstringType.INT, seed=rng), dtype=np.int64)
    flips = rng.random((shots, 2 * sp.norb)) < 0.05
    raw = raw ^ (flips * (1 << np.arange(2 * sp.norb))).sum(1).astype(np.int64)
    full = (1 << sp.norb) - 1
    _, strs1, _ = sqd(sp, raw & full, raw >> sp.norb, nk, seed=seed)
    return sp, strs1, ok[0]


def job(args):
    mol, r, seed, sel, ref_k, kmax = args
    from ritzrl.methods import start
    from ritzrl.v4.refinement import Ledger, keep_top
    from v5_natorb import rdm1
    t0 = time.time()
    out = dict(mol=mol, r=r, seed=seed, sel=sel, ref_k=ref_k)
    space, _, strs0, _, _ = start(mol, r, 0.05, seed)
    led = Ledger()
    e, c, s, out["canonical"] = grow(space, strs0, kmax, led, sel)
    if sel == "hb":
        e2, _, _, _ = keep_top(space, e, c, s, ledger=led)
        out["canonical_asci"] = [(e2 - space.e_fci) * 1000, led.lookups, led.solves, round(led.sec, 2)]
    # reference subspace by the same selector (shared by control and natorb)
    lref = Ledger()
    _, cr, sr, _ = grow(space, strs0, ref_k, lref, sel)
    g = rdm1(space, cr, sr)
    occ, V = np.linalg.eigh(g)
    order = np.argsort(-occ)
    out["no_occ"] = [round(float(x), 5) for x in occ[order]]
    out["ref"] = lref.as_dict()
    for name, U in (("control", np.eye(space.norb)), ("natorb", V[:, order])):
        tr = time.time()
        sp, strs1, rot = restart(space, strs0, U, seed, len(strs0))
        out[name + "_restart_sec"] = round(time.time() - tr, 2)
        out[name + "_rot"] = rot
        l2 = Ledger()
        l2.lookups, l2.solves, l2.dets, l2.sec = lref.lookups, lref.solves, lref.dets, lref.sec
        e, c, s, out[name] = grow(sp, strs1, kmax, l2, sel)
        if sel == "hb":
            e2, _, _, _ = keep_top(sp, e, c, s, ledger=l2)
            out[name + "_asci"] = [(e2 - space.e_fci) * 1000, l2.lookups, l2.solves, round(l2.sec, 2)]
    out["sec"] = round(time.time() - t0, 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mol", default="N2")
    ap.add_argument("--rs", default="1.15,1.45,1.75,2.05,2.4")
    ap.add_argument("--seeds", default="0")
    ap.add_argument("--sels", default="pt2,hb")
    ap.add_argument("--ref-k", type=int, default=80)
    ap.add_argument("--kmax", type=int, default=240)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    jobs = [(a.mol, float(r), int(s), sel, a.ref_k, a.kmax) for sel in a.sels.split(",")
            for r in a.rs.split(",") for s in a.seeds.split(",")]
    res = []
    with ProcessPoolExecutor(a.workers) as ex:
        for i, o in enumerate(ex.map(job, jobs), 1):
            res.append(o)
            row = " ".join(f"{k}={o[k][-1][1]:.2f}" for k in ("canonical", "control", "natorb"))
            if o["sel"] == "hb":
                row += " asci: " + " ".join(f"{k}={o[k + '_asci'][0]:.2f}" for k in ("canonical", "control", "natorb"))
            print(f"{i}/{len(jobs)} {o['sel']} r={o['r']} s={o['seed']} @240 {row} {o['sec']}s", flush=True)
            Path(a.out).write_text(json.dumps(res))


if __name__ == "__main__":
    main()
