# Pre-registered test (written before any generator training)

Date: 2026-12-17, before the generator existed.

## Question
Can one small generator, trained with an energy-drop reward on some N2 bond
lengths, be reused **frozen** on bond lengths it never saw and pick better
configurations for SQD than the alternatives, at the same subspace size?

## Setup
- Molecule: N2, cc-pVDZ, active space 10 electrons in 12 orbitals (627,264 determinants). Exact FCI is the ground truth.
- Train bond lengths (Å): 1.0, 1.3, 1.6, 1.9, 2.2
- Held-out bond lengths (Å): 1.15, 1.45, 1.75, 2.05, 2.4 (never seen in training)
- Sampler: simulated LUCJ circuit from CCSD amplitudes, 20,000 shots, bit-flip noise p in {0.02, 0.05}.
- Start: plain SQD keeping the K0 = 40 most frequent recovered strings (1,600 determinants).
- Each method then adds 40 strings in 4 rounds of 10, re-diagonalizing after each round (final 80 strings, 6,400 determinants).

## Methods compared at equal final size (80 strings)
1. **More shots**: plain SQD keeping the 80 most frequent strings.
2. **Random**: 40 random valid strings.
3. **Occupation heuristic** (classical): most likely strings under independent orbital occupations from the current solution.
4. **RitzRL generator, frozen**.

## Success criterion (decided now)
At noise 0.05, the frozen generator has lower FCI error than **every** other
method on at least 4 of the 5 held-out bond lengths, averaged over 3 seeds.
Anything less is reported as a failure, with the numbers.

## Prior work we do not claim
- GRPO/RL on SQD subspace energy per molecule: IBM, arXiv 2612.18880 (SERL).
- Transferable generative SQD trained by likelihood, electron-count masking: arXiv 2611.16080 (TGen-SQD).
Our only claim is the frozen transfer of an energy-reward-trained generator, tested above.

---

## Amendment 2 (written 2026-12-17, before the selector was trained)

**What happened to test 1.** The GRU generator (MLE warm start) did not beat
plain SQD at noise 0.05 on held-out bond lengths. Test 1 failed. It stays
reported as failed; results in `results/eval_v0_all.json`.

**What we learned first.** A purely classical Epstein-Nesbet selected CI grown
from Hartree-Fock (no quantum samples) reaches 3.5 mHa at 1.15 A and 14.8 mHa
at 2.4 A with 80 strings, 2-3x better than plain SQD. This reproduces the
verdict of arXiv:2608.05314. Any claim must now beat that baseline.

**Test 2.** The RitzRL selector (`ritzrl/selector.py`) is trained with GRPO on
Rayleigh-Ritz energy drops at the TRAIN bond lengths only (1.0, 1.3, 1.6, 1.9,
2.2 A), then frozen. Evaluation: held-out 1.15, 1.45, 1.75, 2.05, 2.4 A, noise
0.02 and 0.05, seeds 0-2, start = plain SQD with 40 strings, then 4 rounds of
10 strings (80 strings total, matched subspace size for every arm).

Arms: plain SQD (more strings from the same samples), random, occupation
heuristic, GRU generator (test 1), AS-SQD-style PT2 acquisition from the same
SQD start, classical EN selected CI from HF (no sampler), RitzRL selector.

**Success criterion.** At noise 0.05, the frozen selector has a lower mean
error than BOTH the PT2 acquisition arm and classical selected CI on at least
4 of the 5 held-out bond lengths. We also report the paired seed-by-seed
difference against PT2 (15 pairs) with a sign test. A smaller win that does not
meet this bar is reported as not meeting it.

---

## Test 2 result (written 2026-12-17 08:05 UTC, after the RTX 5090 run)

**Verdict: FAILED.** Data: `results/matrix_n2.json` (1,358 runs, 0 failed), statistics `results/stats_n2.json`.

Deviation from the text above: the run used seeds 0-4 (5 seeds, not 3) and also
noise 0, 0.5%, 1% and 3%. The criterion is unchanged and is judged at noise 0.05.

