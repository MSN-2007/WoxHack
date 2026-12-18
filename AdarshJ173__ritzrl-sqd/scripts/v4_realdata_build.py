"""Build ActiveSpace + real hardware samples for one AlainChance/SQD_Alain run directory.

Rebuilds the Hamiltonian exactly as the upstream step_1 does (RHF with the config's symmetry,
frozen core = first n_frozen MOs, CASCI integrals over the rest in canonical order), checks the
SCF energy against the value printed in the upstream notebook when one is given, runs FCI in the
active space, and writes data/<name>_<r>.pkl with samples under the key "hw".

Usage: python scripts/v4_realdata_build.py <run_dir> <name> <r> [--scf-ref E] [--fci-ref E]
"""
import argparse
import ast
import glob
import json
import os
import pickle
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import numpy as np  # noqa: E402
from pyscf import ao2mo, fci, gto, mcscf, scf  # noqa: E402

from ritzrl.chem import ActiveSpace  # noqa: E402
from ritzrl.realdata import read_bitarray, to_strings  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("run_dir")
    ap.add_argument("name")
    ap.add_argument("r", type=float)
    ap.add_argument("--scf-ref", type=float)
    ap.add_argument("--fci-ref", type=float)
    ap.add_argument("--show-stats", action="store_true", help="print sample statistics (development runs only)")
    a = ap.parse_args()
    cfg = json.load(open(glob.glob(os.path.join(a.run_dir, "SQD_*.json"))[0]))
    npy = glob.glob(os.path.join(a.run_dir, "*.npy"))[0]
    atom = ast.literal_eval(cfg["atom"])
    sym = cfg.get("symmetry") or False
    if isinstance(sym, str) and sym.lower() in ("true", "false"):
        sym = sym.lower() == "true"
    mol = gto.M(atom=atom, basis=cfg["basis"], spin=cfg.get("spin", 0), charge=cfg.get("charge", 0),
                symmetry=sym, verbose=0)
    mf = scf.RHF(mol).run()
    nf = int(cfg["n_frozen"])
    act = list(range(nf, mol.nao_nr()))
    norb = len(act)
    ne = int(sum(mf.mo_occ[act]))
    na, nb = (ne + mol.spin) // 2, (ne - mol.spin) // 2
    cas = mcscf.CASCI(mf, norb, (na, nb))
    mo = cas.sort_mo(act, base=0)
    h1, ecore = cas.get_h1cas(mo)
    h2 = ao2mo.restore(1, cas.get_h2cas(mo), norb)
    print(f"{a.name}: norb={norb} nelec=({na},{nb}) E_SCF={mf.e_tot:.10f}", flush=True)
    if a.scf_ref is not None:
        assert abs(mf.e_tot - a.scf_ref) < 1e-6, ("SCF mismatch", mf.e_tot, a.scf_ref)
    t0 = time.time()
    solver = fci.direct_spin1.FCI()
    solver.conv_tol = 1e-10
    solver.max_cycle = 200
    e_fci, vec = solver.kernel(h1, h2, norb, (na, nb), ecore=ecore)
    print(f"  E_FCI={e_fci:.10f} ({time.time() - t0:.0f}s)", flush=True)
    if a.fci_ref is not None:
        print(f"  upstream FCI {a.fci_ref:.10f}, diff {1000 * (e_fci - a.fci_ref):.4f} mHa", flush=True)
    bits, nbits = read_bitarray(npy)
    alpha, beta = to_strings(bits, norb)
    space = ActiveSpace(name=a.name, r=a.r, norb=norb, nelec=(na, nb), h1=h1, h2=h2, ecore=ecore,
                        mo_energy=mf.mo_energy[act], e_hf=float(mf.e_tot), e_ccsd=None,
                        e_fci=float(e_fci))
    meta = dict(source="github.com/AlainChance/SQD_Alain (MIT), Zenodo concept DOI 10.5281/zenodo.25308584",
                run_dir=os.path.relpath(a.run_dir, os.path.dirname(os.path.dirname(a.run_dir))),
                backend=cfg.get("backend_name"), job_id=cfg.get("job_id"), shots=int(len(alpha)),
                basis=cfg["basis"], atom=cfg["atom"], n_frozen=nf, symmetry=cfg.get("symmetry"))
    hf = (1 << na) - 1
    ok = (np.array([bin(x).count("1") for x in alpha]) == na) & (np.array([bin(x).count("1") for x in beta]) == nb)
    if a.show_stats:
        print(f"  shots={len(alpha)} right-count fraction={ok.mean():.3f} "
              f"HF alpha fraction={(alpha == hf).mean():.3f} HF beta fraction={(beta == hf).mean():.3f}", flush=True)
    out = os.path.join(os.path.dirname(__file__), "..", "data", f"{a.name}_{a.r:.3f}.pkl")
    with open(out, "wb") as f:
        pickle.dump(dict(space=space, samples={"hw": (alpha, beta)}, meta=meta), f)
    print("  wrote", os.path.normpath(out), flush=True)


if __name__ == "__main__":
    main()
