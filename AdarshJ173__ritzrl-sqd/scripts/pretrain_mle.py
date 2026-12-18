"""Warm start by maximum likelihood (the TGen-SQD-style baseline, arXiv 2611.16080):
teach the generator which MISSING strings carry FCI weight, given the current
SQD subspace. Uses exact FCI only at training bond lengths."""
import os, sys, json, pickle, time
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np
import torch
from ritzrl.methods import start
from ritzrl.generator import Generator, orbital_features

TRAIN_R = [1.0, 1.3, 1.6, 1.9, 2.2]
NOISE = [0.02, 0.05]
SEEDS = [100, 101, 102, 103]
K0S = [40, 50, 60, 70]

def start_job(args):
    return args, start("N2", *args)

def main(steps=600, out="results/mle_n2"):
    os.makedirs(out, exist_ok=True)
    W = pickle.load(open("data/fci_weights_train.pkl", "rb"))
    combos = [(r, p, s, k) for r in TRAIN_R for p in NOISE for s in SEEDS for k in K0S]
    with Pool(4) as pool:
        starts = dict(pool.map(start_job, combos))
    pickle.dump(starts, open("data/starts_train.pkl", "wb"))
    torch.manual_seed(0); rng = np.random.default_rng(0)
    model = Generator(); opt = torch.optim.Adam(model.parameters(), lr=3e-3)
    log = open(f"{out}/train_log.jsonl", "w")
    for step in range(steps):
        key = combos[rng.integers(len(combos))]
        space, e0, strs, occ, occ_samp = starts[key]
        w = W[key[0]]
        miss = ~np.isin(w["strings"], strs)
        cand, cw = w["strings"][miss], w["weight"][miss]
        tgt = rng.choice(cand, size=64, p=cw / cw.sum())
        acts = torch.tensor((tgt[:, None] >> np.arange(space.norb)) & 1)
        feats = torch.tensor(orbital_features(space, occ, occ_samp, strs))
        _, logp = model(feats, space.nelec[0], 64, actions=acts)
        loss = -logp.mean()
        opt.zero_grad(); loss.backward(); opt.step()
        if step % 50 == 0:
            rec = dict(step=step, nll=float(loss)); print(rec, flush=True); log.write(json.dumps(rec) + "\n")
    torch.save(model.state_dict(), f"{out}/model.pt")

if __name__ == "__main__":
    main()