Mean final error (mHa) at noise 0.05, 80 strings, 5 seeds, held-out bond lengths:

| r (A) | PT2 acquisition | classical SCI | frozen selector |
|---|---|---|---|
| 1.15 | 3.57 | 3.53 | 3.57 |
| 1.45 | 7.23 | 7.09 | 7.23 |
| 1.75 | 13.41 | 14.42 | 13.43 |
| 2.05 | 18.40 | 22.44 | 18.41 |
| 2.4 | 20.37 | 15.66 | 20.65 |

- Selector better than PT2 on 0 of 5 held-out bond lengths (sign test p = 1.000).
  Mean paired differences are 0.000, +0.002, +0.022, +0.016 and +0.28 mHa: the
  selector reproduces PT2 acquisition almost exactly.
- Selector better than classical SCI on 2 of 5 (1.75 and 2.05 A; sign test p = 0.8125).
  PT2 acquisition from the quantum start wins on the same two, so this is not the selector's doing.
- The bar was both comparisons on at least 4 of 5. Not met.

Reading: with single-string features and a one-step energy-drop reward, GRPO
learned a policy that is PT2 acquisition. This result stands as reported.

---

## Amendment 3 (written 2026-12-17 08:12 UTC, before any Test 3 code was trained)

**Why the question changes.** `results/headroom.md`: at 12 orbitals and 80
strings, even strings picked by exact FCI weight land within about 0.3 mHa of
PT2 acquisition. Selection quality at this size cannot beat PT2 by a
meaningful margin. What PT2 hides is its cost: it scores every outside string
against the whole subspace (|S| x N_ext sigma rows per round). N_ext is 752 at
12 orbitals and grows combinatorially with the active space.

**Test 3 question.** Can a frozen, PT2-free proposer, trained with GRPO on the
full 4-round return at the training bond lengths only, match exhaustive PT2's
accuracy while screening a candidate set whose size is polynomial in the
number of orbitals, and do better than classical heat-bath screening that
uses the same candidates and the same cost?

**Candidates (both arms).** Singles and same-spin doubles of the top-k = 8
strings of the current subspace (by marginal weight), minus strings already in
S. Size O(k * n_occ^2 * n_vir^2); no enumeration of all outside strings and no
sigma vector over the full space.

**Arms.**
1. `hb`: heat-bath (HCI-style) string screening, no learning. Score of a
   candidate x = max over parents y of sqrt(w_y) * |coupling(x, y)|, with
   coupling the one-electron + mean-field term for singles (plus the largest
   opposite-spin two-electron integral that the excitation can pair with) and
   the antisymmetrised integral for same-spin doubles. Top 10 per round.
2. `rl3`: PT2-free policy. Same candidates. Score = beta * z(log hb score) +
   MLP(cheap per-candidate features: sample frequency, seen-by-sampler flag,
   occupation log-likelihood, excitation rank from HF, diagonal energy gap,
   Hamming distance to S, number of parents, parent weight, plus subspace
   size and HF weight). Last MLP layer starts at zero (step 0 = `hb`). GRPO,
   group 8, reward = E(S0) - E(S4) in mHa, policy acting in all 4 rounds.
   Training bond lengths 1.0, 1.3, 1.6, 1.9, 2.2 A; noise 2% and 5%;
   training seeds 100-103. Checkpoint = final step, chosen now.
3. References: exhaustive `pt2`, classical `sci`, plain SQD (`more_shots`).

**Cost.** Logged per run: candidates scored, integral lookups, sigma rows
(for `pt2`: |S| x N_ext + N_ext), and selection wall-clock.

