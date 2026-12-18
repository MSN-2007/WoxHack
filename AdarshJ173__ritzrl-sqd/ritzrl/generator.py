"""Symmetry-masked autoregressive generator of occupation strings.

The model walks over the norb spatial orbitals in order and decides occupied /
empty for each. A hard mask forces exactly n_el electrons, so every string it
emits has the right particle number by construction.

Inputs are per-orbital physics features that exist for ANY geometry, so the same
frozen weights can be applied to a bond length never seen in training:
  orbital energy, Hartree-Fock occupation, occupation in the current SQD
  solution, occupation frequency in the noisy samples, how often the orbital is
  occupied among strings already in the subspace, and the bond length.
"""
from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn

N_ORB_FEAT = 7
N_STEP_FEAT = 4


def orbital_features(space, occ_sub, occ_samp, strs) -> np.ndarray:
    norb, n_el = space.norb, space.nelec[0]
    e = np.asarray(space.mo_energy, float)
    e = (e - e[n_el - 1 : n_el + 1].mean())  # centre on HOMO/LUMO gap
    hf = (np.arange(norb) < n_el).astype(float)
    bits = ((np.asarray(strs)[:, None] >> np.arange(norb)) & 1).mean(axis=0)
    pos = np.arange(norb) / norb
    r = np.full(norb, space.r - 1.6)
    return np.stack([e, hf, occ_sub, occ_samp, bits, pos, r], axis=1).astype(np.float32)


class Generator(nn.Module):
    def __init__(self, hidden: int = 64):
        super().__init__()
        self.inp = nn.Sequential(nn.Linear(N_ORB_FEAT + N_STEP_FEAT, hidden), nn.Tanh())
        self.gru = nn.GRUCell(hidden, hidden)
        self.ctx = nn.Linear(N_ORB_FEAT, hidden)  # mean-pooled whole-molecule context
        self.out = nn.Sequential(nn.Linear(hidden + N_ORB_FEAT, hidden), nn.Tanh(), nn.Linear(hidden, 1))

    def forward(self, feats: torch.Tensor, n_el: int, n_samples: int,
                actions: torch.Tensor | None = None, temperature: float = 1.0):
        """Sample (or score given actions) n_samples strings.
        Returns (bits [n, norb] long, logp [n])."""
        norb = feats.shape[0]
        h = torch.tanh(self.ctx(feats.mean(0))).expand(n_samples, -1).contiguous()
        placed = torch.zeros(n_samples)
        prev = torch.zeros(n_samples)
        logp = torch.zeros(n_samples)
        bits = []
        for t in range(norb):
            rem_orb = norb - t
            need = n_el - placed
            step = torch.stack([placed / n_el, need / rem_orb, prev,
                                torch.full_like(prev, t / norb)], dim=1)
            x = torch.cat([feats[t].expand(n_samples, -1), step], dim=1)
            h = self.gru(self.inp(x), h)
            logit = self.out(torch.cat([h, feats[t].expand(n_samples, -1)], dim=1)).squeeze(1)
            logit = logit / temperature
            force1 = need >= rem_orb
            force0 = need <= 0
            p1 = torch.sigmoid(logit)
            if actions is None:
                a = (torch.rand(n_samples) < p1).float()
            else:
                a = actions[:, t].float()
            a = torch.where(force1, torch.ones_like(a), a)
            a = torch.where(force0, torch.zeros_like(a), a)
            free = ~(force1 | force0)
            lp = a * torch.nn.functional.logsigmoid(logit) + (1 - a) * torch.nn.functional.logsigmoid(-logit)
            logp = logp + torch.where(free, lp, torch.zeros_like(lp))
            placed = placed + a
            prev = a
            bits.append(a)
        return torch.stack(bits, 1).long(), logp


def bits_to_int(bits: torch.Tensor) -> np.ndarray:
    b = bits.numpy().astype(np.int64)
    return (b << np.arange(b.shape[1])).sum(axis=1)
