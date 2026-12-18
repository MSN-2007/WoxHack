"""MoneyTrail FastAPI application and investigation endpoints."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import io
import json
from typing import Literal, Optional
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import pandas as pd
from pydantic import BaseModel, Field

from backend.service import (
    DB_PATH,
    DEFAULT_TX_PATH,
    MODEL_BUNDLE,
    ensure_analyzed_if_empty,
    get_conn,
    init_db,
    load_transactions_df,
    run_full_analysis,
    store_transactions,
)
from data.generator import GeneratorConfig, generate_dataset
from ml.standout import compute_minimum_harm_freeze, simulate_launderer_evasion


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="MoneyTrail AML & Fraud Detection API",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    """Health check verifying API and SQLite readiness."""
    return {"status": "ok", "service": "moneytrail", "db_ready": DB_PATH.exists()}


@app.post("/demo/load")
def load_demo(seed: int = 42) -> dict:
    """Load the seeded 5,000-transaction demo dataset into SQLite."""
    if seed == 42 and DEFAULT_TX_PATH.exists():
        df = pd.read_csv(DEFAULT_TX_PATH)
    else:
        df, _, _ = generate_dataset(GeneratorConfig(seed=seed, total_txs=5000))
    info = store_transactions(df, dataset_name=f"seeded_demo_seed{seed}.csv")
    return {"status": "loaded", **info}


@app.post("/upload")
async def upload_transactions(file: UploadFile = File(...)) -> dict:
    """Upload a CSV of transactions (from, to, amount, time)."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}") from exc

    try:
        info = store_transactions(df, dataset_name=file.filename)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid transaction schema: {exc}") from exc
    return {"status": "uploaded", **info}


@app.post("/analyze")
def analyze(run_quantum: bool = True) -> dict:
    """Run graph+rule detection and Classical + Quantum SVM scoring on active data."""
    try:
        return run_full_analysis(run_quantum_scoring=run_quantum)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/metrics")
def get_latest_metrics() -> dict:
    """Fetch the latest stored analysis run summary and model comparison."""
    ensure_analyzed_if_empty()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT dataset_name, summary_json, model_comparison_json, created_at FROM analysis_runs ORDER BY id DESC LIMIT 1"
        ).fetchone()
    if not row:
        return {"has_run": False, "summary": None, "model_comparison": None}
    return {
        "has_run": True,
        "created_at": row["created_at"],
        "summary": json.loads(row["summary_json"]),
        "model_comparison": json.loads(row["model_comparison_json"]),
    }


@app.get("/alerts")
def get_alerts(
    pattern: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
) -> dict:
    """List detected AML alerts with plain-English explanations."""
    query = "SELECT * FROM alerts"
    clauses = []
    params = []
    if pattern and pattern != "all":
        clauses.append("pattern = ?")
        params.append(pattern)
    if severity and severity != "all":
        clauses.append("severity = ?")
        params.append(severity)
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY CASE severity WHEN 'high' THEN 0 ELSE 1 END, total_amount DESC"

    ensure_analyzed_if_empty()
    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()

    alerts = [
        {
            "alert_id": r["alert_id"],
            "pattern": r["pattern"],
            "severity": r["severity"],
            "primary_account": r["primary_account"],
            "accounts": json.loads(r["accounts_json"]),
            "tx_ids": json.loads(r["tx_ids_json"]),
            "total_amount": r["total_amount"],
            "reason": r["reason"],
            "metadata": json.loads(r["metadata_json"]),
        }
        for r in rows
    ]
    return {"count": len(alerts), "alerts": alerts}


