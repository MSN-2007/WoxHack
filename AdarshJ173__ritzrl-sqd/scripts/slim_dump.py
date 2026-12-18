"""Print a run_matrix.py results file as a small binary dump for pod-log readback.

  python scripts/slim_dump.py out/matrix_n2.json TAG
Keeps, for every run, its final subspace size and final error (0.01 mHa), and for every
(method, r, noise) group the seed-mean error after each round. Lines are
'@@TAG i/n crc32 chunk' so a mistyped chunk is caught on decode (scripts/slim_decode.py).
"""
import sys, json, gzip, base64, zlib, struct
import numpy as np

path, tag = sys.argv[1:3]
d = json.load(open(path))
recs = [x for x in d["records"] if "error" not in x]
ms = sorted({x["method"] for x in recs})
rs = sorted({x["r"] for x in recs})
ps = sorted({x["p"] for x in recs if x["p"] is not None})
pi = lambda p: 255 if p is None else ps.index(p)
rows = np.array([[rs.index(x["r"]), pi(x["p"]), x["seed"], ms.index(x["method"]),
                  x["traj"][-1][0], round(x["traj"][-1][2] * 100)] for x in recs], dtype=np.uint32)
groups = {}
for x in recs:
    groups.setdefault((ms.index(x["method"]), rs.index(x["r"]), pi(x["p"])), []).append(x["traj"])
gk = sorted(groups)
nr = max(len(t) for v in groups.values() for t in v)
tr = np.zeros((len(gk), 3 + 2 * nr), dtype=np.uint32)
for i, k in enumerate(gk):
    ts = groups[k]
    tr[i, :3] = k
    for j in range(nr):
        pts = [t[j] for t in ts if len(t) > j]
        if pts:
            tr[i, 3 + j] = round(np.mean([p[0] for p in pts]))
            tr[i, 3 + nr + j] = round(np.mean([p[2] for p in pts]) * 100)
cost = {}
for m in ms:
    xs = [x for x in recs if x["method"] == m]
    cost[m] = dict(sec=round(float(np.mean([x.get("sec", 0) for x in xs])), 3),
                   **{k: round(float(np.mean([(x.get("cost") or {}).get(k, 0) for x in xs])), 3)
                      for k in ("lookups", "candidates", "select_sec")})
head = json.dumps(dict(fmt="slim1", cost=cost, mol=recs[0]["mol"] if recs else None, budget=d.get("budget"), methods=ms,
                       rs=rs, ps=ps, refs=d["refs"], rounds=nr, nrows=len(rows), ngroups=len(gk),
                       failed=[{k: x.get(k) for k in ("r", "p", "seed", "method", "error")} for x in d["records"] if "error" in x]),
                  separators=(",", ":")).encode()
blob = struct.pack("<I", len(head)) + head + rows.tobytes() + tr.tobytes()
raw = base64.b64encode(gzip.compress(blob, 9)).decode()
n = 2000
parts = [raw[i:i + n] for i in range(0, len(raw), n)]
for i, x in enumerate(parts):
    print(f"@@{tag} {i}/{len(parts)} {zlib.crc32(x.encode()):08x} {x}", flush=True)
print(f"@@{tag} END {len(parts)} {len(raw)}", flush=True)
