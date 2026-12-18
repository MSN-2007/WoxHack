"""Graph construction and time-ordered rule-based AML pattern detectors.

Detects three patterns from raw transaction records (from, to, amount, time):
1. Time-ordered bounded loops (3-5 hops, bounded window, preserved value).
2. Fan-in smurfing bursts (multiple distinct senders -> collector in short window).
3. Fast pass-through mules (inflow rapidly forwarded with high retention).

Every alert and account flag includes a plain-English explanation.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
import networkx as nx
import numpy as np
import pandas as pd


@dataclass
class RuleConfig:
    # Loop detection
    loop_min_hops: int = 3
    loop_max_hops: int = 5
    loop_max_window_hours: float = 24.0
    loop_min_retention: float = 0.70
    loop_max_growth: float = 1.05
    # Fan-in detection
    fan_in_window_hours: float = 12.0
    fan_in_min_senders: int = 5
    fan_in_min_mean_amount: float = 800.0
    fan_in_min_total_amount: float = 7000.0
    # Fast pass-through detection
    pass_through_max_delay_minutes: float = 180.0
    pass_through_min_ratio: float = 0.85
    pass_through_max_ratio: float = 1.03
    pass_through_min_amount: float = 2000.0


@dataclass
class Alert:
    alert_id: str
    pattern: str  # "loop" | "fan_in" | "pass_through"
    severity: str  # "high" | "medium"
    primary_account: str
    accounts: list[str]
    tx_ids: list[str]
    total_amount: float
    reason: str
    metadata: dict = field(default_factory=dict)


def normalize_transactions(df: pd.DataFrame) -> pd.DataFrame:
    """Standardize column names, validate values, and parse timestamps to UTC epoch seconds."""
    if df is None or len(df) == 0:
        raise ValueError("Transaction dataset is empty.")

    rename_map = {}
    cols = {str(c).lower().strip(): c for c in df.columns}
    for target, aliases in {
        "from": ["from", "from_acct", "source", "src", "sender"],
        "to": ["to", "to_acct", "target", "dst", "receiver"],
        "amount": ["amount", "amt", "value"],
        "time": ["time", "timestamp", "ts", "date", "datetime"],
        "tx_id": ["tx_id", "id", "transaction_id"],
    }.items():
        for alias in aliases:
            if alias in cols and target not in rename_map.values():
                rename_map[cols[alias]] = target
                break

    out = df.rename(columns=rename_map).copy()
    required = {"from", "to", "amount", "time"}
    missing = required - set(out.columns)
    if missing:
        raise ValueError(f"Missing required transaction columns: {sorted(missing)}")

    # Validate non-null / non-empty account identifiers BEFORE stringifying
    if out["from"].isna().any() or out["to"].isna().any():
        raise ValueError("Transaction 'from' and 'to' accounts cannot be empty or null.")
    out["from"] = out["from"].astype(str).str.strip()
    out["to"] = out["to"].astype(str).str.strip()
    if (out["from"] == "").any() or (out["to"] == "").any():
        raise ValueError("Transaction 'from' and 'to' accounts cannot be blank.")

    out["amount"] = pd.to_numeric(out["amount"], errors="raise")
    amt_vals = out["amount"].to_numpy(dtype=float)
    if not np.isfinite(amt_vals).all() or (amt_vals <= 0).any():
        raise ValueError("All transaction amounts must be finite numbers > 0.")

    if out["time"].isna().any():
        raise ValueError("Transaction 'time' column contains empty/null values.")
    if pd.api.types.is_numeric_dtype(out["time"]):
        out["ts"] = out["time"].astype(float)
        if not np.isfinite(out["ts"].to_numpy(dtype=float)).all():
            raise ValueError("Numeric timestamps must be finite.")
    else:
        dt = pd.to_datetime(out["time"], utc=True, errors="raise")
        if dt.isna().any():
            raise ValueError("Transaction 'time' column contains unparseable timestamps.")
        out["ts"] = (dt - pd.Timestamp("1970-01-01", tz="UTC")).dt.total_seconds()

    if "tx_id" not in out.columns or out["tx_id"].isna().any() or out["tx_id"].astype(str).duplicated().any():
        out["tx_id"] = [f"TX_{i:06d}" for i in range(1, len(out) + 1)]
    else:
        out["tx_id"] = out["tx_id"].astype(str).str.strip()

    out = out.sort_values("ts", kind="mergesort").reset_index(drop=True)
    return out


def build_transaction_graph(tx_df: pd.DataFrame) -> nx.MultiDiGraph:
    """Build a directed multigraph with transaction attributes on edges."""
    g = nx.MultiDiGraph()
    for src, dst, tx_id, amt, ts, t_str in zip(
        tx_df["from"], tx_df["to"], tx_df["tx_id"], tx_df["amount"], tx_df["ts"], tx_df["time"]
    ):
        g.add_edge(
            str(src),
            str(dst),
            tx_id=str(tx_id),
            amount=float(amt),
            ts=float(ts),
            time=str(t_str),
        )
    return g


def _detect_loops(tx_df: pd.DataFrame, cfg: RuleConfig) -> list[Alert]:
    """Detect time-ordered directed cycles of length 3..5 within bounded window."""
    edge_txs: dict[tuple[str, str], list[tuple[float, float, str]]] = defaultdict(list)
    agg_graph = nx.DiGraph()

    for src, dst, ts, amt, tx_id in zip(
        tx_df["from"], tx_df["to"], tx_df["ts"], tx_df["amount"], tx_df["tx_id"]
    ):
        src_s, dst_s = str(src), str(dst)
        if src_s == dst_s:
            continue
        edge_txs[(src_s, dst_s)].append((float(ts), float(amt), str(tx_id)))
        agg_graph.add_edge(src_s, dst_s)

    for key in edge_txs:
        edge_txs[key].sort(key=lambda x: x[0])

    max_window_sec = cfg.loop_max_window_hours * 3600.0
    alerts: list[Alert] = []
    seen_cycles: set[tuple[str, ...]] = set()
    counter = 0

    for scc in nx.strongly_connected_components(agg_graph):
        if len(scc) < cfg.loop_min_hops:
            continue
        sub = agg_graph.subgraph(scc)
        ordered_nodes = sorted(scc)

        for start in ordered_nodes:
            # Explore chronologically from every start node because a time-ordered cycle
            # only runs forward from its chronological origin, not min(node_id).
            for nxt in sub.successors(start):
                if nxt == start:
                    continue
                for t0, amt0, tx0 in edge_txs[(start, nxt)]:
                    if amt0 <= 0:
                        continue
                    stack = [(nxt, t0, amt0, [start, nxt], [tx0])]
                    expansions = 0
                    while stack and expansions < 4000:
                        expansions += 1
                        cur, last_ts, last_amt, path, txs = stack.pop()
                        hops_so_far = len(path) - 1
                        for cand in sub.successors(cur):
                            if cand == start:
                                next_len = hops_so_far + 1
                                if cfg.loop_min_hops <= next_len <= cfg.loop_max_hops:
                                    for ts_c, amt_c, tx_c in edge_txs[(cur, start)]:
                                        if ts_c <= last_ts or (ts_c - t0) > max_window_sec:
                                            continue
                                        if not (
                                            cfg.loop_min_retention * amt0
                                            <= amt_c
                                            <= cfg.loop_max_growth * amt0
                                        ):
                                            continue
                                        min_idx = path.index(min(path))
                                        sig = tuple(path[min_idx:] + path[:min_idx])
                                        if sig in seen_cycles:
                                            break
                                        seen_cycles.add(sig)
                                        counter += 1
                                        duration_h = (ts_c - t0) / 3600.0
                                        retention = (amt_c / amt0) * 100.0
                                        cycle_str = " -> ".join(path + [start])
                                        alerts.append(
                                            Alert(
                                                alert_id=f"ALT_LOOP_{counter:04d}",
                                                pattern="loop",
                                                severity="high",
                                                primary_account=start,
                                                accounts=list(path),
                                                tx_ids=txs + [tx_c],
                                                total_amount=round(amt0, 2),
                                                reason=(
                                                    f"Time-ordered {next_len}-hop cycle ({cycle_str}) "
                                                    f"started with ${amt0:,.2f} and returned ${amt_c:,.2f} "
                                                    f"({retention:.1f}% retained) in {duration_h:.1f}h."
                                                ),
                                                metadata={
                                                    "hops": next_len,
                                                    "duration_hours": round(duration_h, 2),
                                                    "retention_pct": round(retention, 1),
                                                },
                                            )
                                        )
                                        break
                            elif cand not in path and hops_so_far + 1 < cfg.loop_max_hops:
                                for ts_c, amt_c, tx_c in edge_txs[(cur, cand)]:
                                    if ts_c <= last_ts or (ts_c - t0) > max_window_sec:
                                        continue
                                    if not (
                                        cfg.loop_min_retention * last_amt
                                        <= amt_c
                                        <= cfg.loop_max_growth * last_amt
                                    ):
                                        continue
                                    stack.append(
                                        (cand, ts_c, amt_c, path + [cand], txs + [tx_c])
                                    )
    return alerts


def _detect_fan_in(tx_df: pd.DataFrame, cfg: RuleConfig) -> list[Alert]:
    """Detect rapid fan-in smurfing bursts to a single collector account."""
    incoming: dict[str, list[tuple[float, str, float, str]]] = defaultdict(list)
    for src, dst, ts, amt, tx_id in zip(
        tx_df["from"], tx_df["to"], tx_df["ts"], tx_df["amount"], tx_df["tx_id"]
    ):
        incoming[str(dst)].append((float(ts), str(src), float(amt), str(tx_id)))

    window_sec = cfg.fan_in_window_hours * 3600.0
    alerts: list[Alert] = []
    counter = 0

    for collector, txs in sorted(incoming.items()):
        if len(txs) < cfg.fan_in_min_senders:
            continue
        txs.sort(key=lambda x: x[0])

        best_slice = None
        best_unique = 0
        left = 0
        for right in range(len(txs)):
            while txs[right][0] - txs[left][0] > window_sec:
                left += 1
            window_txs = txs[left : right + 1]
            unique_senders = {t[1] for t in window_txs}
            if len(unique_senders) > best_unique:
                best_unique = len(unique_senders)
                best_slice = window_txs

        if not best_slice or best_unique < cfg.fan_in_min_senders:
            continue

        total_amt = sum(t[2] for t in best_slice)
        mean_amt = total_amt / len(best_slice)
        if mean_amt < cfg.fan_in_min_mean_amount or total_amt < cfg.fan_in_min_total_amount:
            continue

        counter += 1
        span_h = max(0.05, (best_slice[-1][0] - best_slice[0][0]) / 3600.0)
        senders = sorted({t[1] for t in best_slice})
        tx_ids = [t[3] for t in best_slice]
        alerts.append(
            Alert(
                alert_id=f"ALT_FANIN_{counter:04d}",
                pattern="fan_in",
                severity="high",
                primary_account=collector,
                accounts=[collector] + senders,
                tx_ids=tx_ids,
                total_amount=round(total_amt, 2),
                reason=(
                    f"Fan-in structuring burst on {collector}: {len(senders)} distinct senders "
                    f"transferred ${total_amt:,.2f} (avg ${mean_amt:,.2f}) within {span_h:.1f}h."
                ),
                metadata={
                    "unique_senders": len(senders),
                    "mean_amount": round(mean_amt, 2),
                    "span_hours": round(span_h, 2),
                },
            )
        )
    return alerts


def _detect_pass_through(tx_df: pd.DataFrame, cfg: RuleConfig) -> list[Alert]:
    """Detect accounts that rapidly forward incoming funds with minimal retention."""
    in_by_acct: dict[str, list[tuple[float, str, float, str]]] = defaultdict(list)
    out_by_acct: dict[str, list[tuple[float, str, float, str]]] = defaultdict(list)

    for src, dst, ts, amt, tx_id in zip(
        tx_df["from"], tx_df["to"], tx_df["ts"], tx_df["amount"], tx_df["tx_id"]
    ):
        src_s, dst_s = str(src), str(dst)
        ts_f, amt_f, tx_s = float(ts), float(amt), str(tx_id)
        in_by_acct[dst_s].append((ts_f, src_s, amt_f, tx_s))
        out_by_acct[src_s].append((ts_f, dst_s, amt_f, tx_s))

    max_delay_sec = cfg.pass_through_max_delay_minutes * 60.0
    alerts: list[Alert] = []
    counter = 0

    for mule in sorted(set(in_by_acct) & set(out_by_acct)):
        ins = sorted(in_by_acct[mule], key=lambda x: x[0])
        outs = sorted(out_by_acct[mule], key=lambda x: x[0])
        matched_events = []
        used_out_indices: set[int] = set()

        for t_in, src, amt_in, tx_in in ins:
            if amt_in < cfg.pass_through_min_amount:
                continue
            window_outs = []
            sum_out = 0.0
            for j, (t_out, dst, amt_out, tx_out) in enumerate(outs):
                if j in used_out_indices:
                    continue
                if t_out <= t_in:
                    continue
                if t_out - t_in > max_delay_sec:
                    break
                if dst == src:
                    continue
                window_outs.append((j, t_out, dst, amt_out, tx_out))
                sum_out += amt_out
                ratio = sum_out / amt_in
                if cfg.pass_through_min_ratio <= ratio <= cfg.pass_through_max_ratio:
                    for idx_o, *_ in window_outs:
                        used_out_indices.add(idx_o)
                    delay_min = (t_out - t_in) / 60.0
                    matched_events.append(
                        (src, [w[2] for w in window_outs], amt_in, sum_out, delay_min, [tx_in] + [w[4] for w in window_outs])
                    )
                    break

        if not matched_events:
            continue

        counter += 1
        involved = [mule]
        tx_ids = []
        total_in = 0.0
        for src, dsts, amt_in, sum_out, _delay, ev_txs in matched_events:
            if src not in involved:
                involved.append(src)
            for d in dsts:
                if d not in involved:
                    involved.append(d)
            tx_ids.extend(ev_txs)
            total_in += amt_in

        first_src, first_dsts, f_in, f_out, f_delay, _ = matched_events[0]
        pct = (f_out / f_in) * 100.0
        alerts.append(
            Alert(
                alert_id=f"ALT_PASS_{counter:04d}",
                pattern="pass_through",
                severity="high" if len(matched_events) >= 2 else "medium",
                primary_account=mule,
                accounts=involved,
                tx_ids=tx_ids,
                total_amount=round(total_in, 2),
                reason=(
                    f"Fast pass-through on {mule}: received ${f_in:,.2f} from {first_src} "
                    f"and forwarded ${f_out:,.2f} ({pct:.1f}%) to {', '.join(first_dsts)} "
                    f"within {f_delay:.0f} min ({len(matched_events)} event(s))."
                ),
                metadata={
                    "event_count": len(matched_events),
                    "first_delay_minutes": round(f_delay, 1),
                    "first_forwarded_pct": round(pct, 1),
                },
            )
        )
    return alerts


def run_rule_detection(
    raw_df: pd.DataFrame, cfg: RuleConfig | None = None
) -> dict:
    """Run all three graph+rule detectors and return structured alerts & account flags."""
    cfg = cfg or RuleConfig()
    tx_df = normalize_transactions(raw_df)

    loop_alerts = _detect_loops(tx_df, cfg)
    fan_in_alerts = _detect_fan_in(tx_df, cfg)
    pass_alerts = _detect_pass_through(tx_df, cfg)
    all_alerts = loop_alerts + fan_in_alerts + pass_alerts

    account_flags: dict[str, dict] = {}
    for alert in all_alerts:
        for acct in alert.accounts:
            role = "primary" if acct == alert.primary_account else "participant"
            entry = account_flags.setdefault(
                acct,
                {
                    "account": acct,
                    "is_flagged": True,
                    "patterns": [],
                    "alert_ids": [],
                    "reasons": [],
                    "roles": [],
                },
            )
            if alert.pattern not in entry["patterns"]:
                entry["patterns"].append(alert.pattern)
            entry["alert_ids"].append(alert.alert_id)
            entry["roles"].append(role)
            if role == "primary":
                entry["reasons"].append(alert.reason)
            else:
                entry["reasons"].append(
                    f"Linked {alert.pattern.replace('_', ' ')} participant in {alert.alert_id}: {alert.reason}"
                )

    return {
        "n_transactions": int(len(tx_df)),
        "alerts": [
            {
                "alert_id": a.alert_id,
                "pattern": a.pattern,
                "severity": a.severity,
                "primary_account": a.primary_account,
                "accounts": a.accounts,
                "tx_ids": a.tx_ids,
                "total_amount": a.total_amount,
                "reason": a.reason,
                "metadata": a.metadata,
            }
            for a in all_alerts
        ],
        "counts_by_pattern": {
            "loop": len(loop_alerts),
            "fan_in": len(fan_in_alerts),
            "pass_through": len(pass_alerts),
        },
        "flagged_accounts": account_flags,
    }


if __name__ == "__main__":
    from pathlib import Path

    base = Path(__file__).resolve().parent.parent / "data"
    tx = pd.read_csv(base / "transactions.csv")
    labels = pd.read_csv(base / "labels_accounts.csv")
    res = run_rule_detection(tx)

    flagged = set(res["flagged_accounts"].keys())
    y_true = labels["is_illicit"].to_numpy()
    y_pred = labels["account"].isin(flagged).astype(int).to_numpy()
    tp = int(((y_true == 1) & (y_pred == 1)).sum())
    fp = int(((y_true == 0) & (y_pred == 1)).sum())
    fn = int(((y_true == 1) & (y_pred == 0)).sum())
    prec = tp / max(1, tp + fp)
    rec = tp / max(1, tp + fn)
    print("Alert counts:", res["counts_by_pattern"])
    print(f"Account rule metrics -> TP={tp}, FP={fp}, FN={fn}, Precision={prec:.3f}, Recall={rec:.3f}")
