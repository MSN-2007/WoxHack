---
tags:
  - quantum-chemistry
  - sample-based-quantum-diagonalization
  - selected-configuration-interaction
  - benchmark
pretty_name: RitzRL-SQD benchmarks
---

# RitzRL-SQD benchmarks

Every run behind the RitzRL-SQD study, "When Do Quantum Samples Help Selected
Configuration Interaction? A Pre-Registered Benchmark of Learned, Perturbative
and Natural-Orbital SQD". It holds five pre-registered tests of how to choose
which electron configurations a sample-based quantum diagonalization (SQD)
subspace keeps. Each record is one run scored against exact full CI in the
same active space. Nothing here was simulated after the fact; the files are
the raw outputs copied off the RTX 5090 pod on 2026-12-17.

- Code, paper and data scripts: https://github.com/AdarshJ173/ritzrl-sqd
- Interactive explorer: https://adarshj173.github.io/ritzrl-sqd/
- Benchmarks page (all five tests): https://adarshj173.github.io/ritzrl-sqd/benchmarks/
- Paper (IEEE format, with PDF): https://adarshj173.github.io/ritzrl-sqd/paper/
- Model weights: https://huggingface.co/AAJ007/ritzrl-sqd-selector
- Live demo: https://huggingface.co/spaces/AAJ007/ritzrl-sqd

## Results in one place

| Test | Question | Result |
|---|---|---|
| 1 | Does a GRU generator trained on Ritz energy beat plain SQD on held-out N2 bonds? | Failed |
| 2 | Does a GRPO-trained selector beat PT2 selection at 80 strings? | Failed |
| 3 | Does a PT2-free learned proposer beat equal-cost heat-bath CI? | Failed |
| 4 | On real IBM hardware samples, does a fixed-size refinement rule beat PT2 growth? | Passes at 80 strings only; failed at 160 and 240 |
| 5 | Do natural orbitals built from the samples beat PT2 growth on new N2 bonds? | Passed on 6/6, 6/6, 5/6 bonds at 80, 160, 240 strings; wall-clock and quantum-start targets failed |

Errors are in mHa against full CI in the stated active space, not against
experiment. "Chemical accuracy" (1.6 mHa) is used only in that sense.

## Folders

| Folder | Contents |
|---|---|
| `runs/rtx5090-2026-12-17/` | Tests 1 and 2: `matrix_n2.json` (1,358 runs, N2 / cc-pVDZ CAS(10e,12o)), `matrix_h2o.json` (402 runs, H2O 6-31G CAS(8e,10o)), `stats_n2.json` (paired statistics) |
| `runs/rtx5090-2026-12-17-amend3/` | Test 3 (Amendment 3): learned PT2-free proposer `rl3` vs equal-cost heat-bath CI. `a3_n2_80.json` (80 strings), `a3_budget_40_{8,12,20}_10.json` (120, 160, 240 strings), `a3_n2_16.json` (16 orbitals, CAS(10e,16o)), `hb_build.json`, and the trained `rl3_n2/` weights and log |
| `runs/rtx5090-2026-12-17-zeroshot/` | The frozen `rl3` applied with no retraining: `zs_c2h4.json` (ethylene torsion 0-90°, 125 runs) and `zs_formamide.json` (formamide C-N twist 0-90°, 100 runs) |
| `results/v5/raw/` | Test 5: `confirm.json` (confirmatory run, every draw), development runs `natorb_s012.json`, `natorb2_s012.json`, `attain_s0.json`, `trackA_s0.json`, and their logs |
| `results/v5/metrics/` | Test 5: `confirm.md` (verdicts against PREREGISTRATION_V5) and `confirm_summary.json` (per geometry and method: mean, min and max error, lookups, wall seconds) |

Test 4 verdicts (`results/v4/metrics/heldout_verdicts.md`) and its raw runs
are in the GitHub repository under `results/v4/`.

## Test 5: natural orbitals from the samples (confirmatory run)

Grow 80 strings from the samples with PT2, take the natural orbitals of that
subspace, rotate the circuit and draw 10,000 fresh shots in the new basis (a
second circuit run), then select again. A control repeats the whole pipeline
with no rotation, so it uses the same 20,000 shots. Every stage is charged.
Run once from a frozen commit on six new N2/cc-pVDZ bond lengths (1.22 to 3.20
Å) and zero-shot HF and CO (three geometries each), five independent draws
each, 5% independent bit-flip readout noise.

N2, mean error over 6 bonds x 5 draws (mHa):

| Method | 80 | 160 | 240 | lookups at 240 | seconds at 240 |
|---|---|---|---|---|---|
| PT2 growth | 11.250 | 3.982 | 1.479 | 12,545,280 | 31.6 |
| Heat-bath growth | 13.921 | 4.815 | 2.435 | 319,200 | 16.4 |
| Control (no rotation) + heat-bath + ASCI | 10.170 | 3.652 | 1.481 | 2.37M | 23.1 |
| Natural orbitals + PT2 | 9.309 | 2.910 | 1.159 | 15,054,336 | 35.2 |
| Natural orbitals + heat-bath + ASCI | 8.133 | 2.631 | 1.146 | 2.81M | 24.4 |

