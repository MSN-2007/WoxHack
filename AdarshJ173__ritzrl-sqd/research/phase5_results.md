# Phase 5 results: confirmatory run (PREREGISTRATION_V5)

Run once, from the frozen runner scripts/v5_confirm.py (freeze commit dcff83a, config hash
3401511e...913e), 60/60 jobs finished on 2026-12-17. Full scoreboard: results/v5/metrics/confirm.md.
Per-geometry means, minima, maxima, lookups and wall seconds: results/v5/metrics/confirm_summary.json.
Raw JSON and the built data: HF dataset AAJ007/ritzrl-sqd-benchmarks (results/v5, data/v5c).

## What these numbers are

- Errors are against full CI in the same active space (N2 and CO: 10 electrons in 12 orbitals;
  HF: 8 electrons in 12 orbitals; cc-pVDZ). They are not errors against experiment. "Chemical accuracy"
  (1.6 mHa) below means 1.6 mHa from active-space FCI and nothing more.
- Samples are simulated: a LUCJ state sampled 10,000 times, then each measured qubit flipped
  independently with probability 0.05 (readout-style noise, not a depolarising channel).
- Draws 1000-1004 are independent (new shots, new flips). Every geometry, draw and molecule here was
  generated after the freeze. Development numbers (Phase 5 Track D, research/phase5_log.md) are
  labelled "dev" wherever they appear.
- Every stage is charged: lookups, solves and single-core wall seconds include the natural-orbital
  reference build, the rotation and the simulated second draw.
- Natural-orbital (natorb) and identity-control rows use a second circuit run, 20,000 shots in total
  against 10,000 for the canonical rows. The control repeats the whole pipeline with no rotation, so
  any gain from the extra shots or the restart shows up there.

## N2, 6 new bonds (1.22, 1.52, 1.82, 2.12, 2.48, 3.20 Å) x 5 draws

| Method | 80 strings | 160 | 240 | lookups at 240 | wall s at 240 |
|---|---|---|---|---|---|
| plain SQD | 20.607 | 10.138 | 7.150 | 0 | - |
| PT2 growth | 11.250 | 3.982 | 1.479 | 12,545,280 | 31.6 |
| heat-bath growth | 13.921 | 4.815 | 2.435 | 319,200 | 16.4 |
| heat-bath + ASCI | - | - | 1.481 | 2,305,536 | 24.1 |
| attain (hybrid) | 9.880 | 3.595 | 1.487 | 24.0M | 103.5 |
| control + PT2 (20k shots, no rotation) | - | - | 1.479 | 15,054,336 | 32.0 |
| natorb + PT2 (hybrid) | 9.309 | 2.910 | 1.158 | 15,054,336 | 35.2 |
| control + heat-bath | - | - | 2.435 | 383,040 | 17.3 |
| natorb + heat-bath | - | - | 1.593 | 383,040 | 18.6 |
| control + heat-bath + ASCI | - | - | 1.481 | 2,369,376 | 23.1 |
| natorb + heat-bath + ASCI (PT2-free) | 8.133 | 2.631 | 1.146 | 2,808,461 | 24.4 |

Mean error in mHa, averaged over 6 bonds x 5 draws. "-" means not reported at that budget.

Per bond at 240 strings (mean of 5 draws, mHa):

| Bond (Å) | PT2 | natorb+HB+ASCI | lookups (PT2 / natorb+HB+ASCI) | wall s (PT2 / natorb+HB+ASCI) |
|---|---|---|---|---|
| 1.22 | 0.388 | 0.314 | 12.5M / 2.39M | 20.1 / 18.1 |
| 1.52 | 0.907 | 0.556 | 12.5M / 2.26M | 23.2 / 22.5 |
| 1.82 | 1.904 | 1.428 | 12.5M / 2.77M | 31.5 / 26.5 |
| 2.12 | 2.853 | 2.466 | 12.5M / 4.15M | 39.5 / 31.3 |
| 2.48 | 2.600 | 2.081 | 12.5M / 3.02M | 45.0 / 25.3 |
| 3.20 | 0.221 | 0.031 | 12.5M / 2.26M | 30.1 / 22.7 |

## Scoreboard (pre-registered rules, each judged on its own)

