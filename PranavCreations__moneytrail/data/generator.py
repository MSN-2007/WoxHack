"""Seeded synthetic financial transaction generator for MoneyTrail.

Generates ~5,000 transactions with planted AML patterns (time-ordered loops,
fan-in smurfing, fast pass-through mules) and innocent look-alikes (payroll,
merchants, family/slow transfers). Ground-truth labels are stored separately.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np
import pandas as pd


@dataclass
class GeneratorConfig:
    seed: int = 42
    total_txs: int = 5000
    n_accounts: int = 720
    n_loops: int = 20
    loop_min_len: int = 3
    loop_max_len: int = 5
    loop_step_minutes_max: int = 180
    n_fan_in: int = 15
    fan_in_min_senders: int = 6
    fan_in_max_senders: int = 10
    fan_in_window_hours: int = 8
    n_pass_through: int = 18
    pass_through_delay_minutes_max: int = 90
    n_employers: int = 6
    n_merchants: int = 18
    n_family_groups: int = 18
    days_span: int = 30


def _fmt_time(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def generate_dataset(
    cfg: GeneratorConfig | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Return (transactions_df, account_labels_df, tx_labels_df)."""
    cfg = cfg or GeneratorConfig()
    rng = np.random.default_rng(cfg.seed)
    start_dt = datetime(2026, 1, 1, 0, 0, 0, tzinfo=timezone.utc)

    accounts = [f"ACC_{i:04d}" for i in range(1, cfg.n_accounts + 1)]
    rng.shuffle(accounts)

    acct_meta: dict[str, tuple[int, str, str]] = {}
    idx = 0

    def take_accounts(k: int, is_illicit: int, pattern: str, group_id: str) -> list[str]:
        nonlocal idx
        chosen = accounts[idx : idx + k]
        idx += k
        for a in chosen:
            acct_meta[a] = (is_illicit, pattern, group_id)
        return chosen

    tx_rows: list[dict] = []
    tx_label_rows: list[dict] = []
    tx_counter = 0

    def add_tx(
        src: str,
        dst: str,
        amount: float,
        dt: datetime,
        is_illicit: int,
        pattern: str,
        group_id: str,
    ) -> None:
        nonlocal tx_counter
        tx_counter += 1
        tx_id = f"TX_{tx_counter:06d}"
        tx_rows.append(
            {
                "tx_id": tx_id,
                "from": src,
                "to": dst,
                "amount": round(float(amount), 2),
                "time": _fmt_time(dt),
            }
        )
        tx_label_rows.append(
            {
                "tx_id": tx_id,
                "is_illicit": int(is_illicit),
                "pattern": pattern,
                "group_id": group_id,
            }
        )

    # 1) Planted illicit time-ordered loops (A -> B -> C -> ... -> A)
    for g in range(1, cfg.n_loops + 1):
        gid = f"LOOP_{g:02d}"
        k = int(rng.integers(cfg.loop_min_len, cfg.loop_max_len + 1))
        ring = take_accounts(k, 1, "loop", gid)
        rounds = int(rng.integers(1, 3))
        for _r in range(rounds):
            base_dt = start_dt + timedelta(
                minutes=int(rng.integers(60, cfg.days_span * 24 * 60 - 1440))
            )
            amt = float(rng.uniform(4500, 18000))
            cur_dt = base_dt
            for i in range(k):
                src = ring[i]
                dst = ring[(i + 1) % k]
                add_tx(src, dst, amt, cur_dt, 1, "loop", gid)
                amt *= float(rng.uniform(0.95, 0.995))
                cur_dt += timedelta(
                    minutes=int(rng.integers(10, cfg.loop_step_minutes_max + 1))
                )

    # 2) Planted illicit fan-in (smurfing: many senders -> 1 collector in short burst)
    for g in range(1, cfg.n_fan_in + 1):
        gid = f"FANIN_{g:02d}"
        n_senders = int(rng.integers(cfg.fan_in_min_senders, cfg.fan_in_max_senders + 1))
        members = take_accounts(n_senders + 1, 1, "fan_in", gid)
        collector = members[0]
        senders = members[1:]
        burst_start = start_dt + timedelta(
            minutes=int(rng.integers(120, cfg.days_span * 24 * 60 - 1440))
        )
        total_in = 0.0
        for s in senders:
            dt = burst_start + timedelta(
                minutes=int(rng.integers(0, cfg.fan_in_window_hours * 60))
            )
            amt = float(rng.uniform(2100, 4850))
            total_in += amt
            add_tx(s, collector, amt, dt, 1, "fan_in", gid)

    # 3) Planted illicit fast pass-through (inflow -> rapid nearly-full outflow)
    for g in range(1, cfg.n_pass_through + 1):
        gid = f"PASS_{g:02d}"
        # source -> mule -> exit (2-3 hops)
        members = take_accounts(3, 1, "pass_through", gid)
        origin, mule, sink = members
        bursts = int(rng.integers(2, 4))
        for _b in range(bursts):
            t_in = start_dt + timedelta(
                minutes=int(rng.integers(120, cfg.days_span * 24 * 60 - 720))
            )
            amt_in = float(rng.uniform(6000, 22000))
            add_tx(origin, mule, amt_in, t_in, 1, "pass_through", gid)
            t_out = t_in + timedelta(
                minutes=int(rng.integers(3, cfg.pass_through_delay_minutes_max + 1))
            )
            amt_out = amt_in * float(rng.uniform(0.93, 0.99))
            add_tx(mule, sink, amt_out, t_out, 1, "pass_through", gid)

    # 4) Innocent look-alike: Payroll (employer -> 20-30 employees on paydays)
    employers = take_accounts(cfg.n_employers, 0, "payroll", "PAYROLL_EMP")
    employee_pool = take_accounts(150, 0, "normal", "EMPLOYEES")
    emp_splits = np.array_split(employee_pool, cfg.n_employers)
    for e_idx, emp in enumerate(employers):
        gid = f"PAYROLL_{e_idx + 1:02d}"
        staff = list(emp_splits[e_idx])
        salaries = {s: float(rng.uniform(1800, 4600)) for s in staff}
        for pay_day in (1, 15, 29):
            if pay_day >= cfg.days_span:
                continue
            pay_dt = start_dt + timedelta(days=pay_day, hours=9)
            for s in staff:
                jitter = timedelta(minutes=int(rng.integers(0, 45)))
                add_tx(emp, s, salaries[s], pay_dt + jitter, 0, "payroll", gid)

    # 5) Innocent look-alike: Merchants (many retail customers over full month, slow/varied)
    merchants = take_accounts(cfg.n_merchants, 0, "merchant", "MERCHANTS")
    retail_customers = [a for a in accounts[idx:] if a not in acct_meta]
    # Reserve remaining unassigned accounts as normal pool
    for a in accounts[idx:]:
        acct_meta[a] = (0, "normal", "NORMAL")

    normal_accounts = [a for a, (lbl, _, _) in acct_meta.items() if lbl == 0]
    for m_idx, merch in enumerate(merchants):
        gid = f"MERCH_{m_idx + 1:02d}"
        n_cust = int(rng.integers(35, 70))
        custs = rng.choice(normal_accounts, size=min(n_cust, len(normal_accounts)), replace=False)
        for c in custs:
            if c == merch:
                continue
            dt = start_dt + timedelta(
                minutes=int(rng.integers(0, cfg.days_span * 24 * 60))
            )
            amt = float(rng.uniform(14, 340))
            add_tx(str(c), merch, amt, dt, 0, "merchant", gid)

    # 6) Innocent look-alike: Family transfers & slow shared-expense reimbursements
    for f_idx in range(1, cfg.n_family_groups + 1):
        gid = f"FAMILY_{f_idx:02d}"
        fam = list(rng.choice(normal_accounts, size=3, replace=False))
        t0 = start_dt + timedelta(days=int(rng.integers(0, max(1, cfg.days_span - 18))))
        # Slow multi-day back-and-forth with varied amounts (not rapid laundering)
        add_tx(fam[0], fam[1], float(rng.uniform(120, 650)), t0, 0, "family", gid)
        add_tx(
            fam[1],
            fam[2],
            float(rng.uniform(80, 420)),
            t0 + timedelta(days=int(rng.integers(4, 9))),
            0,
            "family",
            gid,
        )
        add_tx(
            fam[2],
            fam[0],
            float(rng.uniform(150, 500)),
            t0 + timedelta(days=int(rng.integers(10, 17))),
            0,
            "family",
            gid,
        )

    # 7) Fill remaining budget up to total_txs with organic P2P activity across all accounts
    remaining = max(0, cfg.total_txs - len(tx_rows))
    if remaining > 0 and len(accounts) >= 2:
        src_choices = rng.choice(accounts, size=remaining, replace=True)
        dst_choices = rng.choice(accounts, size=remaining, replace=True)
        offsets = rng.integers(0, cfg.days_span * 24 * 60, size=remaining)
        amts = np.exp(rng.normal(loc=5.2, scale=0.9, size=remaining))  # ~30 to ~1500
        amts = np.clip(amts, 12.0, 4200.0)
        acct_pos = {a: i for i, a in enumerate(accounts)}
        for s, d, off, amt in zip(src_choices, dst_choices, offsets, amts):
            s_str, d_str = str(s), str(d)
            if s_str == d_str:
                # pick next account cyclically to avoid self-transfer
                d_str = accounts[(acct_pos[s_str] + 1) % len(accounts)]
            dt = start_dt + timedelta(minutes=int(off))
            add_tx(s_str, d_str, float(amt), dt, 0, "normal", "ORGANIC")

    tx_df = pd.DataFrame(tx_rows)
    tx_lbl_df = pd.DataFrame(tx_label_rows)

    # Sort chronologically and assign clean sequential tx_id after sort
    order = pd.to_datetime(tx_df["time"]).argsort(kind="mergesort")
    tx_df = tx_df.iloc[order].reset_index(drop=True)
    tx_lbl_df = tx_lbl_df.iloc[order].reset_index(drop=True)
    new_ids = [f"TX_{i:06d}" for i in range(1, len(tx_df) + 1)]
    tx_df["tx_id"] = new_ids
    tx_lbl_df["tx_id"] = new_ids

    acct_rows = [
        {
            "account": acct,
            "is_illicit": meta[0],
            "pattern": meta[1],
            "group_id": meta[2],
        }
        for acct, meta in sorted(acct_meta.items())
    ]
    acct_lbl_df = pd.DataFrame(acct_rows)
    return tx_df, acct_lbl_df, tx_lbl_df


