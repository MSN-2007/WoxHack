"""Phase 7 Standout Features:
a) Launderer mode: split amounts, add hops, add delays; re-run detectors & SVMs
   to measure honestly what is caught and what is missed.
b) Minimum-harm freeze: exact minimum hitting set of accounts that breaks
   all detected laundering loops while minimizing collateral benign disruption.
"""

from __future__ import annotations

from collections import defaultdict
from itertools import combinations
import numpy as np
import pandas as pd

from ml.features import FEATURE_COLUMNS, QUANTUM_FEATURE_COLUMNS, extract_account_features
from ml.graph_rules import normalize_transactions, run_rule_detection


def simulate_launderer_evasion(
    raw_df: pd.DataFrame,
    model_bundle,
    split_parts: int = 2,
    extra_hops: int = 1,
    delay_hours: float = 4.0,
    seed: int = 42,
    run_quantum: bool = True,
) -> dict:
    """Apply laundering evasion tactics to detected alert transactions and re-run detection."""
    split_parts = max(1, min(int(split_parts), 5))
    extra_hops = max(0, min(int(extra_hops), 4))
    delay_hours = max(0.0, min(float(delay_hours), 48.0))

    base_tx = normalize_transactions(raw_df)
    baseline_rules = run_rule_detection(base_tx)
    baseline_alerts = baseline_rules["alerts"]
    baseline_flagged = set(baseline_rules["flagged_accounts"].keys())

    # Map tx_id -> alert pattern(s) from baseline so we only mutate illicit/alert flows
    alert_tx_ids: set[str] = set()
    tx_to_pattern: dict[str, str] = {}
    for a in baseline_alerts:
        for tid in a["tx_ids"]:
            alert_tx_ids.add(tid)
            tx_to_pattern.setdefault(tid, a["pattern"])

    rng = np.random.default_rng(seed)
    mutated_rows: list[dict] = []
    relay_counter = 0
    tx_counter = 0
    delay_sec = delay_hours * 3600.0

    for row in base_tx.to_dict(orient="records"):
        tid = str(row["tx_id"])
        src = str(row["from"])
        dst = str(row["to"])
        amt = float(row["amount"])
        ts = float(row["ts"])

        if tid not in alert_tx_ids:
            tx_counter += 1
            mutated_rows.append(
                {
                    "tx_id": f"TX_EV_{tx_counter:06d}",
                    "from": src,
                    "to": dst,
                    "amount": round(amt, 2),
                    "time": ts,
                }
            )
            continue

        # Shift timestamp by delay_hours (plus small random jitter) to evade tight windows
        shifted_ts = ts + delay_sec * float(rng.uniform(0.75, 1.35))

        # Split amount into split_parts smaller transactions
        if split_parts > 1:
            weights = rng.dirichlet(np.ones(split_parts) * 4.0)
            chunk_amounts = [max(10.0, round(amt * float(w), 2)) for w in weights]
        else:
            chunk_amounts = [round(amt, 2)]

        for c_idx, chunk_amt in enumerate(chunk_amounts):
            cur_src = src
            cur_ts = shifted_ts + c_idx * 900.0
            # Insert extra_hops intermediate shell accounts
            hop_amt = chunk_amt
            for _h in range(extra_hops):
                relay_counter += 1
                relay = f"SHELL_{relay_counter:04d}"
                tx_counter += 1
                mutated_rows.append(
                    {
                        "tx_id": f"TX_EV_{tx_counter:06d}",
                        "from": cur_src,
                        "to": relay,
                        "amount": round(hop_amt, 2),
                        "time": cur_ts,
                    }
                )
                cur_src = relay
                cur_ts += max(600.0, delay_sec * 0.4)
                hop_amt *= 0.985

            tx_counter += 1
            mutated_rows.append(
                {
                    "tx_id": f"TX_EV_{tx_counter:06d}",
                    "from": cur_src,
                    "to": dst,
                    "amount": round(hop_amt, 2),
                    "time": cur_ts,
                }
            )

    evaded_df = pd.DataFrame(mutated_rows)
    evaded_norm = normalize_transactions(evaded_df)
    evaded_rules = run_rule_detection(evaded_norm)
    evaded_flagged = set(evaded_rules["flagged_accounts"].keys())

    # Score original accounts under baseline vs evaded using Classical & Quantum SVMs
    model_bundle.ensure_ready()
    base_feat = extract_account_features(base_tx)
    evad_feat = extract_account_features(evaded_norm)

    base_c14 = set(
        base_feat.loc[
            model_bundle.classical_14f.predict(base_feat[FEATURE_COLUMNS].to_numpy(float)) == 1,
            "account",
        ]
    )
    evad_c14 = set(
        evad_feat.loc[
            model_bundle.classical_14f.predict(evad_feat[FEATURE_COLUMNS].to_numpy(float)) == 1,
            "account",
        ]
    )

    if run_quantum:
        X_base_4 = np.clip(
            model_bundle.scaler_4f.transform(base_feat[QUANTUM_FEATURE_COLUMNS].to_numpy(float)),
            0.0,
            np.pi,
        )
        X_evad_4 = np.clip(
            model_bundle.scaler_4f.transform(evad_feat[QUANTUM_FEATURE_COLUMNS].to_numpy(float)),
            0.0,
            np.pi,
        )
        K_base = model_bundle.quantum_kernel.evaluate(x_vec=X_base_4, y_vec=model_bundle.X_train_4f)
        K_evad = model_bundle.quantum_kernel.evaluate(x_vec=X_evad_4, y_vec=model_bundle.X_train_4f)
        base_q4 = set(base_feat.loc[model_bundle.quantum_4f.predict(K_base) == 1, "account"])
        evad_q4 = set(evad_feat.loc[model_bundle.quantum_4f.predict(K_evad) == 1, "account"])
    else:
        base_q4, evad_q4 = set(), set()

    # Compare original flagged accounts: still caught vs missed after evasion
    still_caught_rules = sorted(baseline_flagged & evaded_flagged)
    missed_rules = sorted(baseline_flagged - evaded_flagged)

    still_caught_c14 = sorted(baseline_flagged & evad_c14)
    missed_c14 = sorted(baseline_flagged - evad_c14)

    still_caught_q4 = sorted(baseline_flagged & evad_q4) if run_quantum else []
    missed_q4 = sorted(baseline_flagged - evad_q4) if run_quantum else []

    # Pattern-level breakdown: how many baseline alerts of each pattern remain caught
    pattern_summary = {}
    for pat in ("loop", "fan_in", "pass_through"):
        pat_alerts = [a for a in baseline_alerts if a["pattern"] == pat]
        b_count = len(pat_alerts)
        e_count = evaded_rules["counts_by_pattern"][pat]
        # Account-level recall on this pattern's original primary accounts
        prim_accts = {a["primary_account"] for a in pat_alerts}
        caught_prim = len(prim_accts & evaded_flagged)
        pattern_summary[pat] = {
            "baseline_alerts": b_count,
            "evaded_alerts": e_count,
            "primary_accounts": len(prim_accts),
            "primary_caught_after_evasion": caught_prim,
            "primary_missed_after_evasion": len(prim_accts) - caught_prim,
        }

    # Combine Rule + Classical SVM caught vs missed
    combined_evaded = evaded_flagged | evad_c14
    combined_caught = sorted(baseline_flagged & combined_evaded)
    combined_missed = sorted(baseline_flagged - combined_evaded)

    return {
        "params": {
            "split_parts": split_parts,
            "extra_hops": extra_hops,
            "delay_hours": delay_hours,
        },
        "transactions_before": int(len(base_tx)),
        "transactions_after": int(len(evaded_norm)),
        "shell_accounts_added": int(relay_counter),
        "baseline_flagged_accounts": len(baseline_flagged),
        "rules": {
            "caught_count": len(still_caught_rules),
            "missed_count": len(missed_rules),
            "catch_rate": round(len(still_caught_rules) / max(1, len(baseline_flagged)), 4),
            "sample_caught": still_caught_rules[:10],
            "sample_missed": missed_rules[:10],
        },
        "classical_14f": {
            "baseline_flagged": len(baseline_flagged & base_c14),
            "caught_count": len(still_caught_c14),
            "missed_count": len(missed_c14),
            "catch_rate": round(len(still_caught_c14) / max(1, len(baseline_flagged)), 4),
            "sample_missed": missed_c14[:10],
        },
        "quantum_4f": {
            "enabled": run_quantum,
            "baseline_flagged": len(baseline_flagged & base_q4) if run_quantum else 0,
            "caught_count": len(still_caught_q4),
            "missed_count": len(missed_q4),
            "catch_rate": round(len(still_caught_q4) / max(1, len(baseline_flagged)), 4)
            if run_quantum
            else 0.0,
        },
        "hybrid_rules_plus_svm": {
            "caught_count": len(combined_caught),
            "missed_count": len(combined_missed),
            "catch_rate": round(len(combined_caught) / max(1, len(baseline_flagged)), 4),
        },
        "by_pattern": pattern_summary,
    }