**Success criterion (Test 3).** Held-out 1.15, 1.45, 1.75, 2.05, 2.4 A,
noise 5%, seeds 0-4, 80 strings, mean over seeds:
(a) `rl3` error lower than `hb` by at least 0.1 mHa on >= 4 of 5 bond lengths, and
(b) `rl3` within 0.5 mHa of exhaustive `pt2` on >= 4 of 5 bond lengths.
Both must hold. Paired sign tests reported; 5/5 gives p = 0.031, 4/5 gives
p = 0.19, so this is an engineering bar, not a strong statistical claim.

**Disclosed exposure.** 2.05 A was looked at once in the headroom check
(`results/headroom.md`), and all held-out bond lengths were seen in Test 2.
The held-out set is not pristine.

**Secondary, reported whatever happens.** Budget sweep 80/120/160/240
strings for `hb`, `rl3`, `pt2`, `sci`; and, if compute allows, a 16-orbital
N2 active space (4,368 strings per spin) evaluated zero-shot, with exact FCI
where it finishes and the reference labelled otherwise.

## Test 3 result (written 2026-12-17 08:30 UTC, after the RTX 5090 run)

**FAILED.** Held-out N2, 5% noise, seeds 0-4, 80 strings, seed-mean final
error vs exact FCI (mHa), from `results/a3_n2_80.json`:

| r (A) | hb | rl3 | pt2 | plain SQD |
|---|---|---|---|---|
| 1.15 | 4.18 | 4.60 | 3.57 | 10.47 |
| 1.45 | 7.96 | 7.58 | 7.23 | 11.58 |
| 1.75 | 16.12 | 15.15 | 13.41 | 18.28 |
| 2.05 | 19.22 | 20.84 | 18.40 | 28.83 |
| 2.4 | 21.89 | 26.46 | 20.37 | 41.63 |

(a) `rl3` beats `hb` by >= 0.1 mHa on 2/5 bonds (1.45, 1.75). Needed 4/5.
(b) `rl3` within 0.5 mHa of `pt2` on 1/5 bonds (1.45). Needed 4/5.

What the numbers say. The learned term helps between training bonds
(1.45, 1.75) and hurts outside them: at 2.4 A, past the largest training
bond 2.2 A, `rl3` is 4.6 mHa worse than `hb` on all 5 seeds. Both PT2-free
arms screen 2.5% of the determinants `pt2` screens (127,680 vs 5,018,112
lookups at 120 strings). Heat-bath alone stays within 0.6-1.5 mHa of PT2 at
that cost; the policy adds nothing reliable on top of it.

Secondary (budget sweep, 5% noise, 5 seeds): at 120 strings `rl3` beats `hb`
on 3/5 and is within 0.5 of `pt2` on 2/5; at 160 strings 3/5 and 1/5. Not
part of the criterion. No further tuning on held-out bonds will follow.

### Observations after Test 3 (not tests; no criterion was set in advance)

These runs used the frozen `rl3` weights unchanged. No fourth test was
registered, because none of them showed heat-bath CI breaking down.

16-orbital N2, CAS(10e,16o), about 19M determinants, 80 strings, 5% noise,
seeds 0-2, from `results/a3_n2_16.json` (mHa vs FCI):

| r (A) | hb | rl3 | pt2 |
|---|---|---|---|
| 1.15 | 23.32 | 22.22 | 20.15 |
| 1.75 | 52.03 | 51.31 | 47.51 |
| 2.4 | 81.95 | 140.23 | 73.78 |

Heat-bath screens 149,600 determinants against 76,317,696 for PT2 (0.2%) and
runs about 12x faster per selection; it is 3-8 mHa behind PT2. `rl3` breaks
down at 2.4 A.

Zero-shot, 5% noise, seeds 0-2, from `results/zs_c2h4.json` and
`results/zs_formamide.json`: on the ethylene C=C torsion (0-90 deg) heat-bath
is never more than 0.29 mHa behind PT2; `rl3` beats it by >= 0.1 mHa at 1 of 5
angles (75 deg) and is 0.28 mHa worse at 90 deg. On the formamide C-N torsion
(0-90 deg) all three are within 0.07 mHa of each other; `rl3` beats heat-bath
at 0 of 4 angles.
