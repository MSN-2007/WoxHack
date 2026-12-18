"""Rebuild a results file from slim_dump.py chunks copied out of a pod log.

  python scripts/slim_decode.py TAG log.txt out.json
Each run record keeps one trajectory point (final size, final error); the seed-mean
error per round goes in 'mean_traj'. Reports any chunk whose crc32 does not match.
"""
import sys, re, json, gzip, base64, zlib, struct
import numpy as np

tag, log, out = sys.argv[1:4]
parts, total, bad = {}, None, []
for line in open(log):
    m = re.search(rf"@@{tag} (\d+)/(\d+) ([0-9a-f]{{8}}) (\S+)", line)
    if m:
        i, total = int(m[1]), int(m[2])
        if zlib.crc32(m[4].encode()) != int(m[3], 16):
            bad.append(i)
        parts[i] = m[4]
if bad or total is None or len(parts) != total:
    sys.exit(f"chunks: have {sorted(parts)} of {total}; crc mismatch in {bad}")
blob = gzip.decompress(base64.b64decode("".join(parts[i] for i in range(total))))
hl = struct.unpack("<I", blob[:4])[0]
h = json.loads(blob[4:4 + hl])
a = np.frombuffer(blob[4 + hl:], dtype=np.uint32)
rows = a[:h["nrows"] * 6].reshape(-1, 6)
tr = a[h["nrows"] * 6:].reshape(h["ngroups"], -1)
fci = {x["r"]: x["e_fci"] for x in h["refs"]}
P = lambda i: None if i == 255 else h["ps"][i]
recs = []
for ri, p, s, mi, n, e in rows.tolist():
    r = h["rs"][ri]
    recs.append(dict(mol=h["mol"], r=r, p=P(p), seed=s, method=h["methods"][mi], e_fci=fci[r],
                     traj=[(n, fci[r] + e / 1e5, e / 100)]))
k = h["rounds"]
mean = [dict(method=h["methods"][g[0]], r=h["rs"][g[1]], p=P(g[2]),
             traj=[(int(g[3 + j]), g[3 + k + j] / 100) for j in range(k) if g[3 + j]]) for g in tr.tolist()]
json.dump(dict(refs=h["refs"], cost_means=h.get("cost", {}), records=recs + h["failed"], budget=h["budget"], mean_traj=mean), open(out, "w"))
print(f"wrote {out}: {len(recs)} runs, {len(mean)} groups, {len(h['failed'])} failed")
