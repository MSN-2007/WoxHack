"""Refresh docs/data/results.json (the explorer's systems format) from the decoded result files.

Keeps every existing system record and adds, from real runs only:
  N2      hb and rl3 errors at the held-out bonds (null elsewhere), budgets 80/120/160/240
  N2_16   CAS(10e,16o) at 1.15/1.75/2.4 A
  C2H4    frozen-rl3 zero-shot torsion scan
  FORMAMIDE  frozen-rl3 zero-shot C-N twist
Errors are mean mHa over seeds. Usage: python scripts/export_explorer.py"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from export_bench import summarise

OUT = "docs/data/results.json"
NOISE = {"0.02": "0.02", "0.05": "0.05"}


def record(path, keep_methods=None):
    s = summarise(path)
    refs = s["refs"]
    rec = dict(rs=s["rs"], exact=dict(fci=[refs[str(r)]["e_fci"] for r in s["rs"]]), budget=s["budget"]["total"] if isinstance(s["budget"], dict) else 80, err={})
    for P, block in s["data"].items():
        rec["err"][NOISE.get(P, P)] = {m: [None if v is None else round(v["err"], 4) for v in rows]
                                      for m, rows in block.items() if keep_methods is None or m in keep_methods}
    return rec, s


def strings(path):
    b = json.load(open(path)).get("budget")
    if isinstance(b, dict):
        return b.get("total") or b["k0"] + b["rounds"] * b["per_round"]
    if isinstance(b, str):
        k0, rounds, per = map(int, b.split(","))
        return k0 + rounds * per
    return 80


def main():
    d = json.load(open(OUT))
    S = d["systems"]
    n2 = {k: v for k, v in S["N2"].items() if k not in ("budgets", "pareto")}
    # held-out hb/rl3 at 80 strings, aligned to the explorer's 10 bonds
    a3, s80 = record("results/a3_n2_80.json")
    for P, block in a3["err"].items():
        for m in ("hb", "rl3"):
            if m in block:
                n2["err"].setdefault(P, {})[m] = [block[m][a3["rs"].index(r)] if r in a3["rs"] else None for r in n2["rs"]]
    budgets = {"80": {k: v for k, v in n2.items() if k != "weights"}}
    for f in ("a3_budget_40_8_10", "a3_budget_40_12_10", "a3_budget_40_20_10"):
        p = f"results/{f}.json"
        rec, _ = record(p)
        rec["budget"] = strings(p)
        budgets[str(rec["budget"])] = rec
    n2["budgets"] = budgets
    # pareto at 80 strings: screening lookups as a percent of PT2's, mean error at 5% noise
    pt2 = s80["data"]["0.05"]["pt2"]
    pt2_lk = next(v["lookups"] for v in pt2 if v)
    rows = []
    for m, vals in s80["data"]["0.05"].items():
        v = [x for x in vals if x]
        if not v or not v[0]["lookups"]:  # SCI and plain SQD report no screening lookups
            continue
        rows.append(dict(method=m, cost=round(100 * v[0]["lookups"] / pt2_lk, 2), error=round(sum(x["err"] for x in v) / len(v), 2)))
    n2["pareto"] = rows
    S["N2"] = n2
    rec, _ = record("results/a3_n2_16.json"); rec["budget"] = strings("results/a3_n2_16.json"); S["N2_16"] = rec
    for key, f in (("C2H4", "zs_c2h4"), ("FORMAMIDE", "zs_formamide")):
        rec, s = record(f"results/{f}.json")
        rec["budget"] = strings(f"results/{f}.json")
        S[key] = rec
    json.dump(d, open(OUT, "w"), separators=(",", ":"))
    for k, v in S.items():
        print(k, v["rs"], v.get("budget"), {P: sorted(b) for P, b in v["err"].items()}, sorted(v.get("budgets", {})))
    print("pareto rows:", rows)


if __name__ == "__main__":
    main()
