# Phase 4: what is and is not new

Status: working draft, written before any confirmatory run. Every claim below is either a
citation (checked against the paper text, see phase4_literature.md) or a pointer to a file
under results/v4/raw/. No result here is confirmatory.

## Already known (we must not claim these)

- **Fixed-size "keep the top" updates.** ASCI (1603.02686, 1807.00821) keeps the heaviest
  determinants by first-order weight at a fixed core size. Our `keep_top` rule is this idea
  applied to closed-shell strings, and it is a baseline, not a contribution.
- **Non-nested refinement.** 2612.20207 refines by keeping the top d across old and new
  determinants, and shows one refinement step from a single determinant can match sampled
  starts (Cu2, within 0.5 mEh). Swap refinement is in this family.
- **Collective ranking inside a candidate pool.** CEN2 (2611.12672, Supp. Eqs. S7-S10)
  propagates EN amplitudes twice inside a fixed pool. On classical HCI pools it gains at most
  0.44 mHa over ordinary EN in their H12 benchmark; the large gains there come from quantum
  proposals. Joint selection (our Arch D) must beat CEN2, which we implement as a baseline.
- **Heat-bath screening saves most of PT2's cost.** HCI (1606.07453) and our own v3 results.
- **Learned SQD samplers and selectors.** SERL (2612.18880), TGen-SQD (2611.16080), NN
  classifiers for SCI (2606.24332).

## What could still be new (each needs the confirmatory test in PREREGISTRATION_V4.md)

1. **A cost-accounted answer to "how much of SQD's error is selection, at fixed size?"** for
   string-product (SQD-style) subspaces, measured against PT2 growth, ASCI keep-top and CEN2
   at the same K and the same total screening plus solve cost, over held-out geometries and
   noisy-sample seeds. The literature reports refinement gains, but not this split between
   candidate generation, ranking and swap headroom in the K x K string-product setting.
2. **A screening-free swap rule** (heat-bath candidates, no exhaustive PT2 pass) that keeps
   most of the swap gain. Only new if it beats HCI growth and ASCI keep-top at matched total
   cost (Target D).
3. **Where the quantum sample still matters after refinement.** 2612.20207 suggests reading
   quantum-input value at k = 0/1 refinement steps; we would report sample value before and
   after refinement on the same geometries (Target G).

## Not claimed

- Any speedup or accuracy claim beyond the matched comparisons above.
- Anything about molecules other than N2/cc-pVDZ CAS(10e,12o) until the zero-shot test runs.
