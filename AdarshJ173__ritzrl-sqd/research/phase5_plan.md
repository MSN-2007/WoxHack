# Phase 5 plan

Branch `phase5`. v1-v3 on `v3-baseline`, v4 on `phase4-final` (main keeps receiving the Phase 4
held-out pushes). Rules: PREREGISTRATION_V5.md. Money: existing RunPod pod and balance only.

## What Phase 4 left us (development data, measured)

- Swaps and pruning have no room left at 240 strings (PT2 1.80 -> 1.78 mHa, 0/25 wins). Room exists
  at 80 strings, almost all at 2.40 Å.
- Inside the top-8 heat-bath pool, ranking costs ~95% of heat-bath's loss to PT2 up to 240 strings;
  missing candidates cost <= 0.04 mHa (0.10 at 400).
- An energy-gap denominator on the heat-bath score closes ~18% of the gap at 5x heat-bath lookups.
  A signed Epstein-Nesbet score over the 64 largest determinants closes 84% at 30% of PT2 lookups.
  So the numerator (several parents adding or cancelling) carries most of PT2's edge.

## Order of work

1. Track A, numerator first (CPU, dev bonds): signed (sum H c)^2 vs incoherent sum (H c)^2 over the
   P largest determinants, with and without the gap, P = 8..64; then cheaper ways to get the same
   ranking (integral-sorted heat-bath tables, opposite-spin terms restricted to the top-m strings,
   exact partial H*psi only near the top-k cutoff). Gate: final rolled-out error, lookups, seconds.
2. Track C in parallel: over-expand to 320 then prune to 240, multi-start growth, block exchange.
   Question: does any 240-string set reach <= 1.60 mHa on dev bonds?
3. Track E in parallel: profile one growth run; move the hot loop (heat-bath generation, partial
   H*psi) out of Python if it dominates.
4. Track D on evidence from C: approximate natural orbitals from a cheap subspace (no FCI input),
   non-Cartesian determinant selection at matched determinant counts, baselines given the same.
5. Track B on evidence from A: a learned ranker (gradient-boosted ranking trees first) on Track A
   features, trained on a corpus of other molecules; kept only if it beats the best deterministic
   ranker on development data.
6. Freeze, run the confirmatory set once, write results, attribution and failure analysis.
