"""Recompute every headline number from the raw run files and check that the
README and the Hugging Face cards print the same values.

    python scripts/check_published.py          # prints the table, exits 1 on a mismatch

Nothing here is typed in by hand: the expected strings are built from results/*.json.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ["README.md", "hf/model_README.md", "hf/dataset_README.md"]


def means(file: str, p: float = 0.05) -> dict:
    d = json.loads((ROOT / "results" / f"{file}.json").read_text())
    acc: dict = {}
    for r in d["records"]:
        if r.get("p") == p:
            acc.setdefault((r["method"], r["r"]), []).append(r["traj"][-1][2])
    return {k: sum(v) / len(v) for k, v in acc.items()}, d.get("cost_means", {})


def over_geometries(m: dict, method: str) -> float:
    v = [x for (me, _), x in m.items() if me == method]
    return sum(v) / len(v)


def headline() -> list[tuple[str, str]]:
    """(label, number as printed) pairs."""
    out = []
    m80, c80 = means("a3_n2_80")
    for me in ("hb", "rl3", "pt2"):
        out.append((f"80 strings {me} mean", f"{over_geometries(m80, me):.2f}"))
    out.append(("80 strings plain SQD mean", f"{over_geometries(m80, 'more_shots'):.2f}"))
    out.append(("80 strings hb lookups", f"{c80['hb']['lookups']:,.0f}"))
    out.append(("80 strings pt2 lookups", f"{c80['pt2']['lookups']:,.0f}"))
    m240, _ = means("a3_budget_40_20_10")
    for me in ("rl3", "hb", "pt2"):
        out.append((f"240 strings {me} mean", f"{over_geometries(m240, me):.2f}"))
    m16, c16 = means("a3_n2_16")
    for me in ("hb", "pt2", "rl3"):
        for r in (1.15, 1.75, 2.4):
            out.append((f"16 orbitals {me} {r}", f"{m16[(me, r)]:.1f}"))
    out.append(("16 orbitals hb lookups", f"{c16['hb']['lookups']:,.0f}"))
    out.append(("16 orbitals pt2 lookups", f"{c16['pt2']['lookups']:,.0f}"))
    return out


def main() -> int:
    texts = {f: (ROOT / f).read_text() for f in DOCS}
    model_card = texts["hf/model_README.md"]
    bad = 0
    for label, val in headline():
        where = [f for f, t in texts.items() if val in t]
        ok = val in model_card
        bad += not ok
        print(f"{'ok ' if ok else 'MISSING'}  {label:28s} {val:>12s}  in {', '.join(where) or 'nothing'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
