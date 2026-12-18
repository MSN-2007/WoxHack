# Phase 5 log (UTC, 2026-12-17)

## 10:46 Start
- Aarav: "go all in" on Phase 5 with a pasted plan (Tracks A-E). Phase 4 held-out runs stay untouched
  and running on the pod. Budget: existing RunPod balance only (~$2.24, pod auto-stops 13:00).
- Numbers that plan quotes were checked against phase4_diagnostics.md and phase4_log.md. One label
  was wrong in our own files: the simulated noise is independent 5% bit-flip, not depolarising
  (fixed on main, 93af7d9).

## 10:52 Branches
- v4 preserved as `phase4-final` (93af7d9); Phase 5 work on `phase5`.

## 10:55 Pre-registration
- PREREGISTRATION_V5.md written and hashed before any confirmatory data; tests/test_v5_split.py
  passes (hash, bond separation, corpus guard).

## 10:50 Track A first probe started (local, 2.05 Å seed 0, P=64, signed vs incoherent)

## 11:01 Track C first pass: grow to 1.5x with PT2, prune back (pod, seed 0, dev bonds)
- Prune = drop the 10 lightest strings and re-solve until the target size, then a PT2 swap polish.
- 240 strings (grown to 360), bonds 1.15/1.45/1.75/2.05/2.40: PT2 growth 0.34/0.70/1.63/3.09/3.23 (mean 1.80);
  prune 0.35/0.71/1.65/3.14/3.25; prune+swap 0.35/0.70/1.65/3.04/3.18 (mean 1.78).
- 80 strings (grown to 120): PT2 3.60/6.94/13.43/16.70/18.68 (11.87); prune+swap 3.55/6.72/13.39/17.02/13.74 (10.88).
  All of the gain is at 2.40 Å (-4.94), the same place swaps found it.
- Reading: at 240 strings, a set grown well past the target and pruned lands back on PT2 growth's
  error. Two different searches now agree on ~1.78-1.80 mHa. Not yet a proof of a floor; block
  exchange and different starts are still untried. 2.40 Å at 80 strings is where greedy growth gets stuck.
- Raw: results/v5/raw/attain_s0.json on the pod (/workspace/p5).

## 11:01 Track A grid started on the pod (4 cores): sgn_8, sgn_16, sgnnum_64, inc_8, inc_16, incnum_16, 5 dev bonds, seed 0

## 11:06 Track E profile (local, 1 thread, N2 2.05 Å seed 0, growth 40 -> 240 strings)
- Heat-bath growth: 52.1 s total, of which Rayleigh-Ritz solves 48.6 s (Davidson sigma in pyscf
  selected_ci.contract_2e, 1,115 calls), heat-bath candidate generation ~1 s.
- PT2 growth: 67.7 s total: solves 52.0 s, PT2 scoring 14.8 s (dense direct_spin1.contract_2e, 23 calls).
- These growth runs use cold solves (ritzrl/pt2.py solve). Phase 4 measured warm vs cold at 240
  strings: 6.7 vs 17.5 s per solve.
- Consequence: at 12 orbitals the eigen-solve, not screening, sets wall-clock. Cutting screening
  to zero would save at most ~22% of PT2 growth's time. A real T4 speedup needs warm starts and fewer
  rounds (larger steps late), i.e. fewer and cheaper solves. Lookup savings alone do not buy time here.

## 11:06 Oracle (local, 1.75 Å seed 0, at 240 strings): exact one-round Ritz drop for all 552 outside strings (1,049 s)
- Spearman(PT2 score, exact drop) = 0.99987; top-10 by PT2 = top-10 by exact drop (0.177 mHa either way).
- The top-8 heat-bath pool holds 91.5% of the exact drop share, top-32 holds 99.3%.
- So greedy PT2 is greedy-exact here; any gain at 240 must come from non-greedy moves or another representation.

## 11:16 Track A grid (pod, seed 0, 5 dev bonds, ecb2afe; results/v5/raw/trackA_s0.json on the pod)
Ranking inside the top-8 heat-bath pool by a partial H*psi over the P largest determinants.
sgn = signed (sum H c)^2 / gap, inc = incoherent sum (H c)^2 / gap, *num = numerator only.