def _solve_component_hitting_set(
    loops: list[set[str]], account_harm: dict[str, float]
) -> list[str]:
    """Exact minimum hitting set for one connected component of loops, minimizing tie-break harm."""
    if not loops:
        return []

    all_accts = sorted({a for lp in loops for a in lp})

    # Fast exact check by increasing freeze size k=1,2,... up to small sizes,
    # falling back to greedy+prune only if component has >18 loops.
    if len(loops) <= 18 and len(all_accts) <= 45:
        # Sort candidates by (loops_covered desc, harm asc) for fast pruning
        freq = defaultdict(int)
        for lp in loops:
            for a in lp:
                freq[a] += 1
        ordered = sorted(all_accts, key=lambda a: (-freq[a], account_harm.get(a, 0.0), a))

        best_sol: list[str] | None = None
        best_harm = float("inf")

        def backtrack(idx: int, remaining: list[set[str]], chosen: list[str], cur_harm: float, max_k: int) -> None:
            nonlocal best_sol, best_harm
            if not remaining:
                if best_sol is None or len(chosen) < len(best_sol) or (
                    len(chosen) == len(best_sol) and cur_harm < best_harm
                ):
                    best_sol = list(chosen)
                    best_harm = cur_harm
                return
            if len(chosen) >= max_k or idx >= len(ordered):
                return
            # Lower bound: even the best remaining node covers at most max_cov loops
            rem_nodes = ordered[idx:]
            max_cov = max(sum(1 for lp in remaining if a in lp) for a in rem_nodes)
            if max_cov == 0:
                return
            min_needed = (len(remaining) + max_cov - 1) // max_cov
            if len(chosen) + min_needed > max_k:
                return

            cand = ordered[idx]
            next_rem = [lp for lp in remaining if cand not in lp]
            if len(next_rem) < len(remaining):
                backtrack(
                    idx + 1,
                    next_rem,
                    chosen + [cand],
                    cur_harm + account_harm.get(cand, 0.0),
                    max_k,
                )
            backtrack(idx + 1, remaining, chosen, cur_harm, max_k)

        for k in range(1, len(loops) + 1):
            backtrack(0, loops, [], 0.0, k)
            if best_sol is not None:
                return best_sol

    # Greedy fallback for unexpectedly huge components
    remaining = list(loops)
    chosen: list[str] = []
    while remaining:
        counts = defaultdict(int)
        for lp in remaining:
            for a in lp:
                counts[a] += 1
        best_acct = max(
            counts.keys(),
            key=lambda a: (counts[a], -account_harm.get(a, 0.0)),
        )
        chosen.append(best_acct)
        remaining = [lp for lp in remaining if best_acct not in lp]
    return chosen


