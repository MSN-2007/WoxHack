"""Amendment 3 trainer: PT2-free proposer, multi-round GRPO.

Each episode starts from an SQD start on a TRAINING bond only. The policy acts in
all ROUNDS rounds (samples PER_ROUND strings per round from heat-bath candidates);
the reward is the whole-episode drop E(S0) - E(S_ROUNDS) in mHa. G rollouts per
start form a group; advantages are standardised within the group.
Rollouts run in worker processes on a frozen copy of the weights; the main
process recomputes log-probabilities with gradients from the saved features.

python scripts/train_rl3.py --steps 60 --B 6 --G 8 --workers 48 --out results/rl3_n2
"""
import os, sys, json, time, argparse
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, ".")
from multiprocessing import Pool
import numpy as np
import torch

TRAIN_R = [1.0, 1.3, 1.6, 1.9, 2.2]
NOISE = [0.02, 0.05]
SEEDS = [100, 101, 102, 103]
W = {}


def rollout(args):
    state, r, p, seed, rs = args
    from ritzrl.methods import start, sample_counts, ROUNDS, PER_ROUND
    from ritzrl.pt2 import solve
    from ritzrl.heatbath import cheap_features
    from ritzrl.rl3 import Policy3
    m = Policy3(); m.load_state_dict(state); m.eval()
    space, e0, strs, occ, _ = start("N2", r, p, seed)
    counts = sample_counts("N2", r, p, seed)
    gen = torch.Generator().manual_seed(rs)
    e, c, strs, occ = solve(space, strs)
    steps = []
    for _ in range(ROUNDS):
        cand, f, _ = cheap_features(space, e, c, strs, occ, counts)
        idx = m.sample(torch.tensor(f), PER_ROUND, gen).numpy()
        steps.append((f, idx))
        e, c, strs, occ = solve(space, np.union1d(strs, cand[idx]))
    return (e0 - e) * 1000, steps, (e - space.e_fci) * 1000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=60)
    ap.add_argument("--B", type=int, default=6, help="starts per step")
    ap.add_argument("--G", type=int, default=8, help="rollouts per start")
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--workers", type=int, default=len(os.sched_getaffinity(0)))
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--out", default="results/rl3_n2")
    a = ap.parse_args()
    from ritzrl.rl3 import Policy3
    torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed)
    pol = Policy3(); opt = torch.optim.Adam(pol.parameters(), lr=a.lr)
    os.makedirs(a.out, exist_ok=True)
    jobs_all = [(r, p, s) for r in TRAIN_R for p in NOISE for s in SEEDS]
    log = []
    t0 = time.time()
    with Pool(a.workers) as pool:
        for step in range(a.steps + 1):
            picks = [jobs_all[i] for i in rng.choice(len(jobs_all), a.B, replace=False)]
            state = {k: v.detach().clone() for k, v in pol.state_dict().items()}
            greedy_eval = step % 10 == 0
            args = [(state, r, p, s, int(rng.integers(1 << 30))) for (r, p, s) in picks for _ in range(a.G)]
            res = pool.map(rollout, args, chunksize=1)
            R = np.array([x[0] for x in res]).reshape(a.B, a.G)
            err = np.array([x[2] for x in res]).reshape(a.B, a.G)
            adv = (R - R.mean(1, keepdims=True)) / (R.std(1, keepdims=True) + 1e-6)
            rec = dict(step=step, sec=round(time.time() - t0, 1), reward_mean=float(R.mean()),
                       err_mean=float(err.mean()), err_best=float(err.min(1).mean()),
                       beta=float(pol.beta), starts=[list(x) for x in picks])
            if step == a.steps:
                log.append(rec); print("@@RL3", json.dumps(rec), flush=True); break
            opt.zero_grad()
            loss = torch.zeros(())
            for i, (_, steps, _) in enumerate(res):
                A = float(adv.flat[i])
                if A == 0:
                    continue
                lp = sum(Policy3.logp(pol(torch.tensor(f)), torch.tensor(idx)) for f, idx in steps)
                loss = loss - A * lp / len(res)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(pol.parameters(), 1.0)
            opt.step()
            rec["loss"] = float(loss)
            log.append(rec)
            print("@@RL3", json.dumps(rec), flush=True)
            torch.save(pol.state_dict(), f"{a.out}/model.pt")  # final-step checkpoint is the one evaluated
            json.dump(dict(args=vars(a), train_r=TRAIN_R, noise=NOISE, seeds=SEEDS, log=log),
                      open(f"{a.out}/train_log.json", "w"), indent=1)
    torch.save(pol.state_dict(), f"{a.out}/model.pt")
    json.dump(dict(args=vars(a), train_r=TRAIN_R, noise=NOISE, seeds=SEEDS, log=log),
              open(f"{a.out}/train_log.json", "w"), indent=1)


if __name__ == "__main__":
    main()
