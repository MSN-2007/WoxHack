---
tags:
  - quantum-chemistry
  - sample-based-quantum-diagonalization
  - reinforcement-learning
  - configuration-interaction
library_name: pytorch
datasets:
  - AAJ007/ritzrl-sqd-benchmarks
---

# RitzRL-SQD selector (rl3)

A small learned proposer that picks which electron configurations to add to a
sample-based quantum diagonalization (SQD) subspace. It was trained as the
third pre-registered test in the RitzRL-SQD study. **The test failed**: at equal
screening cost the model does not beat classical heat-bath configuration
interaction (HCI). This card reports that result as measured.

The study went on to two more pre-registered tests that do not use this
model; see "Where this model stands" below.

- Code, paper and data: https://github.com/AdarshJ173/ritzrl-sqd
- Interactive explorer: https://adarshj173.github.io/ritzrl-sqd/
- Paper (IEEE format, with PDF): https://adarshj173.github.io/ritzrl-sqd/paper/
- Benchmarks: https://huggingface.co/datasets/AAJ007/ritzrl-sqd-benchmarks
- Live demo: https://huggingface.co/spaces/AAJ007/ritzrl-sqd

## What is in this repo

| File | What it is |
|---|---|
| `amendment3_rl3/model.pt` | `Policy3` weights (PyTorch state dict, 23 KB) |
| `amendment3_rl3/train_log.json` | Arguments and per-step GRPO log of the training run |

SHA-256 of `model.pt`: `5e33e47f326c71d9b3926a93571b0aae94d165047bc33c01cc9fcf9194808aed`

## Model

`Policy3` (in `ritzrl/rl3.py`) scores each heat-bath candidate string as

    s = beta * z(log heat-bath score) + MLP(cheap features)

The MLP is 2 hidden layers of 64 with SiLU. Its last layer starts at zero, so
at step 0 the policy is exactly heat-bath CI. It never calls PT2, so it touches
the same number of matrix elements as heat-bath CI.

Training: GRPO, 120 steps, batch 6 starts x group 8, learning rate 0.003, 48 CPU
workers on one RTX 5090 pod. Training bonds N2 r = 1.0, 1.3, 1.6, 1.9, 2.2 Å;
noise 2% and 5%; seeds 100-103. Evaluation bonds 1.15, 1.45, 1.75, 2.05, 2.4 Å
were never seen in training.

## Results (N2 / cc-pVDZ, CAS(10e,12o), 5% sampling noise, error vs FCI in mHa, mean over 5 seeds)

80 strings (budget `40,4,10`):

| r (Å) | heat-bath CI | rl3 (this model) | PT2 selection | plain SQD |
|---|---|---|---|---|
| 1.15 | 4.18 | 4.60 | 3.57 | 10.47 |
| 1.45 | 7.96 | 7.58 | 7.23 | 11.58 |
| 1.75 | 16.12 | 15.15 | 13.41 | 18.28 |
| 2.05 | 19.22 | 20.84 | 18.40 | 28.83 |
| 2.40 | 21.89 | 26.46 | 20.37 | 41.63 |
| mean | 13.87 | 14.93 | 12.60 | 22.16 |

Screening cost per run: heat-bath CI and rl3 63,840 lookups; PT2 2,509,056
(heat-bath is 2.5% of PT2).

240 strings (budget `40,20,10`): rl3 mean 2.56 mHa, heat-bath 2.70, PT2 1.81.

16 orbitals (CAS(10e,16o), 80 strings, 5% noise) at 1.15 / 1.75 / 2.4 Å:
heat-bath 23.3 / 52.0 / 82.0, PT2 20.2 / 47.5 / 73.8, rl3 22.2 / 51.3 / 140.2 mHa.
Heat-bath and rl3 screen 149,600 determinants per run against PT2's 76,317,696
(0.2%).

Frozen transfer with no retraining (6-31G frontier windows, 5% noise): on
ethylene torsion (CAS(12e,12o)) and the formamide C-N twist (CAS(10e,12o)),
heat-bath CI stays within 0.3 mHa of PT2 at every angle, so there is no gap
for a learned proposer to close.

## Where this model stands

After Test 3 the study stopped training selectors and tested classical rules
instead. On real IBM ibm_fez samples (Test 4), fixed-size refinement rules
beat PT2 growth only at 80 strings, never at 160 or 240. The rule that did
pass (Test 5) changes the orbital basis rather than the ranking: natural
orbitals built from the samples, a fresh draw in that basis, then heat-bath
selection with an ASCI step reached 1.146 mHa against PT2 growth's 1.479 on six
new N2 bonds at 240 strings, with 22% of the lookups. That result needs no
learned model. Details are in the dataset card and on the benchmarks page.

## Intended use

Research on configuration selection inside SQD and selected CI. It is not a
general chemistry model, it was trained on one molecule, and it should not be
used to claim accuracy beyond the numbers above.

## How to load

```python
import torch
from ritzrl.rl3 import Policy3
m = Policy3()
m.load_state_dict(torch.load("amendment3_rl3/model.pt", map_location="cpu"))
```