| Target | Candidate | Result | Verdict |
|---|---|---|---|
| T1 at 80 | natorb+HB+ASCI | 6/6 bonds, mean gain +3.116 mHa [95% CI +1.971, +4.185] | PASS |
| T1 at 160 | natorb+HB+ASCI | 6/6, +1.351 [+0.640, +2.101] | PASS |
| T1 at 240 | natorb+HB+ASCI | 5/6, +0.333 [+0.198, +0.457]; 1.22 Å gains only +0.073 | PASS |
| T1 | natorb+PT2 (hybrid) | 6/6, 6/6, 5/6 at 80/160/240 | PASS |
| T1 | attain (hybrid, Track C) | 5/6 at 80; 2/6 at 160; 0/6 at 240 (-0.008) | PASS at 80, FAIL at 160 and 240 |
| Stretch | natorb+HB+ASCI mean at 240 <= 1.60 mHa | 1.146 | PASS |
| T3 | natorb+HB: <= 5% of PT2 lookups, within 0.2 mHa | 3.05% of lookups, +0.114 mHa | PASS |
| T3 | heat-bath alone | 2.54% of lookups, +0.956 mHa | FAIL |
| T4 | natorb+HB: <= 0.5x PT2 wall, within 0.1 mHa, >= 4/6 | 1/6 (ratios 0.40x-0.80x) | FAIL |
| T5 | natorb vs no-rotation control | control equals canonical on every job; natorb lower for every selector | reported |
| Q | quantum start vs classical HF+singles+doubles start | natorb+HB+ASCI helps on 2/6 bonds; PT2 on 1/6 | does not show quantum value |

Within a bond, natorb+HB+ASCI is lower than PT2 on 5 of 5 draws at every bond and budget; the one
240-string bond that misses T1 (1.22 Å) misses the 0.1 mHa margin, not the sign.

## HF and CO zero-shot (T6): 6 geometries x 5 draws

HF 0.917, 1.376, 1.834 Å and CO 1.128, 1.692, 2.256 Å, chosen at the freeze, never seen before.

| Method | 80 | 160 | 240 | lookups at 240 | wall s at 240 |
|---|---|---|---|---|---|
| PT2 growth | 4.112 | 0.796 | 0.221 | 8,722,890 | 17.0 |
| heat-bath growth | - | - | 0.706 | 288,880 | 7.6 |
| natorb + heat-bath | - | - | 0.441 | 346,656 | 10.2 |
| natorb + PT2 | 2.071 | 0.486 | 0.098 | 10,467,468 | 21.1 |
| natorb + HB + ASCI | 1.931 | 0.401 | 0.103 | 1,643,328 | 12.8 |
| attain | 3.873 | 0.774 | 0.222 | - | - |

- T1 (natorb+HB+ASCI): 6/6 at 80 (+2.180), 6/6 at 160 (+0.394), 2/6 at 240 (FAIL; gains
  +0.04 to +0.35 mHa where PT2 is already at 0.05-0.55 mHa).
- T1 (natorb+PT2): 6/6, 5/6, 2/6. attain: 2/6, 1/6, 0/6 (FAIL).
- T3 (natorb+HB): 3.97% of lookups but +0.220 mHa (FAIL). T4: 0/6 (FAIL). Q: 0/6.
- No-rotation controls equal canonical here too.

## Reading

- The gain is the basis. Natural orbitals built from the quantum samples, with no FCI input, lower
  the error for every selector; the 20,000-shot control with no rotation changes nothing. So the
  second circuit run is a real cost (double the shots) that buys the gain only together with the
  rotation.
- The PT2-free path (natorb+HB+ASCI) matches or beats exact-PT2 growth at 22% of its lookups on N2
  (2.81M vs 12.5M) and runs 0.77x its wall time. It does not reach the pre-registered 0.5x wall bar.
- The quantum start is not what helps: against a classical HF+singles+doubles start of the same
  size it fails the pre-registered test (lower by 0.1 mHa on 4/5 draws) on 4 of 6 N2 bonds and on
  all 6 HF/CO geometries. On 1.52 and 2.12 Å the classical start has the lower mean.
- Dev numbers (Track D, 5 dev bonds x 3 correlated seeds): PT2 1.797, natorb+HB+ASCI 1.300 at 240.
  The confirmatory gain (+0.333) is smaller than the dev gain (+0.497).
