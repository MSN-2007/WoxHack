# Pre-registration, Phase 5

Written 2026-12-17 10:55 UTC on branch `phase5`, before any Phase 5 confirmatory data exists.
Phase 4 (PREREGISTRATION_V4.md, branch `phase4-final`, held-out hardware runs still in progress)
is not changed by this file. Phase 4 Part 2 was never run; its untouched N2 bonds move here.

## What counts as development

Everything already generated or inspected is development data and may be used to tune anything:

- N2/cc-pVDZ CAS(10e,12o) bonds 0.90, 1.00, 1.15, 1.30, 1.45, 1.60, 1.75, 1.90, 2.05, 2.20, 2.40,
  2.60, 2.80, 3.00 Å, all noise levels, all seeds.
- N2 CAS(10e,16o) at 1.15, 1.75, 2.40 Å; C2H4 torsion and formamide runs from v3.
- Hardware samples H2O and CH2 (AlainChance/SQD_Alain, development split of Phase 4).
- Any training corpus built from other molecules (H4, H6, LiH, BeH2, ...), generated later.

## Confirmatory set (locked)

Config hash (sha256 of the sorted JSON below): `3401511e2420c338cb56d8676130338c13b64defa12f304945aa70b9e86c913e`

```json
{"budgets": [80, 160, 240], "bonds_A": [1.22, 1.52, 1.82, 2.12, 2.48, 3.20],
 "draws": [1000, 1001, 1002, 1003, 1004],
 "mol": "N2/cc-pVDZ CAS(10e,12o)",
 "noise": "independent bit-flip p=0.05 per measured qubit",
 "zero_shot": {"CO": "same", "HF": "cc-pVDZ 12-orbital active space, 3 bonds from build script (equilibrium, 1.5x, 2x)"}}
```

- 1.22-2.48 Å interpolate between development bonds; 3.20 Å extrapolates past the longest one.
- Noise is the code's model (ritzrl/sqd.py `noisy_samples`): every measured qubit flipped
  independently with probability 0.05. It is a readout-error model, not a depolarising channel.
- Draws are independent: each draw seed calls `noisy_samples` afresh (new shots, new flips). The
  half-shot subsampling used through Phase 4 (correlated seeds) is not used here.
- HF and CO are zero-shot: no tuning, training or inspection on them before the freeze.
- No confirmatory geometry, draw or molecule is generated before the freeze commit. A leakage test
  (tests/test_v5_split.py) fails if any confirmatory bond is within 0.01 Å of a development bond
  or if a training corpus file names N2 at a confirmatory bond, CO or HF.

## Methods and freeze

Every method is frozen by a recorded commit hash in research/phase5_log.md before the confirmatory
run. The confirmatory run happens once. Failed runs are reported. Baselines run on the same starts:
plain SQD, PT2 growth, heat-bath growth (top-8 parents), heat-bath + ASCI keep-top, heat-bath +
heat-bath swap, heat-bath + PT2 swap, PT2 + PT2 swap. Methods that use exact PT2 anywhere are labelled
as hybrids and kept apart from PT2-free methods.

## Scoreboard (each column judged on its own; one win never stands in for another)

| Target | Question | Pass rule |
|---|---|---|
| T1 fixed K | Lower error than PT2 growth at the same string count | Per geometry: seed-paired mean lower by >= 0.1 mHa and lower on >= 4/5 draws; pass on >= 4/6 geometries at that budget. Stretch: mean <= 1.60 mHa at 240 |
| T3 screening cost | Near-PT2 error at a fraction of its lookups | Total lookups (all stages) <= 5% of PT2's, mean error within 0.2 mHa of PT2 at 240; report the 1/2.5/5/10/25/50/100% sweep |
| T4 wall-clock | Real speed, everything charged | End-to-end seconds <= 0.5x PT2, mean error within 0.1 mHa, on >= 4/6 geometries |
| T5 representation | Better orbitals or non-Cartesian determinant sets | Reported in its own table; the classical baselines get the same orbitals and representation; orbital transforms and resampling are charged |
| T6 transfer | Frozen method on HF and CO | T1 or T3 rule on >= 4/6 zero-shot geometries |
| Q quantum value | Do noisy quantum starts help? | Winner rerun from an equal-size classical HF+singles+doubles start and with shot-count features removed; quantum start "helps" if lower by >= 0.1 mHa on >= 4/5 draws |

Lookup convention (unchanged from Phase 4): exhaustive PT2 is charged (outside + inside strings)^2
per round; heat-bath is charged its integral reads; a determinant used in a partial H*psi is
charged all its connections (2 singles + 2 same-spin doubles + opposite-spin pairs); a diagonal
energy is charged 2 n_el when updated from a parent.

## Statistics

Seed-paired differences per geometry, bootstrap 95% intervals over draws grouped by geometry, sign
test per geometry. All runs float64; every energy is checked against E_FCI - 1e-9 Ha (run halts on
violation). Larger active spaces without FCI are labelled with their reference method.

## Money

Only the existing RunPod pod c6pk8sc5r4zg2p and its existing balance. No new hardware or services.
