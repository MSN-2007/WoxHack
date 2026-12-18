# Phase 4 diagnostics

Status: development data only. Every number below comes from a run logged in `research/phase4_log.md`.
No held-out data was used. The held-out hardware runs are reported separately once they finish.

Setup unless stated: N2/cc-pVDZ CAS(10e,12o), 792 closed-shell strings per spin, 5% independent bit-flip noise on every measured qubit (ritzrl/sqd.py noisy_samples),
bonds 1.15/1.45/1.75/2.05/2.40 Å (now development geometries), seeds 0-4, float64, variational guard on.
Pod run: RTX 5090 pod c6pk8sc5r4zg2p, 48 vCPU, commit 861b7cf, `scripts/v4_swapgrid.py`, 25 workers, 548 s.
Full tables: `results/v4/metrics/swapgrid_n2dev.md` and `hw_dev.md` on the HF dataset
`AAJ007/ritzrl-sqd-benchmarks`, path `runs/rtx5090-2026-12-17-v4/`.

## Caveats first

1. Seeds are random halves of one sample set. Starts overlap 37-40 of 40 strings across seeds, so seeds
   are correlated. "k of 25 runs" counts are not 25 independent trials.
2. Pod and local machine generate samples differently (about 0.1 mHa apart at 80 strings). The pod's
   PT2 mean at 80 strings is 11.89 mHa; the v3 headline (12.60) came from another sample generation. Compare
   like with like only.
3. Rule costs below are the refinement cost only. Matched total cost = growth cost + refinement cost.

## 1. Fixed-size swap headroom (25 runs per size)

Mean error vs FCI (mHa). "wins" = runs where the rule is at least 0.1 mHa below PT2 growth at the same size.

| Strings | plain SQD | PT2 growth | PT2 + PT2 swap (wins) | PT2 + CEN2 swap (wins) | heat-bath | HB + ASCI keep-top | HB + PT2 swap (wins) | HB + HB swap |
|---|---|---|---|---|---|---|---|---|
| 80 | 24.96 | 11.89 | 10.79 (16/25) | 10.79 (16/25) | 13.56 | 11.18 | 10.86 (13/25) | 12.04 |
| 160 | 10.83 | 3.91 | 3.87 (5/25) | 3.86 (5/25) | 5.00 | 3.91 | 3.86 (5/25) | 4.80 |
| 240 | 8.54 | 1.80 | 1.78 (0/25) | 1.78 (0/25) | 2.70 | 1.79 | 1.78 (0/25) | 2.63 |

Per bond at 80 strings (mean of 5 seeds): the gain is concentrated at the stretched bond.

| Bond (Å) | PT2 growth | PT2 + PT2 swap | gain |
|---|---|---|---|
| 1.15 | 3.58 | 3.54 | 0.04 |
| 1.45 | 6.94 | 6.80 | 0.14 |
| 1.75 | 13.54 | 13.39 | 0.15 |
| 2.05 | 16.70 | 16.44 | 0.26 |
| 2.40 | 18.70 | 13.79 | 4.91 |

**Answer to "is there meaningful swap headroom at 240 strings?"** No. PT2 growth is already at the swap fixed
point on every bond (largest gain 0.06 mHa at 2.40 Å). At 160 strings the only gain is at 2.40 Å (0.25 mHa).
Headroom exists at 80 strings, and mostly at 2.40 Å.

## 2. Wall-clock and screening cost of the swap (pod, mean per run)

| Strings | Rule | solves | solve s (warm) | solve s (cold) | scoring s | lookups |
|---|---|---|---|---|---|---|
| 80 | PT2 growth (reference) | 5.0 | 1.4 | - | 2.7 | 2,509,056 |
| 80 | PT2 swap after PT2 growth | 6.3 | 2.1 | 4.1 | 4.3 | 3,964,308 |
| 80 | CEN2 swap (hb8 pool) | 6.1 | 2.0 | - | 12.6 | 5,646,093 |
| 240 | PT2 growth (reference) | 21.0 | 15.8 | - | 13.0 | 12,545,280 |
| 240 | PT2 swap after PT2 growth | 5.8 | 6.7 | 17.5 | 3.2 | 3,638,131 |
| 240 | CEN2 swap (hb8 pool) | 5.0 | 6.3 | - | 8.5 | 4,714,292 |

- Warm-started solves (previous vector mapped into the new space) give the same energies and are 2.0x
  faster at 80 strings and 2.6x faster at 240 strings than fresh diagonalisation.
- At 80 strings, PT2 growth plus a PT2 swap costs 6.47M lookups in total, 2.6x PT2 growth alone.
- CEN2 costs about 3x the scoring time of PT2 for the same or slightly worse selections.

