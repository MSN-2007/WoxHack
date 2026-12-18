"""Build and cache active spaces, exact energies and noisy samples for a bond-length grid."""
import pickle, sys, os
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, ".")
from ritzrl.chem import build
from ritzrl.sqd import lucj_state, noisy_samples

NOISE = [0.0, 0.02, 0.05]
SHOTS = 20000

def one(args):
    name, r = args
    path = f"data/{name}_{r:.3f}.pkl"
    if os.path.exists(path):
        return path
    a = build(name, r)
    st = lucj_state(a)
    samples = {p: noisy_samples(a, SHOTS, p, seed=int(r * 1000), state=st) for p in NOISE}
    with open(path, "wb") as f:
        pickle.dump({"space": a, "samples": samples}, f)
    print(name, r, a.e_hf, a.e_ccsd, a.e_fci, flush=True)
    return path

if __name__ == "__main__":
    os.makedirs("data", exist_ok=True)
    name = sys.argv[1]
    rs = [float(x) for x in sys.argv[2].split(",")]
    with ProcessPoolExecutor(2) as ex:
        list(ex.map(one, [(name, r) for r in rs]))
