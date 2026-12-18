# Phase 5 attribution: where the gain comes from

Question: when natural-orbital (natorb) runs beat PT2 growth, is it the new basis, the second
circuit run (10,000 more shots), the restart of the selector, or the ASCI step?

## The pipeline

1. Grow a reference subspace to 80 strings from the quantum samples (no FCI input).
2. Diagonalise its 1-RDM; the eigenvectors are the natural orbitals U.
3. Rotate the integrals by U and draw 10,000 fresh shots from the rotated LUCJ state. On hardware
   this is a second circuit run, 20,000 shots in total.
4. Run the selector (PT2, heat-bath, or heat-bath + ASCI) in the rotated basis.

The control runs steps 1-4 with U = I: same reference build, same second draw, same restart, same
cost, no rotation.

## Evidence (240 strings, mean error mHa)

| Selector | canonical | control (U = I) | natorb | source |
|---|---|---|---|---|
| PT2 | 1.797 | 1.797 | 1.395 | dev: 5 dev bonds x 3 seeds |
| heat-bath + ASCI | 1.785 | 1.785 | 1.300 | dev |
| heat-bath | - | - | 1.867 (383k lookups) | dev |
| PT2 | 1.479 | 1.479 | 1.158 | confirmatory N2, 6 bonds x 5 draws |
| heat-bath | 2.435 | 2.435 | 1.593 | confirmatory N2 |
| heat-bath + ASCI | 1.481 | 1.481 | 1.146 | confirmatory N2 |
| PT2 | 0.221 | 0.221 | 0.098 | confirmatory HF/CO |
| heat-bath + ASCI | 0.227 | 0.227 | 0.103 | confirmatory HF/CO |

- Control equals canonical on 30/30 dev jobs and on every confirmatory row: the second draw and the
  restart add nothing by themselves.
- Natorb is lower on 45/45 (selector, bond, seed) dev rows at 240 strings and lower for every
  selector in the confirmatory run.
- ASCI matters on top of the basis for heat-bath: natorb+HB 1.593 vs natorb+HB+ASCI 1.146 on N2.
  Without the basis, ASCI only brings heat-bath level with PT2 (1.481 vs 1.479).

## Costs the gain carries

- Twice the shots (20,000 vs 10,000) and a second circuit run on hardware.
- Lookups: natorb+HB+ASCI 2.81M vs PT2 12.5M on N2 (22%); natorb+PT2 costs more than PT2 (15.1M),
  because the 80-string reference build is charged.
- Wall: natorb+HB+ASCI 24.4 s vs PT2 31.6 s single core (0.77x), including about 3.6 s per job for
  rotation and the simulated second draw.

## Not attributed to the quantum device

The same pipeline from a classical HF+singles+doubles start (no quantum samples) is about as good
(Q verdict 2/6 N2, 0/6 HF/CO). The natural orbitals carry the gain; the quantum samples are one
way to get a reference to build them from, not a necessary one.
