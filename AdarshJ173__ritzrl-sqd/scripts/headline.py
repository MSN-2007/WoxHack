"""Print the pre-registered test-2 numbers as plain text (for a pod log).

  python scripts/headline.py stats.json 0.05
"""
import sys, json
s = json.load(open(sys.argv[1])); p = sys.argv[2]
t = s["table"]
for r in s["held"] or s["rs"]:
    cells = [f"{m}={t[m][p][str(r)]['mean']:.2f}" for m in s["methods"] if str(r) in t[m].get(p, {})]
    print(f"@@HEAD r={r} p={p} " + " ".join(cells), flush=True)
for ref in ("pt2", "sci"):
    c = s["comparisons"].get(f"selector_vs_{ref}@{float(p)}") or s["comparisons"].get(f"selector_vs_{ref}@{p}")
    if c:
        print(f"@@HEAD selector_vs_{ref}@{p} better_on={c['geoms_better']}/{c['geoms']} sign_p={c['sign_p']:.4f}", flush=True)