def compute_minimum_harm_freeze(
    alerts: list[dict],
    tx_df: pd.DataFrame,
    account_scores: dict[str, dict] | None = None,
) -> dict:
    """Find minimum set of accounts to hold that breaks all detected loops."""
    loop_alerts = [a for a in alerts if a["pattern"] == "loop"]
    if not loop_alerts:
        return {
            "total_loops": 0,
            "loops_broken": 0,
            "accounts_to_freeze_count": 0,
            "total_loop_accounts": 0,
            "harm_reduction_pct": 0.0,
            "freeze_accounts": [],
        }

    # Estimate collateral harm per account (total tx participation count; lower = less collateral)
    tx_norm = normalize_transactions(tx_df)
    tx_degree: dict[str, int] = defaultdict(int)
    for src, dst in zip(tx_norm["from"], tx_norm["to"]):
        tx_degree[str(src)] += 1
        tx_degree[str(dst)] += 1

    alert_tx_set = {tid for a in loop_alerts for tid in a["tx_ids"]}
    loop_sets = [set(a["accounts"]) for a in loop_alerts]
    all_loop_accounts = sorted({a for s in loop_sets for a in s})

    account_harm = {}
    for a in all_loop_accounts:
        risk = float((account_scores or {}).get(a, {}).get("risk_score", 0.5))
        # Prefer freezing accounts with high risk and minimal non-loop traffic
        account_harm[a] = float(tx_degree.get(a, 0)) - 2.0 * risk

    # Partition loops into connected components by shared accounts
    acct_to_loops: dict[str, list[int]] = defaultdict(list)
    for idx, s in enumerate(loop_sets):
        for a in s:
            acct_to_loops[a].append(idx)

    visited = set()
    selected_freeze: list[str] = []
    for i in range(len(loop_sets)):
        if i in visited:
            continue
        comp_indices = []
        queue = [i]
        visited.add(i)
        while queue:
            cur = queue.pop()
            comp_indices.append(cur)
            for a in loop_sets[cur]:
                for nb_idx in acct_to_loops[a]:
                    if nb_idx not in visited:
                        visited.add(nb_idx)
                        queue.append(nb_idx)
        comp_loops = [loop_sets[idx] for idx in comp_indices]
        selected_freeze.extend(_solve_component_hitting_set(comp_loops, account_harm))

    freeze_set = set(selected_freeze)
    broken = sum(1 for s in loop_sets if s & freeze_set)

    freeze_details = []
    for acct in sorted(selected_freeze):
        covered = [a["alert_id"] for a in loop_alerts if acct in a["accounts"]]
        risk = float((account_scores or {}).get(acct, {}).get("risk_score", 0.0))
        freeze_details.append(
            {
                "account": acct,
                "loops_broken": covered,
                "loop_count": len(covered),
                "total_tx_count": int(tx_degree.get(acct, 0)),
                "risk_score": round(risk, 4),
                "reason": (
                    f"Freezing {acct} breaks {len(covered)} detected laundering loop(s) "
                    f"({', '.join(covered)}) with {tx_degree.get(acct, 0)} total account txs."
                ),
            }
        )

    freeze_details.sort(key=lambda x: (-x["loop_count"], x["total_tx_count"], x["account"]))
    total_accts = len(all_loop_accounts)
    reduction = (1.0 - len(freeze_details) / max(1, total_accts)) * 100.0

    return {
        "total_loops": len(loop_alerts),
        "loops_broken": broken,
        "accounts_to_freeze_count": len(freeze_details),
        "total_loop_accounts": total_accts,
        "harm_reduction_pct": round(reduction, 1),
        "freeze_accounts": freeze_details,
    }