@app.get("/graph")
def get_graph(
    pattern: str = Query(default="all"),
    max_edges: int = Query(default=320, ge=20, le=1500),
) -> dict:
    """Return Cytoscape-ready suspicious network graph with flagged and context edges."""
    ensure_analyzed_if_empty()
    with get_conn() as conn:
        alert_rows = conn.execute("SELECT * FROM alerts").fetchall()
        acct_rows = conn.execute("SELECT * FROM account_scores").fetchall()
        tx_rows = conn.execute(
            "SELECT tx_id, from_acct, to_acct, amount, time FROM transactions ORDER BY ts ASC"
        ).fetchall()

    if not tx_rows:
        return {"nodes": [], "edges": [], "stats": {"nodes": 0, "edges": 0}}

    acct_map = {r["account"]: dict(r) for r in acct_rows}
    alert_tx_patterns: dict[str, set[str]] = {}
    focus_accounts: set[str] = set()

    for r in alert_rows:
        if pattern != "all" and r["pattern"] != pattern:
            continue
        for tid in json.loads(r["tx_ids_json"]):
            alert_tx_patterns.setdefault(tid, set()).add(r["pattern"])
        for a in json.loads(r["accounts_json"]):
            focus_accounts.add(a)

    # Prioritize alert transactions first, then contextual high-value neighbor edges
    alert_edges = []
    context_edges = []
    for r in tx_rows:
        tid = r["tx_id"]
        src = r["from_acct"]
        dst = r["to_acct"]
        if tid in alert_tx_patterns:
            alert_edges.append((r, sorted(alert_tx_patterns[tid])))
        elif pattern == "all" and (src in focus_accounts or dst in focus_accounts):
            context_edges.append((r, []))
        elif not alert_rows:
            context_edges.append((r, []))

    selected_edges = alert_edges[:max_edges]
    remaining_slots = max(0, max_edges - len(selected_edges))
    if remaining_slots > 0:
        context_edges.sort(key=lambda x: x[0]["amount"], reverse=True)
        selected_edges.extend(context_edges[:remaining_slots])

    node_ids: set[str] = set()
    cy_edges = []
    for r, pats in selected_edges:
        src = r["from_acct"]
        dst = r["to_acct"]
        node_ids.add(src)
        node_ids.add(dst)
        cy_edges.append(
            {
                "data": {
                    "id": r["tx_id"],
                    "source": src,
                    "target": dst,
                    "amount": round(float(r["amount"]), 2),
                    "time": r["time"],
                    "is_alert_edge": len(pats) > 0,
                    "patterns": pats,
                    "label": f"${r['amount']:,.0f}",
                }
            }
        )

    cy_nodes = []
    for nid in sorted(node_ids):
        info = acct_map.get(nid)
        if info:
            patterns = json.loads(info["patterns_json"])
            is_rule = bool(info["is_flagged_rule"])
            c14 = bool(info["classical_14f_pred"])
            q4 = bool(info["quantum_4f_pred"])
            risk = float(info["risk_score"])
        else:
            patterns, is_rule, c14, q4, risk = [], False, False, False, 0.0

        primary_pat = patterns[0] if patterns else ("ml_flagged" if (c14 or q4) else "normal")
        cy_nodes.append(
            {
                "data": {
                    "id": nid,
                    "label": nid,
                    "risk_score": risk,
                    "is_flagged_rule": is_rule,
                    "classical_pred": c14,
                    "quantum_pred": q4,
                    "patterns": patterns,
                    "primary_pattern": primary_pat,
                }
            }
        )

    return {
        "nodes": cy_nodes,
        "edges": cy_edges,
        "stats": {
            "nodes": len(cy_nodes),
            "edges": len(cy_edges),
            "alert_edges": sum(1 for e in cy_edges if e["data"]["is_alert_edge"]),
        },
    }


