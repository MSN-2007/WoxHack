"""Amendment 3 arms: classical heat-bath (hb) and the PT2-free learned proposer (rl3).

Both see only heat-bath candidates (singles + same-spin doubles of the top-8
strings of S). Neither calls string_scores, so neither builds a sigma vector over
the full string space. COST collects what each proposal touched.
"""
from __future__ import annotations

import time

import numpy as np
import torch
from torch import nn

from .heatbath import N_FEAT3, cheap_features

COST = {"proposals": 0, "candidates": 0, "lookups": 0, "select_sec": 0.0}


def reset_cost():
    for k in COST:
        COST[k] = 0 if k != "select_sec" else 0.0


def _note(cost, t):
    COST["proposals"] += 1
    COST["candidates"] += cost["candidates"]
    COST["lookups"] += cost["lookups"]
    COST["select_sec"] += time.time() - t


class Policy3(nn.Module):
    """s = beta * z(log heat-bath score) + MLP(cheap features); last layer zero, so step 0 == hb."""

    def __init__(self, hidden=64, beta=4.0):
        super().__init__()
        self.beta = nn.Parameter(torch.tensor(beta))
        self.mlp = nn.Sequential(nn.Linear(N_FEAT3, hidden), nn.SiLU(),
                                 nn.Linear(hidden, hidden), nn.SiLU(), nn.Linear(hidden, 1))
        nn.init.zeros_(self.mlp[-1].weight); nn.init.zeros_(self.mlp[-1].bias)

    def forward(self, f):
        return self.beta * f[:, 0] + self.mlp(f).squeeze(-1)

    def sample(self, f, k, gen=None):
        s = self(f).detach()
        u = torch.rand(len(s), generator=gen).clamp_min(1e-20)
        return torch.topk(s - torch.log(-torch.log(u)), min(k, len(s))).indices

    @staticmethod
    def logp(s, idx):
        lp = torch.zeros(())
        mask = torch.zeros(len(s), dtype=torch.bool)
        for i in idx:
            lp = lp + s[i] - torch.logsumexp(s.masked_fill(mask, -1e9), 0)
            mask = mask.clone(); mask[i] = True
        return lp

    def greedy(self, f, k):
        with torch.no_grad():
            return torch.topk(self(f), min(k, len(f))).indices.numpy()


def propose_hb(space, strs, occ, occ_samp, n, rng, counts=None, **_):
    from .pt2 import solve
    t = time.time()
    e, c, s, o = solve(space, strs)
    cand, f, cost = cheap_features(space, e, c, s, o, counts or {})
    out = cand[np.argsort(f[:, 1])[:n]]  # feature 1 = heat-bath rank
    _note(cost, t)
    return out


def propose_rl3(space, strs, occ, occ_samp, n, rng, model=None, counts=None, **_):
    from .pt2 import solve
    t = time.time()
    e, c, s, o = solve(space, strs)
    cand, f, cost = cheap_features(space, e, c, s, o, counts or {})
    out = cand[model.greedy(torch.tensor(f), n)]
    _note(cost, t)
    return out
