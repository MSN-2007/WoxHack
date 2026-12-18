"""Exact FCI string weights at the TRAINING bond lengths only (teacher for MLE warm start)."""
import os, sys, pickle
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np
from pyscf import fci
from ritzrl.methods import load
from ritzrl.sqd import all_strings

TRAIN_R = [1.0, 1.3, 1.6, 1.9, 2.2]

def job(r):
    a = load("N2", r)["space"]
    s = fci.direct_spin1.FCI(); s.conv_tol = 1e-10
    e, v = s.kernel(a.h1, a.h2, a.norb, a.nelec, ecore=a.ecore)
    v = np.asarray(v)
    w = 0.5 * ((v ** 2).sum(1) + (v ** 2).sum(0))  # alpha/beta marginal weight per string
    return r, dict(strings=all_strings(a.norb, a.nelec[0]), weight=w, e=e)

if __name__ == "__main__":
    with Pool(4) as p:
        out = dict(p.map(job, TRAIN_R))
    pickle.dump(out, open("data/fci_weights_train.pkl", "wb"))
    for r, d in out.items():
        print(r, d["e"], np.sort(d["weight"])[::-1][:5])
