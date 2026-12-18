"""RitzRL-SQD Space: serves the explorer and a read-only JSON API over the raw run files.

Standard library only. Every number the API returns is computed at request time
from the JSON files in RESULTS; nothing is hardcoded.
"""
from __future__ import annotations

import json
import math
import os
import statistics as st
from collections import defaultdict
from functools import lru_cache
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

SITE = Path(os.environ.get("SITE_DIR", "/app/site"))
RESULTS = Path(os.environ.get("RESULTS_DIR", "/app/results"))
PORT = int(os.environ.get("PORT", "7860"))


def run_files():
    return sorted(p.stem for p in RESULTS.glob("*.json") if not p.stem.startswith("stats"))


@lru_cache(maxsize=64)
def load(name: str) -> dict:
    if name not in run_files():
        raise KeyError(name)
    d = json.loads((RESULTS / f"{name}.json").read_text())
    if isinstance(d, list):  # early v0 evaluation files: a bare list of N2 records
        d = {"records": [{**r, "mol": r.get("mol", "N2")} for r in d]}
    return d


def final_err(rec):
    t = rec.get("traj") or []
    if not t or len(t[-1]) < 3:
        return None
    v = t[-1][2]
    return v if isinstance(v, (int, float)) and math.isfinite(v) else None


def fnum(x):
    return None if x in (None, "") else float(x)


def match(rec, q):
    for key in ("method", "mol"):
        if key in q and rec.get(key) != q[key]:
            return False
    for key in ("r", "p"):
        if key in q:
            want = fnum(q[key])
            got = rec.get(key)
            if want is None and got is not None:
                return False
            if want is not None and (got is None or abs(float(got) - want) > 1e-9):
                return False
    return True


def summary(name, q):
    d = load(name)
    groups = defaultdict(list)
    for rec in d["records"]:
        if not match(rec, q):
            continue
        e = final_err(rec)
        if e is not None:
            groups[(rec["mol"], rec["method"], rec["r"], rec.get("p"))].append(e)
    rows = []
    for (mol, method, r, p), errs in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2], kv[0][3] if kv[0][3] is not None else -1)):
        rows.append({"mol": mol, "method": method, "r": r, "p": p, "n": len(errs),
                     "mean_mha": round(st.mean(errs), 4),
                     "sd_mha": round(st.stdev(errs), 4) if len(errs) > 1 else None,
                     "min_mha": round(min(errs), 4), "max_mha": round(max(errs), 4)})
    return {"file": name, "budget": d.get("budget"), "cost_means": d.get("cost_means"),
            "n_records": len(d["records"]), "rows": rows}


def compare(name, q):
    a, b = q.get("a", "hb"), q.get("b", "rl3")
    d = load(name)
    paired = defaultdict(dict)
    for rec in d["records"]:
        if "p" in q and not match(rec, {"p": q["p"]}):
            continue
        e = final_err(rec)
        if e is not None and rec["method"] in (a, b):
            paired[(rec["mol"], rec["r"], rec.get("p"), rec["seed"])][rec["method"]] = e
    by_geom = defaultdict(list)
    for (mol, r, p, seed), m in paired.items():
        if a in m and b in m:
            by_geom[(mol, r, p)].append(m[b] - m[a])
    rows = [{"mol": mol, "r": r, "p": p, "pairs": len(diffs),
             "mean_diff_mha": round(st.mean(diffs), 4),
             "b_better_in": sum(x < 0 for x in diffs)}
            for (mol, r, p), diffs in sorted(by_geom.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2] or 0))]
    return {"file": name, "a": a, "b": b, "diff": f"{b} - {a} (negative means {b} is closer to FCI)", "rows": rows}


def records(name, q):
    d = load(name)
    limit = max(0, min(int(q.get("limit", 200)), 2000))
    out = [r for r in d["records"] if match(r, q)]
    return {"file": name, "total": len(out), "records": out[:limit], "refs": d.get("refs")}


API_DOC = {
    "about": "Read-only API over the raw RitzRL-SQD run files. Errors are final energy minus exact FCI, in mHa.",
    "endpoints": {
        "/api/health": "liveness",
        "/api/files": "run files and record counts",
        "/api/summary?file=a3_n2_80&p=0.05": "mean/sd/min/max final error by molecule, method, geometry and noise",
        "/api/compare?file=a3_n2_80&a=hb&b=rl3&p=0.05": "seed-paired difference b - a per geometry",
        "/api/records?file=zs_c2h4&method=rl3&r=90&p=0.05&limit=20": "raw records with full trajectories",
    },
    "filters": "method, mol, r, p (use p= for classical SCI runs that have no noise)",
    "source": "https://github.com/AdarshJ173/ritzrl-sqd",
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(SITE), **k)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def _json(self, obj, code=200):
        body = json.dumps(obj, indent=1).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if not u.path.startswith("/api"):
            return super().do_GET()
        q = {k: v[-1] for k, v in parse_qs(u.query, keep_blank_values=True).items()}
        try:
            if u.path in ("/api", "/api/"):
                return self._json(API_DOC)
            if u.path == "/api/health":
                return self._json({"ok": True, "files": len(run_files())})
            if u.path == "/api/files":
                return self._json([{"file": n, "records": len(load(n)["records"]), "budget": load(n).get("budget")} for n in run_files()])
            name = q.pop("file", "a3_n2_80")
            q.pop("limit", None) if u.path != "/api/records" else None
            fn = {"/api/summary": summary, "/api/compare": compare, "/api/records": records}.get(u.path)
            if fn is None:
                return self._json({"error": "unknown endpoint", "see": "/api"}, 404)
            return self._json(fn(name, q))
        except KeyError:
            return self._json({"error": "unknown file", "files": run_files()}, 404)
        except (ValueError, TypeError) as exc:
            return self._json({"error": str(exc)}, 400)

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    print(f"serving {SITE} and {RESULTS} on :{PORT}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