@app.get("/accounts")
def list_accounts(
    q: str = Query(default=""),
    only_flagged: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=1000),
) -> dict:
    """Searchable risk-ranked account directory for AML investigators."""
    ensure_analyzed_if_empty()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT s.account, s.is_flagged_rule, s.patterns_json, s.classical_14f_pred,
                   s.quantum_4f_pred, s.risk_score,
                   COALESCE(d.status, 'open') AS disposition
            FROM account_scores s
            LEFT JOIN account_dispositions d ON d.account = s.account
            ORDER BY s.risk_score DESC, s.account ASC
            """
        ).fetchall()

    q_norm = q.strip().lower()
    items = []
    for r in rows:
        if q_norm and q_norm not in r["account"].lower():
            continue
        is_flagged = bool(r["is_flagged_rule"] or r["classical_14f_pred"] or r["quantum_4f_pred"])
        if only_flagged and not is_flagged:
            continue
        items.append(
            {
                "account": r["account"],
                "risk_score": r["risk_score"],
                "is_flagged_rule": bool(r["is_flagged_rule"]),
                "classical_14f_pred": bool(r["classical_14f_pred"]),
                "quantum_4f_pred": bool(r["quantum_4f_pred"]),
                "patterns": json.loads(r["patterns_json"]),
                "disposition": r["disposition"],
            }
        )
        if len(items) >= limit:
            break
    return {"count": len(items), "accounts": items}


class DispositionRequest(BaseModel):
    status: Literal["open", "under_review", "escalated_sar", "frozen", "dismissed"]
    note: str = Field(default="", max_length=500)


@app.post("/accounts/{account_id}/disposition")
def set_account_disposition(account_id: str, req: DispositionRequest) -> dict:
    """Persist investigator case status and compliance note for an account."""
    ensure_analyzed_if_empty()
    with get_conn() as conn:
        exists = conn.execute(
            "SELECT 1 FROM account_scores WHERE account = ?", (account_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Account '{account_id}' not found.")
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            """
            INSERT OR REPLACE INTO account_dispositions (account, status, note, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (account_id, req.status, req.note.strip(), now),
        )
        conn.commit()
    return {
        "account": account_id,
        "status": req.status,
        "note": req.note.strip(),
        "updated_at": now,
    }


