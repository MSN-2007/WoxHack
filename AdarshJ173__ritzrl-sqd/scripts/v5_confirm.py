"""Phase 5 confirmatory run (PREREGISTRATION_V5.md). Run once, after the freeze commit.

  python scripts/v5_confirm.py build --out-dir data/v5c          # builds the locked set once, writes hashes
  python scripts/v5_confirm.py run --data-dir data/v5c --out results/v5/raw/confirm.json --workers 40

Per (molecule, geometry, draw): one independent 10,000-shot noisy draw (noisy_samples seed = draw),
SQD start of K0 strings, then at budgets 80/160/240:
  baselines   sqd (plain SQD with B strings), pt2, hb, hb+asci, hb+swap_hb, hb+swap_pt2, pt2+swap_pt2
  Track C     attain: PT2 growth to 1.5 B, prune 10 lightest per round to B, PT2 swap (hybrid)
  Track D/T5  natorb pipeline (ref 80 by the same selector, 1-RDM, rotate, fresh 10,000-shot draw from the
              rotated circuit, SQD start, growth) for pt2 and hb, + hb+asci; control = same with U = 1
  Q           pt2, natorb+hb and natorb+hb+asci from a classical HF+singles+doubles start of K0 strings
              (no samples anywhere; the natural-orbital restart is HF+S+D ranked by occupation)
Every method row carries lookups, solves, solve seconds and end-to-end seconds (all stages charged).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import pickle
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
import numpy as np  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

LOCK = {"budgets": [80, 160, 240], "bonds_A": [1.22, 1.52, 1.82, 2.12, 2.48, 3.20],
        "draws": [1000, 1001, 1002, 1003, 1004], "mol": "N2/cc-pVDZ CAS(10e,12o)",
        "noise": "independent bit-flip p=0.05 per measured qubit",
        "zero_shot": {"CO": "same", "HF": "cc-pVDZ 12-orbital active space, 3 bonds from build script (equilibrium, 1.5x, 2x)"}}
LOCK_HASH = "3401511e2420c338cb56d8676130338c13b64defa12f304945aa70b9e86c913e"
# zero-shot geometries: experimental equilibrium bond (NIST CCCBDB r_e), 1.5x, 2x
ZERO_SHOT = {"HF": [0.917, 1.376, 1.834], "CO": [1.128, 1.692, 2.256]}
SHOTS, P = 10_000, 0.05
BUDGETS = (80, 160, 240)
PER = 10


def check_lock():
    h = hashlib.sha256(json.dumps(LOCK, sort_keys=True).encode()).hexdigest()
    if h != LOCK_HASH:
        raise SystemExit(f"confirmatory config hash {h} != pre-registered {LOCK_HASH}")


def geometries():
    out = [("N2", r) for r in LOCK["bonds_A"]]
    for m, rs in ZERO_SHOT.items():
        out += [(m, r) for r in rs]
    return out


def sha(a):
    return hashlib.sha256(np.ascontiguousarray(a).tobytes()).hexdigest()[:16]


def build(out_dir):
    from ritzrl.chem import MOLECULES, build as build_space
    from ritzrl.sqd import lucj_state, noisy_samples
    MOLECULES.setdefault("HF", (lambda r: f"H 0 0 0; F 0 0 {r}", "cc-pvdz", 8, 12))
    MOLECULES.setdefault("CO", (lambda r: f"C 0 0 0; O 0 0 {r}", "cc-pvdz", 10, 12))
    Path(out_dir).mkdir(parents=True, exist_ok=True)
    manifest = {}
    for mol, r in geometries():
        sp = build_space(mol, r)
        state = lucj_state(sp)
        draws = {d: noisy_samples(sp, SHOTS, P, seed=d, state=state) for d in LOCK["draws"]}
        path = Path(out_dir) / f"{mol}_{r:.3f}.pkl"
        with open(path, "wb") as f:
            pickle.dump({"space": sp, "draws": draws}, f)
        manifest[path.name] = dict(e_fci=sp.e_fci, e_hf=sp.e_hf, e_ccsd=sp.e_ccsd, ccsd_converged=sp.e_ccsd is not None,
                                   t1=sha(sp.t1), t2=sha(sp.t2), state=sha(state),
                                   draws={str(d): sha(np.concatenate(v)) for d, v in draws.items()},
                                   file_sha256=hashlib.sha256(path.read_bytes()).hexdigest())
        print(mol, r, "E_FCI", round(sp.e_fci, 8), "CCSD converged", sp.e_ccsd is not None, flush=True)
    Path(out_dir, "manifest.json").write_text(json.dumps(manifest, indent=1))


def hfsd_start(space, k, eps=None):
    """Classical start: HF string, then singles and doubles ranked by orbital-energy gap, k strings.
    In a natural-orbital basis pass eps = -occupation (orbitals sorted by descending occupation)."""
    from itertools import combinations
    no, n = space.nelec[0], space.norb
    eps = np.asarray(space.mo_energy if eps is None else eps)
    hf = (1 << no) - 1
    rows = [(0.0, hf)]
    for nex in (1, 2):
        for occ in combinations(range(no), nex):
            for vir in combinations(range(no, n), nex):
                s = hf
                for i in occ:
                    s ^= 1 << i
                for a in vir:
                    s |= 1 << a
                rows.append((float(eps[list(vir)].sum() - eps[list(occ)].sum()), s))
    rows.sort()
    return np.array(sorted(s for _, s in rows[:k]), dtype=np.int64)


def err(space, e):
    return (e - space.e_fci) * 1000


def cost(led, t0):
    return dict(lookups=int(led.lookups), solves=led.solves, solve_sec=round(led.sec, 3),
                wall_sec=round(time.perf_counter() - t0, 3))


def grow_snap(space, strs, kmax, led, sel, snaps):
    """Grow by sel (pt2 | hb), 10 strings per round; returns {B: (e, c, strs, cost)} at each B in snaps."""
    from ritzrl.heatbath import hb_candidates
    from ritzrl.pt2 import string_scores
    from ritzrl.v4.refinement import solve
    t0 = time.perf_counter()
    e, c, strs = solve(space, strs, ledger=led)
    out = {}
    while True:
        if len(strs) in snaps:
            out[len(strs)] = (e, c, strs, cost(led, t0))
        if len(strs) >= kmax:
            return out
        if sel == "pt2":
            pool, sc, _ = string_scores(space, e, c, strs)
            led.lookups += (len(pool) + len(strs)) ** 2
        else:
            pool, sc, _, cst = hb_candidates(space, c, strs, k=8)
            led.lookups += cst["lookups"]
        e, c, strs = solve(space, np.concatenate([strs, pool[np.argsort(-sc)[:PER]]]), prev=(strs, c), ledger=led)


def copy_ledger(led):
    from ritzrl.v4.refinement import Ledger
    l2 = Ledger()
    l2.lookups, l2.solves, l2.dets, l2.sec = led.lookups, led.solves, led.dets, led.sec
    return l2


def refine(space, snap, how, base_cost):
    """Apply a fixed-size refinement to a snapshot; cost = snapshot's cost + refinement's."""
    from ritzrl.v4.refinement import Ledger, keep_top, swap
    e, c, s, _ = snap
    led = Ledger()
    t0 = time.perf_counter()
    if how == "asci":
        e, c, s, _ = keep_top(space, e, c, s, ledger=led)
    else:
        e, c, s, _ = swap(space, e, c, s, rank=how, ledger=led)
    co = cost(led, t0)
    return dict(err=err(space, e), lookups=base_cost["lookups"] + co["lookups"], solves=base_cost["solves"] + co["solves"],
                solve_sec=round(base_cost["solve_sec"] + co["solve_sec"], 3), wall_sec=round(base_cost["wall_sec"] + co["wall_sec"], 3))


def row(space, snap):
    return dict(err=err(space, snap[0]), **snap[3])


def natorb_path(space, strs0, seed, sel, U_kind, asci, ref_k=80, classical=False):
    """Reference growth by sel to ref_k, 1-RDM, rotation (or identity), fresh draw, growth. All charged."""
    from v5_natorb import rdm1
    from v5_natorb2 import restart
    from ritzrl.v4.refinement import Ledger
    t0 = time.perf_counter()
    led = Ledger()
    ref = grow_snap(space, strs0, ref_k, led, sel, {ref_k})[ref_k]
    if U_kind == "natorb":
        occ, V = np.linalg.eigh(rdm1(space, ref[1], ref[2]))
        U = V[:, np.argsort(-occ)]; occ = np.sort(occ)[::-1]
    else:
        U = np.eye(space.norb)
    if classical:  # Q: no samples anywhere; restart from HF+S+D in the rotated basis
        from v5_natorb import rotate
        sp = rotate(space, U)
        strs1 = hfsd_start(sp, len(strs0), eps=-occ)
    else:
        sp, strs1, _ = restart(space, strs0, U, seed, len(strs0))
    pre = time.perf_counter() - t0
    snaps = grow_snap(sp, strs1, max(BUDGETS), led, sel, set(BUDGETS))
    out = {}
    for B, sn in snaps.items():
        r = row(sp, sn); r["err"] = err(space, sn[0]); r["wall_sec"] = round(r["wall_sec"] + pre, 3)
        out[B] = r
        if asci:
            out[f"{B}_asci"] = refine(sp, sn, "asci", r)
    return out


def attain(space, snaps360, B):
    """Track C: from the PT2 growth snapshot at 1.5 B, prune 10 lightest per round to B, PT2 swap."""
    from ritzrl.v4.refinement import Ledger, solve, swap, weights
    e, c, s, co = snaps360[int(round(1.5 * B))]
    led = Ledger(); t0 = time.perf_counter()
    while len(s) > B:
        d = min(PER, len(s) - B)
        keep = np.sort(s[np.argsort(-weights(c))[:len(s) - d]])
        e, c, s = solve(space, keep, prev=(s, c), ledger=led)
    e, c, s, _ = swap(space, e, c, s, rank="pt2", ledger=led)
    x = cost(led, t0)
    return dict(err=err(space, e), lookups=co["lookups"] + x["lookups"], solves=co["solves"] + x["solves"],
                solve_sec=round(co["solve_sec"] + x["solve_sec"], 3), wall_sec=round(co["wall_sec"] + x["wall_sec"], 3))


def job(args):
    data_dir, mol, r, draw = args
    from ritzrl.sqd import sqd
    from ritzrl.v4.refinement import Ledger
    from ritzrl.methods import K0
    with open(Path(data_dir) / f"{mol}_{r:.3f}.pkl", "rb") as f:
        d = pickle.load(f)  # built by this script's build step on our own machine
    space = d["space"]; al, be = d["draws"][draw]
    T0 = time.time()
    res = dict(mol=mol, r=r, draw=draw, e_fci=space.e_fci, m={})
    m = res["m"]
    for B in BUDGETS:
        t0 = time.perf_counter()
        e, _, _ = sqd(space, al, be, B, seed=draw)
        m.setdefault("sqd", {})[B] = dict(err=err(space, e), lookups=0, solves=3, wall_sec=round(time.perf_counter() - t0, 3))
    _, strs0, _ = sqd(space, al, be, K0, seed=draw)
    # PT2 growth to 1.5 x the largest budget (serves pt2 and attain's 1.5 B points)
    over = {int(round(1.5 * B)) for B in BUDGETS}
    snaps = grow_snap(space, strs0, max(over), Ledger(), "pt2", set(BUDGETS) | over)
    m["pt2"] = {B: row(space, snaps[B]) for B in BUDGETS}
    m["pt2+swap_pt2"] = {B: refine(space, snaps[B], "pt2", m["pt2"][B]) for B in BUDGETS}
    m["attain"] = {B: attain(space, snaps, B) for B in BUDGETS}
    hb = grow_snap(space, strs0, max(BUDGETS), Ledger(), "hb", set(BUDGETS))
    m["hb"] = {B: row(space, hb[B]) for B in BUDGETS}
    for how, name in (("asci", "hb+asci"), ("hb", "hb+swap_hb"), ("pt2", "hb+swap_pt2")):
        m[name] = {B: refine(space, hb[B], how, m["hb"][B]) for B in BUDGETS}
    for sel in ("pt2", "hb"):
        for kind in ("natorb", "control"):
            o = natorb_path(space, strs0, draw, sel, kind, asci=(sel == "hb"))
            m[f"{kind}+{sel}"] = {B: o[B] for B in BUDGETS}
            if sel == "hb":
                m[f"{kind}+hb+asci"] = {B: o[f"{B}_asci"] for B in BUDGETS}
    # Q: classical HF+S+D start of the same size, no samples
    cs = hfsd_start(space, len(strs0))
    qs = grow_snap(space, cs, max(BUDGETS), Ledger(), "pt2", set(BUDGETS))
    m["Q:pt2"] = {B: row(space, qs[B]) for B in BUDGETS}
    o = natorb_path(space, cs, draw, "hb", "natorb", asci=True, classical=True)
    m["Q:natorb+hb"] = {B: o[B] for B in BUDGETS}
    m["Q:natorb+hb+asci"] = {B: o[f"{B}_asci"] for B in BUDGETS}
    res["sec"] = round(time.time() - T0, 1)
    return res


def run(data_dir, out, workers, only=None):
    jobs = [(data_dir, mol, r, dr) for mol, r in geometries() for dr in LOCK["draws"]]
    if only:
        jobs = [j for j in jobs if j[1] in only.split(",")]
    res = []
    with ProcessPoolExecutor(workers) as ex:
        for i, o in enumerate(ex.map(job, jobs), 1):
            res.append(o)
            s = " ".join(f"{k}={v[240]['err']:.2f}" for k, v in o["m"].items())
            print(f"{i}/{len(jobs)} {o['mol']} r={o['r']} draw={o['draw']} @240 {s} {o['sec']}s", flush=True)
            Path(out).write_text(json.dumps(res))


def main():
    check_lock()
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build"); b.add_argument("--out-dir", default="data/v5c")
    r = sub.add_parser("run"); r.add_argument("--data-dir", default="data/v5c"); r.add_argument("--out", required=True)
    r.add_argument("--workers", type=int, default=4); r.add_argument("--only", default=None)
    a = ap.parse_args()
    if a.cmd == "build":
        build(a.out_dir)
    else:
        run(a.data_dir, a.out, a.workers, a.only)


if __name__ == "__main__":
    main()
