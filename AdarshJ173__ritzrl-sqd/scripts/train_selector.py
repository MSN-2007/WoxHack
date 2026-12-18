"""GRPO training of the RitzRL selector on TRAIN bond lengths only.

State = an SQD subspace (start of 40 strings from noisy samples, or a later
round of a PT2-greedy trajectory). Action = 10 new strings drawn from the
policy (Plackett-Luce). Reward = Rayleigh-Ritz energy drop in mHa.
"""
import os, sys, json, time, argparse, pickle
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np
import torch
from ritzrl.methods import start, load
from ritzrl.pt2 import solve
from ritzrl.selector import Selector, candidate_features
from ritzrl.sqd import popcount

TRAIN_R = [1.0, 1.3, 1.6, 1.9, 2.2]
NOISE = [0.02, 0.05]
SEEDS = [100, 101, 102, 103]
K_ADD, ROUNDS = 10, 4


def sample_counts(name, r, p, seed):
    al, be = load(name, r)["samples"][p]
    idx = np.random.default_rng(seed).choice(len(al), size=len(al) // 2, replace=False)
    raw = np.concatenate([al[idx], be[idx]])
    raw = raw[popcount(raw) == load(name, r)["space"].nelec[0]]
    v, c = np.unique(raw, return_counts=True)
    return dict(zip(v.tolist(), c.tolist()))


def make_states(args):
    r, p, seed = args
    space, e, strs, occ, _ = start("N2", r, p, seed)
    counts = sample_counts("N2", r, p, seed)
    out = []
    e, c, strs, occ = solve(space, strs)
    for rnd in range(ROUNDS):
        pool, f = candidate_features(space, e, c, strs, occ, counts)
        out.append(dict(r=r, p=p, seed=seed, round=rnd, e=e, strs=strs, pool=pool, f=f))
        top = pool[np.argsort(f[:, 1])[:K_ADD]]  # PT2-greedy step (feature 1 = PT2 rank)
        e, c, strs, occ = solve(space, np.union1d(strs, top))
    return out


def energy(args):
    r, strs = args
    return solve(load("N2", r)["space"], strs)[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=150)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--B", type=int, default=8)
    ap.add_argument("--G", type=int, default=8)
    ap.add_argument("--beta", type=float, default=3.0)
    ap.add_argument("--out", default="results/selector_n2")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    cache = "data/selector_states_train.pkl"
    with Pool(a.workers) as pool:
        if os.path.exists(cache):
            states = pickle.load(open(cache, "rb"))
        else:
            t = time.time()
            jobs = [(r, p, s) for r in TRAIN_R for p in NOISE for s in SEEDS]
            states = [x for xs in pool.map(make_states, jobs) for x in xs]
            pickle.dump(states, open(cache, "wb"))
            print(f"{len(states)} states in {time.time()-t:.0f}s", flush=True)
        assert all(st["r"] in TRAIN_R for st in states)
        torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed)
        model = Selector(beta=a.beta)
        opt = torch.optim.Adam(model.parameters(), lr=a.lr)
        log = open(f"{a.out}/train_log.jsonl", "w")
        for step in range(a.steps):
            t = time.time()
            batch = [states[i] for i in rng.choice(len(states), a.B, replace=False)]
            feats = [torch.tensor(st["f"]) for st in batch]
            draws = [model.sample(f, K_ADD, a.G) for f in feats]
            greedy = [model.greedy(f, K_ADD) for f in feats]
            jobs = []
            for st, (idx, _), gi in zip(batch, draws, greedy):
                for row in idx.numpy():
                    jobs.append((st["r"], np.union1d(st["strs"], st["pool"][row])))
                jobs.append((st["r"], np.union1d(st["strs"], st["pool"][gi])))
                jobs.append((st["r"], np.union1d(st["strs"], st["pool"][np.argsort(st["f"][:, 1])[:K_ADD]])))
            es = np.array(pool.map(energy, jobs)).reshape(a.B, a.G + 2)
            loss, R, Rg, Rp = 0.0, [], [], []
            for st, (idx, lp), e in zip(batch, draws, es):
                rew = (st["e"] - e[:a.G]) * 1000
                R.append(rew.mean()); Rg.append((st["e"] - e[a.G]) * 1000); Rp.append((st["e"] - e[a.G + 1]) * 1000)
                sd = rew.std()
                if sd < 1e-6:
                    continue
                adv = torch.tensor((rew - rew.mean()) / sd, dtype=torch.float32)
                loss = loss - (adv * lp).mean() / a.B
            if torch.is_tensor(loss):
                opt.zero_grad(); loss.backward(); opt.step()
            rec = dict(step=step, reward=float(np.mean(R)), greedy=float(np.mean(Rg)), pt2=float(np.mean(Rp)),
                       beta=float(model.beta), sec=time.time() - t)
            log.write(json.dumps(rec) + "\n"); log.flush()
            if step % 5 == 0:
                print(rec, flush=True)
                torch.save(model.state_dict(), f"{a.out}/model.pt")
        torch.save(model.state_dict(), f"{a.out}/model.pt")


if __name__ == "__main__":
    main()
