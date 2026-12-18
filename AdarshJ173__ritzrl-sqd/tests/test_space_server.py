"""Tests for the stdlib JSON API in space/server.py, run against the real result files."""
import importlib
import json
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def srv():
    os.environ["SITE_DIR"] = str(ROOT / "docs")
    os.environ["RESULTS_DIR"] = str(ROOT / "results")
    sys.path.insert(0, str(ROOT / "space"))
    mod = importlib.import_module("server")
    importlib.reload(mod)
    mod.load.cache_clear()
    return mod


def test_bare_list_files_are_wrapped_with_default_molecule(srv):
    raw = json.loads((ROOT / "results" / "eval_v0_all.json").read_text())
    assert isinstance(raw, list)
    d = srv.load("eval_v0_all")
    assert len(d["records"]) == len(raw)
    assert all(r["mol"] == "N2" for r in d["records"])


def _independent_means(file, p):
    d = json.loads((ROOT / "results" / f"{file}.json").read_text())
    acc = {}
    for r in d["records"]:
        if r.get("p") == p:
            acc.setdefault((r["method"], r["r"]), []).append(r["traj"][-1][2])
    return {k: sum(v) / len(v) for k, v in acc.items()}


def test_summary_matches_an_independent_recomputation(srv):
    want = _independent_means("a3_n2_80", 0.05)
    got = srv.summary("a3_n2_80", {"p": "0.05"})["rows"]
    assert got, "no rows"
    for row in got:
        assert row["n"] == 5
        assert row["mean_mha"] == pytest.approx(want[(row["method"], row["r"])], abs=1e-3)


def test_summary_reproduces_the_published_80_string_means(srv):
    rows = srv.summary("a3_n2_80", {"p": "0.05"})["rows"]
    by = {}
    for row in rows:
        by.setdefault(row["method"], []).append(row["mean_mha"])
    # Means over the five held-out bonds, as printed in the README and model card.
    assert round(sum(by["hb"]) / len(by["hb"]), 2) == 13.87
    assert round(sum(by["rl3"]) / len(by["rl3"]), 2) == 14.93
    assert round(sum(by["pt2"]) / len(by["pt2"]), 2) == 12.60


def test_compare_pairs_runs_by_seed_and_counts_wins(srv):
    out = srv.compare("a3_n2_80", {"a": "hb", "b": "rl3", "p": "0.05"})
    rows = {row["r"]: row for row in out["rows"]}
    assert len(rows) == 5 and all(row["pairs"] == 5 for row in rows.values())
    # Pre-registered Test 3 verdict: rl3 beats heat-bath CI on only 2 of 5 held-out bonds.
    assert sum(row["mean_diff_mha"] < 0 for row in rows.values()) == 2
    # At 2.4 Angstrom rl3 is worse than heat-bath CI on every seed.
    assert rows[2.4]["b_better_in"] == 0


def test_compare_of_a_method_with_itself_is_zero(srv):
    out = srv.compare("a3_n2_80", {"a": "hb", "b": "hb", "p": "0.05"})
    assert out["rows"] == [] or all(row["mean_diff_mha"] == 0 for row in out["rows"])


@pytest.fixture(scope="module")
def http(srv):
    import threading
    from http.server import ThreadingHTTPServer
    from urllib.request import urlopen
    from urllib.error import HTTPError

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), srv.Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{httpd.server_address[1]}"

    def get(path):
        try:
            with urlopen(base + path) as r:
                return r.status, r.headers, r.read()
        except HTTPError as e:
            return e.code, e.headers, e.read()

    yield get
    httpd.shutdown()


def test_http_health_and_cors(http):
    code, headers, body = http("/api/health")
    assert code == 200 and json.loads(body)["ok"] is True
    assert headers["Access-Control-Allow-Origin"] == "*"


def test_http_errors_are_json(http):
    assert http("/api/summary?file=nope")[0] == 404
    assert http("/api/nothing")[0] == 404
    assert http("/api/records?file=a3_n2_80&limit=abc")[0] == 400


def test_http_negative_limit_returns_no_records(http):
    code, _, body = http("/api/records?file=a3_n2_80&limit=-5")
    assert code == 200 and json.loads(body)["records"] == []


def test_http_serves_the_static_site(http):
    code, _, body = http("/")
    assert code == 200 and b"<html" in body.lower()
