"""RitzRL selector: a learned policy over every symmetry-valid string not yet in
the subspace. Every candidate has exactly N_alpha electrons by construction
(they are enumerated, never sampled bit by bit and then filtered).

Per-candidate features are geometry-free (no bond length, no molecule id), so a
frozen model can be applied to any geometry. The score is
    s = beta * z(log PT2) + MLP(features)
with the MLP's last layer started at zero, so the untrained policy is the
AS-SQD / CIPSI greedy rule. GRPO then decides whether anything beats it.
"""
from __future__ import annotations

import numpy as np
import torch
from torch import nn

from .pt2 import solve, string_scores

N_FEAT = 10


def _z(x):
    x = np.asarray(x, float)
    return (x - x.mean()) / (x.std() + 1e-9)


def candidate_features(space, e, c, strs, occ, samp_counts):
    """Return (pool strings, features [n, N_FEAT] float32).
    samp_counts: dict string -> count among recovered noisy samples (both spins)."""
    pool, pt2, hd = string_scores(space, e, c, strs)
    norb, nel = space.norb, space.nelec[0]
    bits = ((pool[:, None] >> np.arange(norb)) & 1).astype(float)
    hf = (1 << nel) - 1
    exc = np.array([bin(int(s) ^ hf).count("1") // 2 for s in pool], float)
    o = np.clip(occ, 1e-4, 1 - 1e-4)
    ll = bits @ np.log(o) + (1 - bits) @ np.log(1 - o)
    tot = max(1, sum(samp_counts.values()))
    cnt = np.array([samp_counts.get(int(s), 0) for s in pool], float)
    sbits = ((strs[:, None] >> np.arange(norb)) & 1)
    ham = (bits[:, None, :] != sbits[None, :, :]).sum(-1).min(1) / 2.0
    lp = np.log10(pt2 + 1e-7)
    hf_w = float((c[np.searchsorted(strs, hf)] ** 2).sum()) if hf in set(strs.tolist()) else 0.0
    f = np.stack([
        _z(lp),
        np.argsort(np.argsort(-pt2)) / len(pool),          # PT2 rank in [0,1)
        np.log1p(cnt * 1e4 / tot),                         # quantum sample frequency
        (cnt > 0).astype(float),                           # seen by the sampler at all
        _z(ll),                                            # likelihood under subspace occupations
        exc / nel,                                         # excitation rank from HF
        _z(hd - (e - space.ecore)),                        # diagonal energy gap
        ham / nel,                                         # distance to nearest subspace string
        np.full(len(pool), np.log(len(strs)) / 5),         # subspace size (global)
        np.full(len(pool), hf_w),                          # HF weight = correlation strength (global)
    ], 1).astype(np.float32)
    return pool, f


class Selector(nn.Module):
    def __init__(self, hidden=64, beta=4.0):
        super().__init__()
        self.beta = nn.Parameter(torch.tensor(beta))
        self.mlp = nn.Sequential(nn.Linear(N_FEAT, hidden), nn.SiLU(),
                                 nn.Linear(hidden, hidden), nn.SiLU(), nn.Linear(hidden, 1))
        nn.init.zeros_(self.mlp[-1].weight); nn.init.zeros_(self.mlp[-1].bias)

    def forward(self, f):
        return self.beta * f[:, 0] + self.mlp(f).squeeze(-1)

    def sample(self, f, k, g):
        """Plackett-Luce: g draws of k distinct candidates (Gumbel top-k).
        Returns idx [g,k] and the exact log-probability of each ordered draw [g]."""
        s = self(f)
        gum = -torch.log(-torch.log(torch.rand(g, len(s)).clamp_min(1e-20)))
        idx = torch.topk(s.detach()[None] + gum, k, dim=1).indices
        return idx, self.logp(s, idx)

    @staticmethod
    def logp(s, idx):
        g, k = idx.shape
        lp = torch.zeros(g)
        mask = torch.zeros(g, len(s), dtype=torch.bool)
        for j in range(k):
            ss = s[None].expand(g, -1).masked_fill(mask, -1e9)
            lp = lp + torch.log_softmax(ss, 1).gather(1, idx[:, j:j + 1]).squeeze(1)
            mask = mask.scatter(1, idx[:, j:j + 1], True)
        return lp

    def greedy(self, f, k):
        with torch.no_grad():
            return torch.topk(self(f), k).indices.numpy()