## 3. Deterministic baselines, at matched total cost (80 strings)

| Method | mean err | total lookups | total s (solve + score) |
|---|---|---|---|
| PT2 growth | 11.89 | 2.51M | 4.1 |
| HB growth + ASCI keep-top | 11.18 | 1.80M | 4.2 |
| HB growth + HB swap | 12.04 | 0.18M | 3.5 |
| HB growth + PT2 swap | 10.86 | 4.58M | 8.7 |
| PT2 growth + PT2 swap | 10.79 | 6.47M | 10.5 |

- An ASCI-style keep-top step after heat-bath growth beats PT2 growth by 0.71 mHa on average at 72% of its
  lookups. ASCI (1603.02686, 1807.00821) is prior art, so this is a baseline any learned rule must beat.
- Heat-bath growth plus a heat-bath swap lands within 0.15 mHa of PT2 growth at 7% of its lookups.
  Target C asks for 5% and within 0.2 mHa, so this baseline already sits close to Target C at 80 strings.
- CEN2 (2611.12672) as a swap ranker matches PT2 ranking here; it does not add a gain.

## 4. Where heat-bath loses to PT2: candidates or ranking?

Local run, 3 bonds x 3 seeds (8 complete runs), PT2 ranking restricted to heat-bath pools.

| Strings | PT2 | PT2 in top-8 pool | PT2 energy share in top-8 pool | recall@50 |
|---|---|---|---|---|
| 80 | 12.16 | 12.16 | 97.4% | 100% |
| 160 | 4.11 | 4.10 | 92.4% | 95% |
| 240 | 1.83 | 1.87 | 87.4% | 91% |
| 400 | 0.31 | 0.40 | 72.3% | 74% |

- Restricting PT2 to the top-8 pool costs at most 0.04 mHa up to 240 strings, while heat-bath trails PT2 by
  0.9 mHa at 240 strings (pod: 2.70 vs 1.80). So about 95% of the heat-bath gap is ranking, not candidate
  generation. This reverses the 09:18 hypothesis in the log.
- Candidate loss starts to matter at 400 strings (0.09 mHa); top-32 parents remove it (0.31).

## 5. Oracle headroom (local, 2.40 Å, seed 0)

| Strings | FCI-weight top-B oracle | PT2 growth | PT2 + swap |
|---|---|---|---|
| 40 | 30.52 | 50.10 | 25.04 |
| 80 | 20.57 | 16.74 | 13.60 |
| 120 | 11.46 | 9.98 | 9.29 |
| 160 | 7.68 | 6.27 | 6.00 |
| 240 | 3.48 | 3.03 | 3.02 |

The FCI-weight oracle is not optimal: PT2 growth beats it from 80 strings up. It is therefore not an upper bound
on what selection can gain, and is reported only as a reference.

## 6. Real IBM hardware data, development molecules

Source: AlainChance/SQD_Alain (MIT, Zenodo 10.5281/zenodo.25308584), IBM fez/fez-manual runs. Hamiltonians rebuilt
and checked: SCF within 1e-6 Ha and FCI within 0.0000 mHa of the upstream reference for all 7 systems used.
Seeds are half-shot subsamples. H2O 6-31G (1,287 strings) and CH2 singlet 6-31G (715 strings), 5 seeds each.

| Strings | plain SQD | PT2 growth | PT2 + PT2 swap | heat-bath | HB + keep-top | HB + PT2 swap | HB + HB swap |
|---|---|---|---|---|---|---|---|
| 80 | 10.25 | 2.37 | 2.32 | 3.19 | 2.56 | 2.33 | 2.85 |
| 160 | 5.51 | 0.46 | 0.46 | 1.03 | 0.52 | 0.47 | 0.89 |
| 240 | 2.88 | 0.13 | 0.13 | 0.31 | 0.14 | 0.13 | 0.28 |

- On real hardware samples, classical growth from the samples cuts plain SQD error 4-22x.
- No refinement rule beats PT2 growth by 0.1 mHa on any development run at 160 or 240 strings.

## 7. What this means for the Phase 4 plan

- Swap refinement (Arch E) only has room at small sizes and stretched bonds. At 240 strings it is exhausted.
- The heat-bath gap is a ranking problem. A learned or physics ranker (Arch B) applied to the existing top-8 pool
  is the only route that could close it cheaply; candidate generation (Arch A) is not the bottleneck below 400 strings.
- Every learned rule must beat ASCI keep-top and HB+HB swap at matched total cost, not just PT2 growth.
