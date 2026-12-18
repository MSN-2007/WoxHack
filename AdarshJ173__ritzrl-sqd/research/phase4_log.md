# Phase 4 log

Times are UTC, 2026-12-17.

## 09:15 Start
- Saved the verified v3 state at 29bd97b as branch `v3-baseline`. The proxy refuses tag pushes.
- Old held-out bonds 1.15/1.45/1.75/2.05/2.40 Å are development data from now on.

## 09:18 Diagnostics running on CPU (4 cores)
- `scripts/v4_diagnostics.py grow`: pt2, hb, and PT2 ranking restricted to heat-bath pools with 8, 32 and all parents. 3 bonds x 3 seeds, to 400 strings.
- Then a 5-seed hb/pt2 reproduction to 240 strings on all 5 bonds.
- Hypothesis: most of the hb-to-PT2 gap is candidate generation (strings outside the top-8 pool), not ranking.

## 09:20 First Arch E probe
- N2 1.75 Å, seed 0, 5% noise, 60 strings: PT2 growth 19.675 mHa. Fixed-size swap (drop 5 lightest, add top-5 PT2) 18.662 mHa. Same size, 1.01 mHa lower.
- Prior art: ASCI (1603.02686) and the refinement in 2612.20207 also keep a fixed-size set and drop old determinants. A swap step is not new by itself.

## 09:25 RunPod
- Balance $2.24 (prepaid). Pod c6pk8sc5r4zg2p EXITED. $0.69/h, so about 3.2 h of GPU left. No GPU used in Phase 4 yet.

## Reproduction caveat
- This machine's samples differ from the pod's: at 1.75 Å, seed 0, 80 strings, local hb 15.682 vs pod 15.56 mHa, local pt2 13.374 vs pod 13.30. e_fci identical. Local numbers are compared to local numbers only.

## 09:44 Refinement module (ritzrl/v4/refinement.py)
- Asked for (his 09:40 message): multi-seed swap headroom with wall-clock cost, warm vs cold solves; 240 strings on every bond; a deterministic ASCI/CEN2-style baseline before any learned policy.
- Smoke test, N2 2.4 Å, seed 0, from the 40-string start (50.10 mHa), all numbers from one run:

| Rule | Error (mHa) | Solves | Lookups | Seconds cold | Seconds warm |
|---|---|---|---|---|---|
| ASCI-style keep-top | 25.29 | 4 | 2,509,056 | 23.9 | 11.8 |
| swap, PT2 ranking | 25.04 | 8 | 5,018,112 | 48.6 | 22.8 |
| swap, heat-bath ranking | 30.24 | 8 | 127,680 | 46.2 | 21.5 |

- Warm start gives the same energies (to 1e-6 mHa) at about half the time. Machine was loaded by other runs, so seconds are rough.

## 09:52 UTC: CEN2 baseline and swap grid
- CEN2 implemented from 2611.12672 Supp. Eqs. S7-S10 (two signed propagation steps inside a fixed determinant pool, baseline held fixed), summed to strings like PT2. Paper's own number checked: CEN2 over the HCI pool gains at most 0.44 mHa over ordinary EN (H12, 1.7 Å).
- First check, N2 2.4 Å seed 0, 40-string start (50.10 mHa), add 10 strings: PT2 34.36, CEN2 35.88, CEN2 on the hb8 pool 35.88 mHa. Top-10 overlap with PT2: 8/10. CEN2 costs 3 sigma builds vs 1.
- Swap-grid smoke test at 50 strings (2.4 Å, seed 0), all from the grown sets: PT2 growth 34.36 -> swap_pt2 20.95, keep_top 20.96, swap_cen2hb 21.14, swap_hb 23.33. Cold vs warm solve seconds 3.96 vs 1.61 for the same 8 solves. Scoring seconds (4.7 PT2, 17.0 CEN2) now logged separately.
- Launched swapgrid_s012: 5 bonds x seeds 0-2, checks 80 and 240, 2 workers, alongside the running loss split and oracle.

## 09:58-10:20 Real hardware data and the RTX 5090 pod
- His ask (09:58): use real data. Source found: AlainChance/SQD_Alain (MIT, Zenodo 10.5281/zenodo.25308584), IBM fez SQD bitstrings. Read with a restricted unpickler (no arbitrary objects).
- Split pre-registered in PREREGISTRATION_V4.md (Amendment R1) and frozen at 861b7cf before any method touched the held-out runs.
- His ask (10:04): use the RTX 5090. Pod restarted 10:06 with auto-stop at 13:00. The old v3 start script was stopped (it exited the container once; start command changed to `sleep infinity`). `scripts/pod_v4.sh` runs everything.
- 10:10 all 7 hardware Hamiltonians rebuilt on the pod; FCI matches upstream to 0.0000 mHa (N2 6-31G: 16 orbitals, 88 s).
- 10:18 N2 development grid done (25 runs, 548 s). 10:17 H2O + CH2 development hardware runs done (10 runs, 511 s).
- Local duplicates of those runs were stopped.
- Finding: the heat-bath gap at 240 strings is about 95% ranking, not candidate generation (reverses the 09:18 hypothesis). Swap headroom is gone at 240 strings. Details in phase4_diagnostics.md.

