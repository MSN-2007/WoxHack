"""Per-account behavioral and graph feature extraction for AML classification.

All features are computed strictly from raw transactions (from, to, amount, time)
without touching ground-truth labels.
"""

from __future__ import annotations

from collections import defaultdict
import networkx as nx
import numpy as np
import pandas as pd

from ml.graph_rules import normalize_transactions

FEATURE_COLUMNS = [
    "in_tx_count",
    "out_tx_count",
    "unique_in_peers",
    "unique_out_peers",
    "mean_in_amount",
    "mean_out_amount",
    "in_out_balance_ratio",
    "max_in_burst_12h",
    "burst_concentration",
    "rapid_pass_ratio",
    "inv_min_delay_hours",
    "in_scc_size",
    "max_peer_in_burst_12h",
    "max_peer_rapid_pass",
]

# Compact 4-feature projection for Phase 5 Quantum Kernel & fair classical comparison
QUANTUM_FEATURE_COLUMNS = [
    "in_out_balance_ratio",
    "max_in_burst_12h",
    "rapid_pass_ratio",
    "max_peer_in_burst_12h",
]


def extract_account_features(raw_df: pd.DataFrame) -> pd.DataFrame:
    """Compute per-account feature DataFrame indexed by account ID."""
    tx_df = normalize_transactions(raw_df)

    accounts = sorted(set(tx_df["from"].astype(str)) | set(tx_df["to"].astype(str)))
    in_txs: dict[str, list[tuple[float, str, float]]] = defaultdict(list)
    out_txs: dict[str, list[tuple[float, str, float]]] = defaultdict(list)
    neighbors: dict[str, set[str]] = defaultdict(set)
    agg_graph = nx.DiGraph()
    agg_graph.add_nodes_from(accounts)

    for src, dst, ts, amt in zip(
        tx_df["from"], tx_df["to"], tx_df["ts"], tx_df["amount"]
    ):
        s, d = str(src), str(dst)
        ts_f, amt_f = float(ts), float(amt)
        in_txs[d].append((ts_f, s, amt_f))
        out_txs[s].append((ts_f, d, amt_f))
        neighbors[s].add(d)
        neighbors[d].add(s)
        if s != d:
            agg_graph.add_edge(s, d)

    scc_size_map: dict[str, int] = {}
    for scc in nx.strongly_connected_components(agg_graph):
        sz = len(scc)
        for node in scc:
            scc_size_map[node] = sz if sz >= 3 else 0

    window_12h = 12.0 * 3600.0
    rapid_window = 3.0 * 3600.0

    base_rows: dict[str, dict[str, float]] = {}
    for acct in accounts:
        ins = sorted(in_txs.get(acct, []), key=lambda x: x[0])
        outs = sorted(out_txs.get(acct, []), key=lambda x: x[0])

        in_cnt = len(ins)
        out_cnt = len(outs)
        u_in = len({t[1] for t in ins})
        u_out = len({t[1] for t in outs})
        tot_in = sum(t[2] for t in ins)
        tot_out = sum(t[2] for t in outs)
        mean_in = tot_in / in_cnt if in_cnt else 0.0
        mean_out = tot_out / out_cnt if out_cnt else 0.0
        bal_ratio = (
            min(tot_in, tot_out) / max(tot_in, tot_out)
            if max(tot_in, tot_out) > 0
            else 0.0
        )

        # Max distinct senders in any 12h window
        max_burst = 0
        left = 0
        for right in range(in_cnt):
            while ins[right][0] - ins[left][0] > window_12h:
                left += 1
            uniq = len({t[1] for t in ins[left : right + 1]})
            if uniq > max_burst:
                max_burst = uniq
        burst_conc = max_burst / u_in if u_in > 0 else 0.0

        # Rapid pass-through ratio & minimum positive in->out delay
        rapid_matched_vol = 0.0
        min_delay_h = 720.0
        out_idx = 0
        for t_in, src_p, amt_in in ins:
            while out_idx < out_cnt and outs[out_idx][0] <= t_in:
                out_idx += 1
            j = out_idx
            sum_out = 0.0
            while j < out_cnt and (outs[j][0] - t_in) <= rapid_window:
                t_out, dst_p, amt_out = outs[j]
                if dst_p != src_p:
                    delay_h = (t_out - t_in) / 3600.0
                    if delay_h < min_delay_h:
                        min_delay_h = delay_h
                    sum_out += amt_out
                j += 1
            if amt_in >= 1000.0 and 0.70 * amt_in <= sum_out <= 1.05 * amt_in:
                rapid_matched_vol += amt_in

        rapid_ratio = rapid_matched_vol / tot_in if tot_in > 0 else 0.0
        inv_delay = 1.0 / (1.0 + min_delay_h) if (in_cnt > 0 and out_cnt > 0) else 0.0

        base_rows[acct] = {
            "in_tx_count": float(np.log1p(in_cnt)),
            "out_tx_count": float(np.log1p(out_cnt)),
            "unique_in_peers": float(np.log1p(u_in)),
            "unique_out_peers": float(np.log1p(u_out)),
            "mean_in_amount": float(np.log1p(mean_in)),
            "mean_out_amount": float(np.log1p(mean_out)),
            "in_out_balance_ratio": float(bal_ratio),
            "max_in_burst_12h": float(max_burst),
            "burst_concentration": float(burst_conc),
            "rapid_pass_ratio": float(rapid_ratio),
            "inv_min_delay_hours": float(inv_delay),
            "in_scc_size": float(np.log1p(scc_size_map.get(acct, 0))),
        }

    # 1-hop neighborhood context (helps detect smurfing senders & mule origins/sinks)
    for acct in accounts:
        peers = neighbors.get(acct, set())
        if peers:
            max_p_burst = max(base_rows[p]["max_in_burst_12h"] for p in peers)
            max_p_rapid = max(base_rows[p]["rapid_pass_ratio"] for p in peers)
        else:
            max_p_burst = 0.0
            max_p_rapid = 0.0
        base_rows[acct]["max_peer_in_burst_12h"] = float(max_p_burst)
        base_rows[acct]["max_peer_rapid_pass"] = float(max_p_rapid)

    df = pd.DataFrame.from_dict(base_rows, orient="index")
    df.index.name = "account"
    return df[FEATURE_COLUMNS].reset_index()
