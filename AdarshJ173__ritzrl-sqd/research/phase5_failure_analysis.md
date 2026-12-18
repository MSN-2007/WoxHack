# Phase 5 failure analysis

Every failed target from the confirmatory run, with what the data say about why.

## T4 wall-clock (FAIL on N2 1/6, HF/CO 0/6)

natorb+heat-bath ran at 0.40x-0.80x of PT2 wall time on N2 (bar: 0.5x and within 0.1 mHa on 4/6).
Only 2.48 Å passed. The selector itself is cheap (383k lookups), but the 26 warm-started solves, the
80-string reference build and about 3.6 s of rotation and resampling are charged. On HF/CO, PT2 is
already fast (17 s), so the fixed overhead dominates. Error also misses the 0.1 mHa bar on 2.12 Å
(3.778 vs 2.853).

## T3 on HF/CO (FAIL), heat-bath alone (FAIL)

natorb+heat-bath used 3.97% of PT2's lookups on HF/CO but was 0.220 mHa worse (bar 0.2). Heat-bath
without the basis change is 0.956 mHa worse on N2. Heat-bath ranks candidates by the largest
integral times parent weight; in a poor basis that ranking misses strings PT2 keeps, and the gap
grows at long CO bonds (CO 2.256 Å: 1.989 vs 0.336).

## T1 at 240 on HF/CO (FAIL 2/6)

Every HF geometry is already below 0.1 mHa with PT2 (0.045-0.091), so a 0.1 mHa margin is
impossible there. natorb+HB+ASCI is still lower on average (0.103 vs 0.221), but the pre-registered
rule judges per geometry and it fails.

## attain, Track C (FAIL at 160 and 240)

attain matches PT2 at 240 (1.487 vs 1.479) at about twice the lookups (24.0M) and 3.3x the wall
time. Its gain at 80 strings (5/6) shrinks to nothing as the budget grows, like the Phase 4 swap rules.

## Q quantum value (2/6 N2, 0/6 HF/CO)

The classical HF+singles+doubles start ranked by orbital-energy gap does as well as the noisy
quantum samples once natural orbitals are built. At 5% readout noise the samples add some useful
strings at long N2 bonds (1.82 and 2.48 Å) and nothing elsewhere. This experiment cannot show that
the quantum device is needed.

## Track A (dev, FAIL)

Cheap ranking without the basis change reached 1.93 mHa at 20% of PT2's lookups on dev bonds, worse
than plain PT2 (1.80). It was not promoted to the confirmatory run.

## Limits of the whole study

- Simulated noise (independent bit flips), not hardware, for every Phase 5 number. Phase 4 used real
  IBM samples and found no 160/240-string win.
- 12-orbital active spaces only; errors against active-space FCI, not experiment.
- Several candidates were tested on one confirmatory set; verdicts are per target with no best-of
  selection, but no correction for multiple comparisons was pre-registered.