def save_dataset(
    out_dir: Path,
    cfg: GeneratorConfig | None = None,
    prefix: str = "",
) -> dict:
    """Generate and save transactions and separate label files to out_dir."""
    out_dir.mkdir(parents=True, exist_ok=True)
    tx_df, acct_lbl_df, tx_lbl_df = generate_dataset(cfg)
    p = f"{prefix}_" if prefix else ""
    tx_path = out_dir / f"{p}transactions.csv"
    acct_path = out_dir / f"{p}labels_accounts.csv"
    tx_lbl_path = out_dir / f"{p}labels_transactions.csv"

    tx_df.to_csv(tx_path, index=False)
    acct_lbl_df.to_csv(acct_path, index=False)
    tx_lbl_df.to_csv(tx_lbl_path, index=False)

    return {
        "transactions_path": str(tx_path),
        "account_labels_path": str(acct_path),
        "tx_labels_path": str(tx_lbl_path),
        "n_transactions": int(len(tx_df)),
        "n_accounts": int(len(acct_lbl_df)),
        "n_illicit_accounts": int(acct_lbl_df["is_illicit"].sum()),
        "n_illicit_txs": int(tx_lbl_df["is_illicit"].sum()),
        "patterns_tx_counts": tx_lbl_df["pattern"].value_counts().to_dict(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate MoneyTrail synthetic dataset.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--total-txs", type=int, default=5000)
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--prefix", type=str, default="")
    args = parser.parse_args()

    cfg = GeneratorConfig(seed=args.seed, total_txs=args.total_txs)
    summary = save_dataset(args.out_dir, cfg=cfg, prefix=args.prefix)
    print(summary)


if __name__ == "__main__":
    main()