## 10:24 Protocol note on the held-out runs
- The Part 1 freeze says held-out runs are executed by scripts/pod_v4.sh. To use idle cores, I stopped that script after stage 1 started and launched its stage-2 command (N2 6-31G held-out) from /root/rest.sh with the identical arguments, in parallel with the CO2/C2H4 held-out job. Methods, settings and seeds are unchanged; each held-out run still executes once.
- 10:27 Launched the candidate-vs-ranking split on all 5 development bonds x 5 seeds on the pod (grow_n2dev), to replace the 3x3 local run in diagnostics section 4.

## 10:40 N2 6-31G held-out: compute budget change (before any held-out output)
- Timed on the pod: one PT2 scoring pass on N2 6-31G (4,368 strings, 16 orbitals) takes 52 s on 1 thread, 28 s on 4. The frozen job runs about 200 such passes per run, so 10 runs need about 3 h, past the pod's 13:00 auto-stop and the remaining RunPod balance.
- Change, made before any N2 6-31G held-out job had finished or printed: rerun it with only the refinement rules the Part 1 criteria use (ASCI keep-top for R2, PT2 swap and heat-bath swap), dropping the CEN2 swap (3x the scoring cost; matched PT2 swap on every development run) and the cold-start swap (same energies as the warm swap, timing only). Same seeds, budgets, m, iterations and start. 3 threads per run.
- Added `--rules` to scripts/v4_swapgrid.py (filter only; default runs every rule).
- Stopped the full loss-split job (grow_n2dev, 24/125 done) to free cores for the held-out runs.

## 10:40 Arch B probe: does an energy denominator fix heat-bath ranking? (pod, seed 0, 5 bonds)
- hb_en = (heat-bath score)^2 / gap and hb_sum_en = sum over parents of squared terms / gap, gap = diagonal energy of |x,x> minus E. Same top-8 pool as hb. Lookups counted include norb^2 per candidate for the gap.
- Error at 240 strings (mHa), hb / hb_en / hb_sum_en, with pod PT2 growth for reference:
  1.15 Å 0.56 / 0.55 / 0.56 (PT2 0.34); 1.45 Å 1.25 / 1.28 / 1.22 (0.70); 1.75 Å 2.31 / 2.26 / 2.24 (1.63); 2.05 Å 5.44 / 5.00 / 5.02 (3.09); 2.40 Å 3.92 / 3.60 / 3.63 (3.23).
- Mean 240: hb 2.70, hb_sum_en 2.53, PT2 1.80. The gap closes about a fifth of the heat-bath-to-PT2 difference at 5x heat-bath's lookups (1.5M vs 0.32M, still 12% of PT2's 12.5M). At 80 strings it is mixed (worse at 2.05 and 2.40 Å).
- Reading: PT2's ranking edge is mostly in the numerator (the signed sum over all coupled determinants), not the denominator. Single seed, development bonds only.

## 10:52 Label correction: the simulated noise is bit-flip, not depolarising
- ritzrl/sqd.py noisy_samples flips every measured qubit independently with probability p. phase4_diagnostics.md and PREREGISTRATION_V4.md Part 2 called this "5% depolarising noise". The code, the data and the protocol are unchanged; only the label is fixed. (ritzrl/vqe.py has a separate global-depolarising model that none of the Phase 4 runs use.)
- Also: simulated seeds 0-4 are random halves of ONE shot draw per geometry (ritzrl/methods.py start), so they are correlated. Phase 5 uses independent draws.

## 10:52 Truncated-PT2 ranker probe (pod, seed 0, dev bonds, results/v4/raw/archb_trunc.json)
- Epstein-Nesbet string score with the wavefunction cut to its P largest determinants (signed sum, exact diagonal), ranked inside the top-8 heat-bath pool.
- 240 strings, bonds 1.15/1.45/1.75/2.05/2.40, mean, lookups:
  P=16: 0.54/2.31/2.52/3.91/3.73, 2.60, 2.1M; P=32: 0.48/0.89/1.97/3.24/3.66, 2.05, 2.6M; P=64: 0.44/0.79/1.84/3.22/3.40, 1.94, 3.7M.
  Reference (same pod samples): heat-bath 2.70 (0.32M), PT2 1.80 (12.5M).
- P=64 closes 84% of the heat-bath to PT2 gap at 30% of PT2 lookups. 80 strings: P=64 12.37 vs PT2 11.89, heat-bath 13.56.
- Lookup convention: every kept determinant is charged all its connections (2 singles + 2 same-spin doubles + opposite-spin pairs = 1,715 for 5 electrons in 12 orbitals); PT2 is charged (outside + inside strings)^2 per round, as before.
