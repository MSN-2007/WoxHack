"""Exact FCI string weights + Hartree-Fock weight at ALL bond lengths. Used only for
evaluation/visualisation (oracle curves, correlation cloud), never for training."""
import os, sys, pickle
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np
from pyscf import fci
from ritzrl.methods import load
RS = [1.0, 1.15, 1.3, 1.45, 1.6, 1.75, 1.9, 2.05, 2.2, 2.4]
def job(r):
    a = load("N2", r)["space"]
    s = fci.direct_spin1.FCI(); s.conv_tol = 1e-10
    e, v = s.kernel(a.h1, a.h2, a.norb, a.nelec, ecore=a.ecore); v = np.asarray(v)
    return r, dict(weight=0.5 * ((v ** 2).sum(1) + (v ** 2).sum(0)), hf_weight=float(v[0, 0] ** 2), e=e)
if __name__ == "__main__":
    with Pool(2) as p:
        pickle.dump(dict(p.map(job, RS)), open("data/fci_weights_all.pkl", "wb"))
