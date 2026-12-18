import sys
sys.path.insert(0, ".")
import numpy as np
from ritzrl.methods import load
from ritzrl.pt2 import solve, string_scores
from ritzrl.sqd import all_strings


def test_full_string_space_reproduces_fci():
    space = load("N2", 1.6)["space"]
    e, *_ = solve(space, all_strings(space.norb, space.nelec[0]))
    assert abs(e - space.e_fci) < 1e-7


def test_subspace_energy_is_variational_and_pt2_nonnegative():
    space = load("N2", 2.4)["space"]
    hf = (1 << space.nelec[0]) - 1
    e, c, s, _ = solve(space, [hf])
    assert e >= space.e_fci - 1e-9
    pool, sc, _ = string_scores(space, e, c, s)
    assert (sc >= 0).all() and len(pool) == 791
