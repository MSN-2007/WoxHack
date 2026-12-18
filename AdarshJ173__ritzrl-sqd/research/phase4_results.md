# Phase 4 results: held-out IBM hardware runs (PREREGISTRATION_V4 Part 1)

Written 2026-12-17 after every held-out run finished once. The criteria below were frozen at
861b7cf before any method touched these runs. Full per-rule tables: results/v4/metrics/heldout_verdicts.md
(made by scripts/v4_heldout_verdict.py). Raw JSON: HF dataset AAJ007/ritzrl-sqd-benchmarks, folder
results/v4 (sha256 in results/SHA256_RAW_phase4_5.txt).

## What was run

- Samples: real IBM hardware bitstrings from AlainChance/SQD_Alain (ibm_fez runs). Five held-out jobs:
  N2/6-31G (16 orbitals) from two fez runs ("fez", "fezm"), C2H4/STO-6G from the same two runs, CO2/STO-6G.
- Seeds 0-4 are random halves of one hardware draw (correlated, not independent draws).
- Budgets K = 80, 160, 240 strings. Errors are against active-space FCI, in mHa.
- Rules: plain SQD, PT2 growth, heat-bath growth (top-8 parents), and from each grown set the fixed-size
  rules keep_top (ASCI), swap_pt2, swap_hb and (C2H4, CO2 only) swap_cen2hb.

## Criteria (quoted from the pre-registration)

- R1: a rule beats PT2 growth if its error is lower by at least 0.1 mHa on at least 4 of 5 seeds.
- R2: the same against ASCI keep_top from the same start.
- R3: cost (solves, lookups, seconds). A rule that wins only at higher cost is reported as such.

## Verdicts

| Job | K=80 R1 | K=80 R2 | K=160 R1 | K=160 R2 | K=240 R1 | K=240 R2 |
|---|---|---|---|---|---|---|
| N2 fez | swap rules pass; keep_top 3/5 | swap_pt2 PASS (+0.273), hb+swap_pt2 PASS | none | none | none | none |
| N2 fezm | swap and keep_top pass | swap_pt2 PASS (+0.273), hb+swap_pt2 PASS | none | none | none | none |
| C2H4 fez | keep_top, swap_pt2, cen2hb pass | swap_pt2 FAIL (-0.181); hb rules +0.013 FAIL | none | hb+swap_pt2 and hb+swap_cen2hb PASS vs hb+keep_top | none | none |
| C2H4 fezm | same as fez | same as fez | none | same as fez | none | none |
| CO2 fez | all keep_top and swap rules pass | swap_pt2 PASS (+0.135), cen2hb PASS, swap_hb FAIL (-0.414) | none | hb+swap_pt2 and hb+swap_cen2hb PASS vs hb+keep_top | none | none |

Plain reading: R1 passes only at 80 strings. At 160 and 240 strings no rule is 0.1 mHa better than
PT2 growth on any held-out job. The R2 passes at 160 strings beat heat-bath keep_top, not PT2.

## Mean errors (mHa) and cost

Cost convention (scripts/v4_swapgrid.py): a rule's lookups and seconds are what the refinement adds
on top of the growth that produced its starting set. Total cost of "pt2+rule" is the PT2 row plus
the rule row; total cost of "hb+rule" is the heat-bath row plus the rule row.

| Job | K | PT2 | heat-bath | best rule (mean) | PT2 growth lookups | added by best rule |
|---|---|---|---|---|---|---|
| N2 fez | 80 | 16.694 | 19.630 | hb+swap_pt2 16.208 | 76.3M | 99.2M (on 150k hb) |
| N2 fez | 240 | 3.380 | 3.761 | pt2+swap_pt2 3.378 | 381.6M | 114.5M |
| C2H4 fez | 80 | 6.314 | 7.567 | pt2+swap_cen2hb 5.534 | 36.1M | 46.0M |
| C2H4 fez | 240 | 1.058 | 1.837 | pt2+swap_pt2 1.042 | 180.4M | 63.1M |
| CO2 fez | 80 | 5.474 | 7.872 | pt2+swap_cen2hb 4.561 | 7.45M | 21.4M |
| CO2 fez | 240 | 0.388 | 0.868 | no rule changes PT2 | 37.3M | - |

R3 (cost):
- Every R1 win at 80 strings is a refinement added after growth, so it costs more than PT2 growth
  alone. Most add more than PT2 growth itself: N2 fez pt2+swap_pt2 adds 114.5M lookups to 76.3M.
- One add-on is cheap: pt2+swap_hb adds about 240k lookups (0.3% of PT2 growth) and beats PT2 by
  +0.37 and +0.58 mHa on the two N2 runs (4/5, 5/5) and by +0.34 on CO2 (5/5). It loses to
  keep_top on CO2 (-0.414) and does nothing on C2H4 (+0.02).
- From heat-bath growth (150k lookups on N2), hb+swap_pt2 at 80 strings reaches 16.21 mHa against
  PT2's 16.69, but only by adding 99M lookups, more than PT2 growth itself.
- At 160 and 240 strings every rule adds cost and none improves on PT2 growth by 0.1 mHa.

## Deviations (logged before any held-out output; research/phase4_log.md 10:24 and 10:40)

- The N2 6-31G held-out jobs ran only the rules the criteria use: CEN2 swap and the cold-start swap
  were dropped to fit the compute budget. C2H4 and CO2 ran the full rule set.
- One N2 attempt was aborted before it printed any output (results/v4/raw/hw_heldout_n2_aborted_nooutput.log)
  and rerun once with the reduced rule set.
- Seeds are halves of one hardware draw, so the 4/5 sign count overstates independence. Phase 5 uses
  independent draws instead.
