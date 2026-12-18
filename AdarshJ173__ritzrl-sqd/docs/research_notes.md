# Research notes

Every entry was read through alphaXiv on 2026-12-17. Numbers quoted are the
papers' own; our numbers are in `results/` and are marked "ours".

## IBM, arXiv:2612.18880 (Born, Ruch et al., Dec 2026)
- 760 molecules, 10-60 orbitals, LUCJ and SqDRIFT on IBM Heron r3, 2.3 B samples.
- SERL: per-molecule policy (3-layer MLP, ~2 M params) trained with GRPO on
  subspace energy, G = 16 candidate subspaces of 64 configurations, reward
  -E0(S) plus a diversity term 0.25 * unique/K, HF-containing groups penalised,
  no KL term. SESD: transformer self-distilled from CI-weighted pseudo-labels.
- Models are trained per (molecule, ansatz). No transfer to new geometries.
- Finding that matters to us: most particle-valid samples are distinct
  (median 98% LUCJ); the main loss is particle-number leakage, not repeats.
- Prior work for GRPO on SQD energy. We do not claim that idea.

## TGen-SQD, arXiv:2611.16080
- Transferable generator trained by maximum likelihood with an electron-count
  mask. Prior work for masking and for transfer by imitation.

## Bonilla Vargas, arXiv:2608.05314 (review, Sep 2026)
- Verdict (credited to Reinholdt et al., JCTC 2025): no reproducible
  same-active-space result where the SQD sampler or its ML augmentation beats
  classical selected CI on molecules.
- N2 CAS(10e,12o), 792 alpha strings: an iterative Epstein-Nesbet selected CI
  from HF reaches 9.13 mHa at D = 120 strings and beats the exact-weight top-D
  ranking at every D on N2. Their learned GFlowNet proposer: 19.06 +- 1.70 mHa.
- Spearman rho between the cheap EN score and exact |c|^2 falls with
  multireference character: 0.47 (R = 1.1), 0.41 (2.0), 0.38 (2.5 A).
  Their suggestion: a learned proposer can only help where this prior misranks.
- Ten-element benchmarking standard: exact FCI truth, strong classical selector,
  matched subspace size, multi-seed error bars, pre-registration.

## AS-SQD, arXiv:2603.13536 (Miura, Mar 2026)
- Acquisition a(k) = |<k|H|psi_S>|^2 / |E_S - H_kk| over determinants connected
  to the subspace, add top-B per round. Tested on spin chains, not molecules.

## What our own runs show so far (ours)
- Plain SQD at 80 strings on N2: 11-30 mHa across held-out bond lengths.
- Classical EN selected CI from HF at 80 strings, no quantum samples:
  3.5 mHa at 1.15 A, 14.8 mHa at 2.4 A. It beats plain SQD by 2-3x and beats
  the FCI-weight top-80 ranking at 2.4 A (20.6 mHa), matching 2608.05314.
- First generator (GRU, MLE warm start on FCI string weights) does not beat
  plain SQD. Pre-registered test failed; logged in results/.
