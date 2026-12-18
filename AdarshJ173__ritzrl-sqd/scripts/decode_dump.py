"""Rebuild a results file from the '@@TAG i/n chunk' lines that run_matrix.py prints to a pod log.

  python scripts/decode_dump.py TAG log.txt out.json
The chunks hold run_matrix.py's compact form; errors are kept to 1e-3 mHa.
"""
import sys, re, gzip, base64

tag, log, out = sys.argv[1:4]
parts, total = {}, None
for line in open(log):
    m = re.search(rf"@@{tag} (\d+)/(\d+) (\S+)", line)
    if m:
        parts[int(m[1])] = m[3]; total = int(m[2])
if total is None or len(parts) != total:
    sys.exit(f"incomplete: {len(parts)} of {total} chunks")
import json
c = json.loads(gzip.decompress(base64.b64decode("".join(parts[i] for i in range(total)))))
fci = {x["r"]: x["e_fci"] for x in c["refs"]}
recs = [dict(mol=c["mol"], r=r, p=p, seed=s, method=c["methods"][m], e_fci=fci[r], sec=sec,
             traj=[(n, fci[r] + e / 1e6, e / 1000) for n, e in zip(ns, es)])
        for r, p, s, m, sec, ns, es in c["rows"]]
json.dump(dict(refs=c["refs"], records=recs + c["failed"], budget=c.get("budget")), open(out, "w"))
print(f"wrote {out} from {total} chunks")