| Method | 240 strings, 1.15/1.45/1.75/2.05/2.40 Å | Mean | Lookups (mean) | Seconds |
|---|---|---|---|---|
| heat-bath (Phase 4 pod) | 0.56/1.25/2.31/5.44/3.92 | 2.70 | 0.32M | |
| sgnnum_16 | 0.54/2.31/2.54/3.95/3.70 | 2.61 | 0.87M | 27 |
| incnum_16 | 0.56/2.32/2.50/3.80/3.67 | 2.57 | 0.87M | 144 |
| sgn_16 | 0.54/2.31/2.52/3.91/3.73 | 2.60 | 2.27M | 27 |
| inc_16 | 0.55/2.31/2.52/3.88/3.75 | 2.60 | 2.27M | 143 |
| sgnnum_32 | 0.48/0.89/2.14/3.24/3.67 | 2.08 | 1.42M | 27 |
| sgn_32 | 0.48/0.89/1.97/3.24/3.66 | 2.05 | 4.16M | 27 |
| sgnnum_64 | 0.45/0.79/1.81/3.21/3.41 | 1.93 | 2.51M | 28 |
| PT2 (Phase 4 pod) | 0.34/0.70/1.63/3.09/3.23 | 1.80 | 12.5M | |

- Signed vs incoherent: no difference at P=16 (2.60 vs 2.60). The energy gap adds lookups and no accuracy.
  What matters is how many determinants feed the numerator: 1.45 Å goes 2.31 -> 0.89 between P=16 and 32.
- Best: sgnnum_64 = 1.93 mHa at 20% of PT2's lookups (0.13 mHa above PT2). The T3 bar (<= 5% lookups,
  within 0.2 mHa) is not met: at 11% (sgnnum_32) the error is 2.08.
- 80 strings: sgnnum_64 12.30 vs PT2 11.89 vs heat-bath 13.56.
- Seconds are per whole growth run including solves (incoherent is slow because it loops one
  contraction per determinant; not optimised).
- Caveat: these runs used the PT2 cache before the 11:14 fix (below); only canonical N2 spaces were
  loaded, and the audit below checks whether that pattern was ever affected.

## 11:14 Bug: PT2 Hamiltonian cache keyed by id(space)
- ritzrl/pt2.py cached (h2e, hdiag) under id(space). When a space object is freed, Python can give its
  id to a new object, which then gets the old object's Hamiltonian. Found because the Track D pilot
  (which makes rotated copies of a space) gave two different canonical PT2 trajectories for the same
  bond and seed (2.05 Å, 80 strings: 18.12 vs 32.93 mHa): a freed rotated copy's Hamiltonian was
  served to the next canonical space. Energies stay variational (solves use the right integrals);
  only the PT2 ranking is corrupted.
- Fix 2121b0f: the cache stores the space and checks identity; tests/test_pt2_cache.py.
- Exposure: all hardware runs (dev H2O/CH2 and held-out CO2/C2H4/N2 6-31G) are safe: systems that could
  share an id either have identical integrals (fez vs fezm of the same molecule, checked) or different
  string counts (a stale entry would crash on shape, not mislead). Simulated N2 runs across bonds have
  equal shapes, so a cross-bond reuse would be silent. A stress test (60 loads, random bond order)
  saw 55 id reuses, all landing on the same bond. Audit: rerun the 25-run N2 PT2/heat-bath baseline
  with the fix and compare with the Phase 4 numbers (running).

