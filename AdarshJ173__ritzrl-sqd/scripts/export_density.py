"""Correlation density for the 3D explorer: delta_rho(r) = rho_FCI(r) - rho_HF(r).

rho_FCI comes from the exact active-space FCI one-particle density matrix (CASCI with the
FCI solver, same active space as the benchmark), transformed to the AO basis together with
the doubly occupied core; rho_HF from the RHF density matrix. Both are evaluated on a grid
and the +iso / -iso surfaces of delta_rho are extracted with marching cubes. Output per
geometry: vertices (Angstrom) and faces of each surface, plus the iso value and the grid
integral of |delta_rho| (electrons moved by correlation).
"""
import os, sys, json, argparse, time
sys.path.insert(0, ".")
import numpy as np
from pyscf import gto, scf, mcscf, dft
from skimage.measure import marching_cubes
from ritzrl.chem import MOLECULES

B2A = 0.529177210903


def one(name, r, n=56, pad=2.6, iso=0.004):
    geo, basis, ne, norb = MOLECULES[name]
    mol = gto.M(atom=geo(r), basis=basis, unit="Angstrom", verbose=0)
    mf = scf.RHF(mol).run()
    cas = mcscf.CASCI(mf, norb, ne); cas.fcisolver.conv_tol = 1e-10
    cas.kernel()
    dm_fci, dm_hf = cas.make_rdm1(), mf.make_rdm1()
    xyz = mol.atom_coords()  # Bohr
    lo, hi = xyz.min(0) - pad / B2A, xyz.max(0) + pad / B2A
    span = hi - lo; h = span.max() / (n - 1)
    shape = np.maximum(np.ceil(span / h).astype(int) + 1, 8)
    axes = [lo[i] + h * np.arange(shape[i]) for i in range(3)]
    g = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    ao = dft.numint.eval_ao(mol, g)
    d = (dft.numint.eval_rho(mol, ao, dm_fci) - dft.numint.eval_rho(mol, ao, dm_hf)).reshape(shape)
    out = dict(r=r, e_casci=float(cas.e_tot), e_hf=float(mf.e_tot), iso=iso, grid_bohr=float(h),
               moved_electrons=float(0.5 * np.abs(d).sum() * h ** 3),
               atoms=[[mol.atom_symbol(i)] + [round(float(v) * B2A, 4) for v in xyz[i]] for i in range(mol.natm)])
    for sign, key in ((1, "plus"), (-1, "minus")):
        if (sign * d).max() <= iso:
            out[key] = None; continue
        v, f, _, _ = marching_cubes(sign * d, iso, spacing=(h, h, h))
        v = (v + lo) * B2A
        out[key] = dict(v=np.round(v, 3).ravel().tolist(), f=f.ravel().tolist())
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mol", default="N2")
    ap.add_argument("--rs", required=True)
    ap.add_argument("--iso", type=float, default=0.004)
    ap.add_argument("--out", default="docs/data/density_n2.json")
    a = ap.parse_args()
    res = []
    for r in [float(x) for x in a.rs.split(",")]:
        t = time.time(); x = one(a.mol, r, iso=a.iso); res.append(x)
        print(f"{a.mol} r={r} moved={x['moved_electrons']:.4f} e plus={len(x['plus']['f'])//3 if x['plus'] else 0} tris "
              f"minus={len(x['minus']['f'])//3 if x['minus'] else 0} tris {time.time()-t:.0f}s", flush=True)
        json.dump(dict(molecule=a.mol, quantity="rho_FCI(active-space CASCI) - rho_RHF, electrons/bohr^3", geometries=res),
                  open(a.out, "w"), separators=(",", ":"))


if __name__ == "__main__":
    main()
