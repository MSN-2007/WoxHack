# Phase 4 failure analysis

## What failed

1. No refinement rule beats PT2 growth at 160 or 240 strings on any held-out hardware job (R1 0/5
   jobs). The pre-registered Targets A-G in Part 2 were never run; Phase 5 took over those bonds.
2. At 80 strings the swap wins on C2H4 come from the ASCI keep_top step, not the swap: pt2+swap_pt2
   is 0.181 mHa worse than keep_top on both C2H4 runs (R2 0/5).
3. Most 80-string wins cost more screening than PT2 growth (R3).

## Why (from the diagnostics in research/phase4_diagnostics.md and these runs)

- Once a set reaches 160-240 strings, single swaps have little left to fix: keep_top, swap_pt2 and
  swap_hb all return the PT2 set to within 0.02 mHa (N2 fez 240: 3.380, 3.378, 3.378).
- Heat-bath growth loses because of ranking, not candidate recall: its candidates contain the strings
  PT2 picks, but the order is worse. ASCI keep_top repairs most of that ranking gap.
- On hardware data the errors at 80 strings (N2 6-31G about 16 mHa) are dominated by the string
  budget itself, which is why every reasonable rule lands within about 0.5 mHa of every other.

## What this changed

- Phase 5 stopped trying to pick strings better inside a fixed orbital basis and tested a change of
  basis (natural orbitals) instead, with a no-rotation control to separate the basis from the second
  sample draw. See research/phase5_results.md.
- Phase 5 uses independent sample draws so the sign test counts independent repeats.