At 240 strings the natural-orbital method used 22% of PT2's lookups and 0.77
of its wall time. Mean paired gain over PT2 at 240: +0.333 mHa (95% interval
+0.198 to +0.457). On HF and CO at 240 strings: 0.103 mHa against PT2's 0.221.

What failed: it reached half of PT2's wall time within 0.1 mHa on only 1/6 N2
bonds (target 4/6); the quantum samples beat an equal-size classical start by
the pre-registered margin on only 2/6 N2 bonds; heat-bath alone on HF/CO was
0.220 mHa worse than PT2.

## Test 4: refinement on real IBM hardware samples

Bitstrings from IBM's ibm_fez processor, released in the SQD_Alain
repository. Seeds are random halves of one hardware draw, so they are
correlated. A rule passes if it beats PT2 growth by 0.1 mHa on 4 of 5 seeds.

| Run | PT2, 80 | best rule, 80 | rules passing | PT2, 240 | best rule, 240 | rules passing |
|---|---|---|---|---|---|---|
| N2 6-31G, fez | 16.69 | 16.21 | 3/6 | 3.380 | 3.378 | 0/6 |
| N2 6-31G, fezm | 16.91 | 16.22 | 5/6 | 3.376 | 3.375 | 0/6 |
| C2H4 STO-6G, fez | 6.31 | 5.53 | 8/10 | 1.058 | 1.042 | 0/10 |
| C2H4 STO-6G, fezm | 6.28 | 5.54 | 8/10 | 1.058 | 1.042 | 0/10 |
| CO2 STO-6G, fez | 5.47 | 4.56 | 9/10 | 0.388 | 0.388 | 0/10 |

At 160 strings no rule passed on any run; at 240 the largest mean gain was
0.016 mHa.

## Tests 1 to 3 (5% noise, mean error vs FCI in mHa)

N2 CAS(10e,12o), 80 strings, held-out bonds 1.15-2.4 Å: heat-bath CI 13.87,
rl3 14.93, PT2 12.60, plain SQD 22.16. Heat-bath and rl3 each use 63,840
lookups per run against 2,509,056 for PT2 (2.5%). At 240 strings: rl3 2.56,
heat-bath 2.70, PT2 1.81.

16 orbitals (CAS(10e,16o)), 80 strings, at 1.15 / 1.75 / 2.4 Å: heat-bath
23.3 / 52.0 / 82.0, PT2 20.2 / 47.5 / 73.8, rl3 22.2 / 51.3 / 140.2. Heat-bath
uses 149,600 lookups against 76,317,696 for PT2 (0.2%).

Ethylene and formamide (zero-shot): heat-bath CI is within 0.3 mHa of PT2 at
every angle.

## Record schema (Tests 1 to 3)

Each results file is JSON with `refs` (HF, CCSD and FCI energies per geometry),
`budget` (`K0,rounds,per_round`, e.g. `"40,4,10"` = 40 sampled strings plus 4
rounds of 10 = 80), `mean_traj`, optionally `cost_means`, and `records`:

| Field | Meaning |
|---|---|
| `mol` | `N2`, `N2_16`, `H2O`, `C2H4`, `FORMAMIDE` |
| `r` | bond length in Å, or torsion angle in degrees for C2H4 and formamide |
| `p` | sampling noise level (0.0, 0.02, 0.05); `null` for classical SCI |
| `seed` | sampling seed |
| `method` | `hb` heat-bath CI, `rl3` learned proposer, `pt2` PT2 selection, `sci` classical selected CI, `more_shots` plain SQD with more samples, plus `selector`/`generator` arms in Tests 1-2 |
| `e_fci` | exact full-CI energy (Ha) |
| `traj` | list of `[strings in subspace, energy (Ha), error vs FCI (mHa)]`, one entry per round |

The final error of a run is `traj[-1][2]` in mHa. `cost_means` gives the mean
seconds, candidates and matrix-element lookups per run for each method.

In `confirm_summary.json`, `geometries[i].m[method][strings]` is
`[err_mean, err_min, err_max, lookups_mean, wall_s_mean]` over the five draws.
Methods starting `Q:` rerun from an equal-size classical start
(HF + singles + doubles) instead of the quantum samples.

## Reading the data

```python
import json
d = json.load(open("results/v5/metrics/confirm_summary.json"))
for g in d["geometries"]:
    m = g["m"]
    print(g["mol"], g["r"], "PT2", m["pt2"]["240"][0], "NO+HB+ASCI", m["natorb+hb+asci"]["240"][0])
```