@app.get("/export/sar")
def export_sar_csv() -> StreamingResponse:
    """Export flagged accounts and plain-English reasons as a compliance SAR CSV."""
    ensure_analyzed_if_empty()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT s.account, s.risk_score, s.is_flagged_rule, s.patterns_json,
                   s.classical_14f_pred, s.quantum_4f_pred, s.reasons_json,
                   COALESCE(d.status, 'open') AS disposition,
                   COALESCE(d.note, '') AS note
            FROM account_scores s
            LEFT JOIN account_dispositions d ON d.account = s.account
            WHERE s.is_flagged_rule = 1 OR s.classical_14f_pred = 1 OR s.quantum_4f_pred = 1
            ORDER BY s.risk_score DESC, s.account ASC
            """
        ).fetchall()

    records = [
        {
            "account": r["account"],
            "risk_score": r["risk_score"],
            "disposition": r["disposition"],
            "rule_flagged": bool(r["is_flagged_rule"]),
            "classical_svm_flagged": bool(r["classical_14f_pred"]),
            "quantum_svm_flagged": bool(r["quantum_4f_pred"]),
            "patterns": ";".join(json.loads(r["patterns_json"])),
            "reasons": " | ".join(json.loads(r["reasons_json"])),
            "analyst_note": r["note"],
        }
        for r in rows
    ]
    sar_cols = [
        "account",
        "risk_score",
        "disposition",
        "rule_flagged",
        "classical_svm_flagged",
        "quantum_svm_flagged",
        "patterns",
        "reasons",
        "analyst_note",
    ]
    buf = io.StringIO()
    pd.DataFrame(records, columns=sar_cols).to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=moneytrail_sar_report.csv"},
    )


@app.get("/accounts/{account_id}")
def get_account_detail(account_id: str) -> dict:
    """Return full 'why flagged' profile, features, ML verdicts, disposition, and transactions."""
    ensure_analyzed_if_empty()
    with get_conn() as conn:
        acct_row = conn.execute(
            "SELECT * FROM account_scores WHERE account = ?", (account_id,)
        ).fetchone()
        disp_row = conn.execute(
            "SELECT status, note, updated_at FROM account_dispositions WHERE account = ?",
            (account_id,),
        ).fetchone()
        tx_rows = conn.execute(
            """
            SELECT tx_id, from_acct, to_acct, amount, time
            FROM transactions
            WHERE from_acct = ? OR to_acct = ?
            ORDER BY ts ASC
            """,
            (account_id, account_id),
        ).fetchall()
        alert_rows = conn.execute("SELECT * FROM alerts").fetchall()

    if not acct_row and not tx_rows:
        raise HTTPException(status_code=404, detail=f"Account '{account_id}' not found.")

    related_alerts = []
    for r in alert_rows:
        accts = json.loads(r["accounts_json"])
        if account_id in accts:
            related_alerts.append(
                {
                    "alert_id": r["alert_id"],
                    "pattern": r["pattern"],
                    "severity": r["severity"],
                    "primary_account": r["primary_account"],
                    "total_amount": r["total_amount"],
                    "reason": r["reason"],
                }
            )

    if acct_row:
        profile = {
            "account": acct_row["account"],
            "is_flagged_rule": bool(acct_row["is_flagged_rule"]),
            "patterns": json.loads(acct_row["patterns_json"]),
            "reasons": json.loads(acct_row["reasons_json"]),
            "classical_14f_pred": bool(acct_row["classical_14f_pred"]),
            "classical_14f_score": acct_row["classical_14f_score"],
            "classical_4f_pred": bool(acct_row["classical_4f_pred"]),
            "quantum_4f_pred": bool(acct_row["quantum_4f_pred"]),
            "quantum_4f_score": acct_row["quantum_4f_score"],
            "risk_score": acct_row["risk_score"],
            "features": json.loads(acct_row["features_json"]),
        }
    else:
        profile = {
            "account": account_id,
            "is_flagged_rule": False,
            "patterns": [],
            "reasons": ["Run analysis to score this account."],
            "classical_14f_pred": False,
            "classical_14f_score": 0.0,
            "classical_4f_pred": False,
            "quantum_4f_pred": False,
            "quantum_4f_score": 0.0,
            "risk_score": 0.0,
            "features": {},
        }

    return {
        **profile,
        "disposition": disp_row["status"] if disp_row else "open",
        "disposition_note": disp_row["note"] if disp_row else "",
        "disposition_updated_at": disp_row["updated_at"] if disp_row else None,
        "alerts": related_alerts,
        "total_transactions": len(tx_rows),
        "transactions": [
            {
                "tx_id": t["tx_id"],
                "from": t["from_acct"],
                "to": t["to_acct"],
                "amount": round(float(t["amount"]), 2),
                "time": t["time"],
                "direction": "out" if t["from_acct"] == account_id else "in",
            }
            for t in tx_rows[:500]
        ],
    }


class LaundererRequest(BaseModel):
    split_parts: int = Field(default=2, ge=1, le=5)
    extra_hops: int = Field(default=1, ge=0, le=4)
    delay_hours: float = Field(default=4.0, ge=0.0, le=48.0)
    run_quantum: bool = True


@app.post("/simulate/launderer")
def simulate_launderer(req: LaundererRequest) -> dict:
    """Phase 7a: Apply launderer evasion tactics and measure caught vs missed."""
    ensure_analyzed_if_empty()
    tx_df, _ = load_transactions_df()
    return simulate_launderer_evasion(
        tx_df,
        MODEL_BUNDLE,
        split_parts=req.split_parts,
        extra_hops=req.extra_hops,
        delay_hours=req.delay_hours,
        run_quantum=req.run_quantum,
    )


@app.get("/freeze-plan")
def get_freeze_plan() -> dict:
    """Phase 7b: Compute minimum-harm account freeze set breaking all detected loops."""
    ensure_analyzed_if_empty()
    tx_df, _ = load_transactions_df()
    with get_conn() as conn:
        alert_rows = conn.execute("SELECT * FROM alerts").fetchall()
        acct_rows = conn.execute("SELECT account, risk_score FROM account_scores").fetchall()

    alerts = [
        {
            "alert_id": r["alert_id"],
            "pattern": r["pattern"],
            "severity": r["severity"],
            "primary_account": r["primary_account"],
            "accounts": json.loads(r["accounts_json"]),
            "tx_ids": json.loads(r["tx_ids_json"]),
            "total_amount": r["total_amount"],
            "reason": r["reason"],
        }
        for r in alert_rows
    ]
    account_scores = {r["account"]: {"risk_score": r["risk_score"]} for r in acct_rows}
    return compute_minimum_harm_freeze(alerts, tx_df, account_scores=account_scores)