## 11:21 UTC Track D attribution run (0b2f261)
- Pilot caveats (from the coordinator's review): the pilot's natorb curve did not charge the reference
  growth to 80 strings (logged separately as ref_lookups), and it had no control for the second
  10,000-shot draw and restart. The 1-RDM uses no FCI input; the start strings are a fresh draw from
  the rotated circuit state (energy invariance checked), never the old bitstrings.
- scripts/v5_natorb2.py: per selector (pt2, hb) and seed: canonical; control = identical pipeline with
  U = identity (same fresh draw, same restart); natorb. Reference grown by the same selector. hb rows
  also get ASCI keep_top at 240. Control and natorb ledgers include the reference growth.
- Pod: bonds 1.15/1.45/1.75/2.05/2.40, seeds 0,1,2, both selectors, 30 jobs, 15 workers.

## 11:27 UTC Found: pod and local N2 2.40 Å starts differ (data rebuilt on the pod at 10:08 UTC)
- CCSD does not converge at 2.40 Å; the unconverged t1/t2 still parameterise the LUCJ circuit and differ
  between machines (||t2|| = 0.538 local, 2.186 pod; numpy 2.5.3 vs 2.5.5). Different circuit, different
  samples, different SQD start: 40-string start error 50.1 mHa local vs 102.2 mHa pod (seed 0).
  E_FCI and E_HF agree to 1e-8; 1.15 and 2.05 Å agree (||t2|| 0.261 and 1.429 on both).
- Consequence: PT2 at 240 strings, 2.40 Å, seed 0 is 3.03 mHa locally and 3.23 mHa on the pod, so the
  pod 5-bond PT2 mean is 1.80 against 1.76 locally. Every comparison in this log is paired on one
  machine's data, so the deltas stand; absolute 2.40 Å numbers must name the machine.
- Confirmatory rule (recorded before the freeze): confirmatory data are built once, on one machine,
  and the t1/t2 and sample hashes are written next to the data; no rebuild afterwards.

## 11:27 UTC Track D attribution result (development, pod data, 5 bonds x 3 seeds, 240 strings)
All costs charged: reference growth to 80 strings by the same selector, rotation, fresh 10,000-shot draw
(20,000 shots in total for control and natorb against 10,000 for canonical), every solve.

| Selector | canonical mHa | control (U = 1) mHa | natural orbitals mHa | natorb lookups | PT2 lookups |
|---|---|---|---|---|---|
| pt2 | 1.797 | 1.797 | 1.395 | 15.05M | 12.55M |
| hb | 2.696 | 2.696 | 1.867 | 383k (3.1%) | |
| hb + ASCI keep_top | 1.785 | 1.785 | 1.300 | 2.85M (22.7%) | |

- The identity control equals canonical on every one of the 30 jobs, so the second draw and restart add
  nothing; the gain belongs to the basis. It holds for both selectors and after ASCI.
- Natural orbitals lower the error on 45/45 (selector, bond, seed) rows at 240 strings.
- Solve seconds with warm starts: about 10 s per 240-string growth (cold-solve profile was 48 s).
- Restart (rotation + simulated sampling) about 3.6 s per job; on hardware it is a second circuit run.

## 11:28 UTC FREEZE (confirmatory run happens once, after this commit)
Runner: scripts/v5_confirm.py at commit 40f4b7c (code unchanged after this entry; this entry's commit is
the freeze). Data are built once on the pod by `v5_confirm.py build` with t1/t2/state/draw hashes in
data/v5c/manifest.json; zero-shot geometries HF 0.917/1.376/1.834 Å (8e,12o) and CO 1.128/1.692/2.256 Å
(10e,12o), cc-pVDZ, chosen here before any HF/CO data exist.
Declared candidates and the target each is judged on (all others are reported, none promoted after):
- natorb+hb+asci (PT2-free): T1 against pt2 at 80/160/240; stretch mean <= 1.60 mHa at 240.
- natorb+pt2 (hybrid): T1 against pt2.
- natorb+hb (PT2-free): T3 (lookups <= 5% of pt2, mean within 0.2 mHa at 240) and T4 (wall seconds
  <= 0.5x pt2, mean within 0.1 mHa, on >= 4/6 geometries).
- attain (hybrid, Track C): T1 against pt2.
- T5: every natorb and control row against its canonical selector, reported as its own table.
- T6: the same T1/T3 rules on the 6 HF/CO geometries.
- Q: Q:natorb+hb+asci against natorb+hb+asci, Q:pt2 against pt2 (rule as pre-registered).
Caveats fixed now: natorb and control use two circuit runs (20,000 shots); wall seconds are single-core
on the pod and include the classical simulation of the second draw; several candidates are tested, so
each verdict is reported per target with no best-of selection.

## 11:28 UTC Cache-bug audit: no Phase 4 number changed
- Rerun of the Phase 4 5-seed baseline (pt2 and hb, 5 bonds x 5 seeds, 50 runs) with the fixed cache
  (2121b0f), local data: every checkpoint error identical to results/v4/raw/repro_5seed.json
  (250 checkpoints, max |diff| = 0). The bug needed rotated copies of a space in one process, which
  only the Track D pilot made. Output: results/v5/raw/repro_5seed_cachefix.json.
- scripts/v5_report.py (scoring only, no runner change) implements the pre-registered rules.

## 11:48 UTC Confirmatory run done (once, 60/60 jobs), pod stopped
- Scored with scripts/v5_report.py: results/v5/metrics/confirm.md; per-geometry summary
  results/v5/metrics/confirm_summary.json. Raw JSON and data/v5c uploaded to the HF dataset.
- Passed: T1 for natorb+HB+ASCI and natorb+PT2 at 80/160/240 on N2; stretch (1.146 <= 1.60);
  T3 for natorb+HB on N2. Failed: T4 wall-clock, attain at 160/240, T3/T4 and 240-string T1 on HF/CO,
  Q quantum value. Write-ups: phase5_results.md, phase5_attribution.md, phase5_failure_analysis.md.
- Phase 4 held-out verdicts written: phase4_results.md, phase4_failure_analysis.md.
- Pod c6pk8sc5r4zg2p stopped (EXITED), not deleted.
