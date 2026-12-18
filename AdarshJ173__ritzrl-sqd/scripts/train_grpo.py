"""GRPO training: reward = Rayleigh-Ritz energy drop (mHa) per proposed string."""
import json, sys, time, os
os.environ.setdefault("OMP_NUM_THREADS", "1")
from multiprocessing import Pool
sys.path.insert(0, ".")
import numpy as np
import torch
from ritzrl.methods import start, propose_heuristic, load
from ritzrl.sqd import subspace_energy
from ritzrl.generator import Generator, orbital_features, bits_to_int

NAME = "N2"
TRAIN_R = [1.0, 1.3, 1.6, 1.9, 2.2]
NOISE = [0.02, 0.05]
K0S = [40, 50, 60, 70]
G, B = 8, 10
SEEDS = [100, 101, 102, 103]


def energy_job(args):
    r, e0, strs, new = args
    space = load(NAME, r)["space"]
    e, _ = subspace_energy(space, np.union1d(strs, new))
    return (e0 - e) * 1000.0


def start_job(args):
    return args, start(NAME, *args)


def main(steps=300, lr=3e-3, out="results/grpo_n2", init=None):
    os.makedirs(out, exist_ok=True)
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    model = Generator()
    if init:
        model.load_state_dict(torch.load(init))
    opt = torch.optim.Adam(model.parameters(), lr=lr)
    log = open(f"{out}/train_log.jsonl", "w")
    combos = [(r, p, s, k) for r in TRAIN_R for p in NOISE for s in SEEDS for k in K0S]
    with Pool(4) as pool:
        t0 = time.time()
        starts = dict(pool.map(start_job, combos))
        print(f"{len(starts)} start states in {time.time()-t0:.0f}s", flush=True)
        for step in range(steps):
            t0 = time.time()
            r = float(rng.choice(TRAIN_R)); p = float(rng.choice(NOISE))
            seed = int(rng.choice(SEEDS)); k0 = int(rng.choice(K0S))
            space, e0, strs, occ, occ_samp = starts[(r, p, seed, k0)]
            feats = torch.tensor(orbital_features(space, occ, occ_samp, strs))
            bits, logp = model(feats, space.nelec[0], G * B)
            ints = bits_to_int(bits).reshape(G, B)
            jobs = [(r, e0, strs, ints[g]) for g in range(G)]
            heur = propose_heuristic(space, strs, occ, occ_samp, B, rng)
            res = pool.map(energy_job, jobs + [(r, e0, strs, heur)])
            R = np.array(res[:G]) / B
            Rh = res[G] / B
            A = torch.tensor((R - R.mean()) / (R.std() + 1e-6), dtype=torch.float32)
            lp_g = logp.view(G, B).sum(1)
            loss = -(A * lp_g).mean()
            opt.zero_grad(); loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            rec = dict(step=step, r=r, p=p, k0=k0, reward_mean=float(R.mean()), reward_max=float(R.max()),
                       heuristic=float(Rh), uniq=int(len(set(ints.ravel()) - set(strs.tolist()))), sec=round(time.time() - t0, 2))
            log.write(json.dumps(rec) + "\n"); log.flush()
            if step % 10 == 0:
                print(rec, flush=True)
                torch.save(model.state_dict(), f"{out}/model.pt")
    torch.save(model.state_dict(), f"{out}/model.pt")


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=300)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--out", default="results/grpo_n2")
    ap.add_argument("--init", default=None)
    a = ap.parse_args()
    main(a.steps, a.lr, a.out, a.init)
