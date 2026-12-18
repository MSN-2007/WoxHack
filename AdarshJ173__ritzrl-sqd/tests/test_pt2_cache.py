"""The PT2 Hamiltonian cache must never return another space's Hamiltonian."""
import copy
import gc
import sys
from pathlib import Path

import numpy as np
from pyscf.fci import direct_spin1

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ritzrl import pt2  # noqa: E402
from ritzrl.chem import ActiveSpace  # noqa: E402


def _space(seed):
    rng = np.random.default_rng(seed)
    n = 4
    h1 = rng.normal(size=(n, n)); h1 = h1 + h1.T
    h2 = rng.normal(size=(n, n, n, n))
    h2 = h2 + h2.transpose(1, 0, 2, 3); h2 = h2 + h2.transpose(0, 1, 3, 2); h2 = h2 + h2.transpose(2, 3, 0, 1)
    return ActiveSpace("t", 1.0, n, (2, 2), h1, h2, 0.0, np.zeros(n), 0.0, None, -1e9)


def test_cache_survives_id_reuse():
    a = _space(0)
    pt2._ham(a)
    b = copy.copy(a); b.h1 = a.h1 * 2.0
    # simulate the dangerous case: an entry keyed by b's id that belongs to a different object
    pt2._CACHE[id(b)] = (a, *pt2._ham(a))
    _, hd = pt2._ham(b)
    ref = direct_spin1.make_hdiag(b.h1, b.h2, b.norb, b.nelec).reshape(hd.shape)
    assert np.allclose(hd, ref)
    del a, b; gc.collect()
