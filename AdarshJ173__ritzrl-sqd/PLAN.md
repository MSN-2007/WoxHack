# Plan (8-hour prototype)

1. Exact reference: PySCF HF, CCSD, FCI for H2, LiH, H2O, N2 along bond-stretch curves.
2. Noisy quantum sampler: LUCJ-style circuit samples with bit-flip noise.
3. Baselines: plain SQD (sample -> fix electron counts -> diagonalize), VQE (small ansatz).
4. RitzRL generator: symmetry-masked autoregressive model, reward = Rayleigh-Ritz energy drop per new determinant.
5. Transfer test: train on some bond lengths, run frozen on held-out ones.
6. Live demo page: bond-length slider, noise slider, energy curves vs exact FCI with the chemical-accuracy band.
