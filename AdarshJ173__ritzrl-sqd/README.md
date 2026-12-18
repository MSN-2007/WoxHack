# RitzRL-SQD

**[GitHub](https://github.com/AdarshJ173/ritzrl-sqd)** · **[Live explorer](https://adarshj173.github.io/ritzrl-sqd/)** · **[Paper](https://adarshj173.github.io/ritzrl-sqd/paper/)** · **[Model](https://huggingface.co/AAJ007/ritzrl-sqd-selector)** · **[Benchmark data](https://huggingface.co/datasets/AAJ007/ritzrl-sqd-benchmarks)** · **[Space](https://huggingface.co/spaces/AAJ007/ritzrl-sqd)**

Which electron configurations should sample-based quantum diagonalization (SQD) keep? This repository holds five pre-registered tests of that choice, each checked against exact full configuration interaction (FCI) in the same active space. It is the code and data behind the paper *When Do Quantum Samples Help Selected Configuration Interaction? A Pre-Registered Benchmark of Learned, Perturbative and Natural-Orbital SQD* ([PDF](https://adarshj173.github.io/ritzrl-sqd/paper/ritzrl-sqd-ieee.pdf), sources in [paper/](paper/)).

In short: three learned selectors failed; heat-bath CI already captures the screening saving. On real IBM hardware samples, refinement rules beat PT2 growth only at 80 strings. Natural orbitals built from the samples beat PT2 growth on six new N₂ bonds (1.146 against 1.479 mHa at 240 strings, with 22% of its lookups), but they missed the wall-clock target, and the quantum samples beat an equal-size classical start on only 2 of 6 bonds.

Errors are against FCI in the same active space, not experiment; "chemical accuracy" (1.6 mHa) is used only in that sense.

## What is measured

- **N₂ bond breaking**, cc-pVDZ, CAS(10e,12o): 792 strings per spin, 627,264 determinants, 14 bond lengths from 0.9 to 3.0 Å, exact FCI at each.
- **H₂O**, 6-31G, CAS(8e,10o), 6 geometries, exact FCI.
- Noisy quantum samples from an LUCJ circuit (CCSD amplitudes, ffsim), 20,000 shots, bit-flip readout noise 0 to 5%, 5 seeds.
- Every method ends with the same 80 strings per spin; bond lengths 1.15, 1.45, 1.75, 2.05 and 2.4 Å are never used for training.

## Pre-registered tests

Tests 1 to 3 are in [PREREGISTRATION.md](PREREGISTRATION.md), Test 4 in [PREREGISTRATION_V4.md](PREREGISTRATION_V4.md) and Test 5 in [PREREGISTRATION_V5.md](PREREGISTRATION_V5.md), each committed before the data it judges existed.

| Test | Claim tested | Result |
|---|---|---|
| 1 | A frozen GRU generator beats plain SQD and simple heuristics on held-out bonds | **Failed** |
| 2 | A frozen GRPO selector beats PT2 acquisition and classical selected CI on ≥4/5 held-out bonds | **Failed**: it picks the same strings as PT2 (paired differences 0.000 to 0.28 mHa) |
| 3 (Amendment 3) | A PT2-free learned proposer beats equal-cost heat-bath CI by ≥0.1 mHa and stays within 0.5 mHa of PT2, on ≥4/5 held-out bonds | **Failed**: beats heat-bath on 2/5 bonds, within 0.5 mHa of PT2 on 1/5; 5-bond mean 14.93 vs 13.87 mHa; 4.6 mHa worse at 2.4 Å, past the training range |
| 4 | On real IBM ibm_fez samples (N₂, C₂H₄, CO₂), a fixed-size refinement rule beats PT2 growth by ≥0.1 mHa on ≥4/5 seeds | **Failed at 160 and 240 strings**; passes at 80 strings only |
| 5 | Natural orbitals built from the samples beat PT2 growth on new N₂ bonds at equal string count | **Passed** on 6/6, 6/6 and 5/6 bonds at 80, 160 and 240 strings; the wall-clock and quantum-start targets **failed** |

A headroom check ([results/headroom.md](results/headroom.md)) found that at 12 orbitals and 80 strings even an exact-FCI oracle lands within 0.3 mHa of PT2, so the open question is cost: how close a learned proposer gets to PT2 without screening the whole determinant space.

## Main finding: heat-bath CI already captures the screening saving

Mean error over the 5 held-out N₂ bonds at 5% readout noise, 5 seeds, against exact FCI (mHa), with determinants screened per run:

| Strings per spin | Heat-bath CI | RitzRL rl3 (learned, PT2-free) | PT2 (full screening) | Plain SQD |
|---|---|---|---|---|
| 80 | 13.87 | 14.93 | 12.60 | 22.16 |
| 120 | 8.23 | 8.22 | 6.78 | 14.09 |
| 160 | 5.03 | 5.06 | 4.18 | 10.64 |
| 240 | 2.70 | 2.56 | 1.81 | 8.14 |
| Screened at 240 | 319,200 | 319,200 | 12,545,280 | none |

![Mean error against strings kept](docs/assets/readme/budget.svg)

![Mean error against determinants screened](docs/assets/readme/cost.svg)

Heat-bath selection screens about 2.5% as many determinants as PT2 and stays within 1 to 2 mHa of it. The learned proposer matches heat-bath at equal cost but does not reliably beat it. Interactive version: [Benchmarks](https://adarshj173.github.io/ritzrl-sqd/benchmarks/).

## Beyond the training set

These runs reuse the frozen rl3 weights without retraining. They are observations, not pre-registered tests.

**N₂ in 16 orbitals**, CAS(10e,16o), about 19 million determinants, 80 strings, 5% noise, 3 seeds (mHa vs FCI):

| r (Å) | Heat-bath CI | rl3 | PT2 |
|---|---|---|---|
| 1.15 | 23.32 | 22.22 | 20.15 |
| 1.75 | 52.03 | 51.31 | 47.51 |
| 2.4 | 81.95 | 140.23 | 73.78 |

Heat-bath screens 149,600 determinants per run against PT2's 76,317,696 (0.2%) and is 3 to 8 mHa behind. rl3 breaks down at 2.4 Å.

**Zero-shot torsions** (6-31G frontier active spaces, exact FCI references, 5% noise, 3 seeds):

![Zero-shot ethylene and formamide torsions](docs/assets/readme/zeroshot.svg)

Heat-bath CI is never more than 0.29 mHa behind PT2 on either molecule, so there is no gap for a learned proposer to close. rl3 beats heat-bath by at least 0.1 mHa at 1 of 9 angles (ethylene, 75°).

## Test 5: natural orbitals built from the samples

Grow 80 strings from the samples with PT2, take the natural orbitals of that subspace, rotate the circuit and draw 10,000 fresh shots in the new basis (a second circuit run, so 20,000 shots in all), then select again. A control repeats the whole pipeline with no rotation, with the same 20,000 shots and the same cost. Every stage is charged. Confirmatory set, run once from a frozen commit: six new N₂/cc-pVDZ bond lengths (1.22 to 3.20 Å) and zero-shot HF and CO (three geometries each), five independent draws each, 5% bit-flip readout noise.

Mean error over 6 N₂ bonds × 5 draws (mHa), with lookups and wall seconds at 240 strings:

| Method | 80 | 160 | 240 | Lookups at 240 | Seconds at 240 |
|---|---|---|---|---|---|
| PT2 growth | 11.250 | 3.982 | 1.479 | 12,545,280 | 31.6 |
| Heat-bath growth | 13.921 | 4.815 | 2.435 | 319,200 | 16.4 |
| Control (no rotation) + heat-bath + ASCI | 10.170 | 3.652 | 1.481 | 2.37M | 23.1 |
| Natural orbitals + PT2 | 9.309 | 2.910 | 1.159 | 15,054,336 | 35.2 |
| Natural orbitals + heat-bath + ASCI | 8.133 | 2.631 | 1.146 | 2.81M | 24.4 |

The natural-orbital method used 22% of PT2's lookups and 0.77 of its wall time; mean paired gain at 240 strings +0.333 mHa (95% interval +0.198 to +0.457). On HF and CO at 240 strings it reached 0.103 against PT2's 0.221 mHa. The no-rotation control matched the unrotated result for every selector, so the gain belongs to the basis.

What failed: it reached half of PT2's wall time within 0.1 mHa on only 1/6 N₂ bonds (target 4/6); the quantum samples beat an equal-size classical start (HF + singles + doubles) by the pre-registered margin on only 2/6 N₂ bonds and 0/6 HF/CO geometries; heat-bath alone on HF/CO was 0.220 mHa worse than PT2 (target 0.2); the ATTAIN hybrid passed on 5/6, 2/6 and 0/6 bonds at about twice PT2's lookups. Development numbers (five older bonds, three seeds) showed a larger gain at 240 strings (+0.497 mHa) than the confirmatory run.

Files: [results/v5/metrics/confirm.md](results/v5/metrics/confirm.md) (verdicts), [results/v5/metrics/confirm_summary.json](results/v5/metrics/confirm_summary.json), [research/phase5_results.md](research/phase5_results.md).

## Test 4: refinement on real IBM hardware samples

Bitstrings from IBM's ibm_fez processor, released in the SQD_Alain repository; Hamiltonians rebuilt and checked against the upstream SCF and FCI energies. Seeds are random halves of one hardware draw, so they are correlated. A rule's lookups are added on top of the growth it starts from.

| Run | PT2, 80 | Best rule, 80 | Rules passing | PT2, 240 | Best rule, 240 | Rules passing |
|---|---|---|---|---|---|---|
| N₂ 6-31G, fez | 16.69 | 16.21 | 3/6 | 3.380 | 3.378 | 0/6 |
| N₂ 6-31G, fezm | 16.91 | 16.22 | 5/6 | 3.376 | 3.375 | 0/6 |
| C₂H₄ STO-6G, fez | 6.31 | 5.53 | 8/10 | 1.058 | 1.042 | 0/10 |
| C₂H₄ STO-6G, fezm | 6.28 | 5.54 | 8/10 | 1.058 | 1.042 | 0/10 |
| CO₂ STO-6G, fez | 5.47 | 4.56 | 9/10 | 0.388 | 0.388 | 0/10 |

At 160 strings no rule passed on any run; at 240 the largest mean gain was 0.016 mHa. Files: [results/v4/metrics/heldout_verdicts.md](results/v4/metrics/heldout_verdicts.md), [research/phase4_results.md](research/phase4_results.md), [research/phase4_diagnostics.md](research/phase4_diagnostics.md).

## Reproduce

```bash
pip install -r requirements.txt
python scripts/run_matrix.py --mol N2 --rs 1.15,1.45,1.75,2.05,2.4 --noise 0.05 --seeds 0,1,2,3,4 \
  --methods hb,pt2,sci,more_shots --out results/my_run.json
python scripts/a3_verdict.py results/my_run.json
```

Test 5 (the confirmatory set is built once and hashed; the run needs many CPU cores):

```bash
python scripts/v5_confirm.py build --out-dir data/v5c
python scripts/v5_confirm.py run --data-dir data/v5c --out results/v5/raw/confirm.json --workers 40
python scripts/v5_report.py results/v5/raw/confirm.json > results/v5/metrics/confirm.md
```

Test 4 rebuilds each hardware Hamiltonian with `scripts/v4_realdata_build.py` and scores the held-out runs with `scripts/v4_heldout_verdict.py`.

To serve the explorer plus a read-only JSON API over every raw run (standard-library Python, port 7860):

```bash
docker build -t ritzrl-sqd space && docker run -p 7860:7860 ritzrl-sqd
# then: curl "localhost:7860/api/compare?file=a3_n2_80&a=hb&b=rl3&p=0.05"
```

To check that every number in this README and the Hugging Face cards comes from the raw runs, and to test the API:

```bash
python scripts/check_published.py
python -m pytest -q tests/test_space_server.py tests/test_published_numbers.py
```

## Prior work this builds on

GRPO on SQD subspace energy, per molecule (IBM, [arXiv 2612.18880](https://arxiv.org/abs/2612.18880)); transferable generative SQD trained by likelihood ([arXiv 2611.16080](https://arxiv.org/abs/2611.16080)); heat-bath CI (Holmes, Tubman and Umrigar, 2016); ASCI ([arXiv 1603.02686](https://arxiv.org/abs/1603.02686)); hardware samples from the SQD_Alain repository (Zenodo). This repository does not claim those ideas.
