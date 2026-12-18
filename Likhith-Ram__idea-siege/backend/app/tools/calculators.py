from __future__ import annotations

from typing import Any

from backend.app.tools import ToolSpec


def capacity_estimate(
    peak_rps: float,
    payload_kb: float = 4.0,
    daily_active_users: int = 10_000,
    retention_days: int = 90,
) -> dict[str, Any]:
    """Deterministic throughput, bandwidth, and storage calculator."""
    if peak_rps <= 0:
        raise ValueError("peak_rps must be > 0.")
    if payload_kb <= 0:
        raise ValueError("payload_kb must be > 0.")
    if daily_active_users < 1:
        raise ValueError("daily_active_users must be >= 1.")
    if retention_days < 1:
        raise ValueError("retention_days must be >= 1.")

    avg_rps = peak_rps * 0.25
    peak_bandwidth_mbps = (peak_rps * payload_kb * 8.0) / 1024.0
    daily_requests = int(avg_rps * 86_400)
    daily_ingest_gb = (daily_requests * payload_kb) / (1024.0 * 1024.0)
    monthly_ingest_tb = (daily_ingest_gb * 30.0) / 1024.0
    retained_storage_gb = daily_ingest_gb * retention_days
    requests_per_dau = daily_requests / daily_active_users

    warnings: list[str] = []
    if peak_rps > 2_000:
        warnings.append(
            "peak_rps > 2,000 exceeds typical single-node synchronous relational write capacity."
        )
    if retained_storage_gb > 1_000:
        warnings.append(
            "retained_storage_gb > 1 TB requires partitioning, tiering, or TTL compaction."
        )

    return {
        "inputs": {
            "peak_rps": peak_rps,
            "payload_kb": payload_kb,
            "daily_active_users": daily_active_users,
            "retention_days": retention_days,
        },
        "assumptions": {"avg_to_peak_ratio": 0.25},
        "avg_rps": round(avg_rps, 2),
        "daily_requests": daily_requests,
        "monthly_requests": daily_requests * 30,
        "requests_per_dau": round(requests_per_dau, 2),
        "peak_bandwidth_mbps": round(peak_bandwidth_mbps, 3),
        "daily_ingest_gb": round(daily_ingest_gb, 3),
        "monthly_ingest_tb": round(monthly_ingest_tb, 4),
        "retained_storage_gb": round(retained_storage_gb, 2),
        "warnings": warnings,
    }


def cost_estimate(
    monthly_requests: int,
    avg_storage_gb: float = 50.0,
    egress_gb: float = 100.0,
    compute_hours: float = 730.0,
) -> dict[str, Any]:
    """Deterministic baseline cloud cost calculator (public on-demand reference rates)."""
    if monthly_requests < 0:
        raise ValueError("monthly_requests must be >= 0.")
    if avg_storage_gb < 0 or egress_gb < 0 or compute_hours < 0:
        raise ValueError("avg_storage_gb, egress_gb, and compute_hours must be >= 0.")

    rate_compute_per_hr = 0.06
    rate_storage_per_gb_month = 0.10
    rate_egress_per_gb = 0.09
    rate_per_million_requests = 0.40

    compute_cost = compute_hours * rate_compute_per_hr
    storage_cost = avg_storage_gb * rate_storage_per_gb_month
    billable_egress_gb = max(0.0, egress_gb - 100.0)
    egress_cost = billable_egress_gb * rate_egress_per_gb
    request_cost = (monthly_requests / 1_000_000.0) * rate_per_million_requests
    total_monthly = compute_cost + storage_cost + egress_cost + request_cost

    return {
        "inputs": {
            "monthly_requests": monthly_requests,
            "avg_storage_gb": avg_storage_gb,
            "egress_gb": egress_gb,
            "compute_hours": compute_hours,
        },
        "rates_used_usd": {
            "compute_per_hr": rate_compute_per_hr,
            "storage_per_gb_month": rate_storage_per_gb_month,
            "egress_per_gb_over_100gb": rate_egress_per_gb,
            "per_million_requests": rate_per_million_requests,
        },
        "compute_cost_usd": round(compute_cost, 2),
        "storage_cost_usd": round(storage_cost, 2),
        "egress_cost_usd": round(egress_cost, 2),
        "request_cost_usd": round(request_cost, 2),
        "total_monthly_cost_usd": round(total_monthly, 2),
        "annual_cost_usd": round(total_monthly * 12.0, 2),
    }


def unit_economics(
    price_usd: float,
    cac_usd: float,
    gross_margin: float = 0.80,
    monthly_churn_rate: float = 0.05,
) -> dict[str, Any]:
    """Deterministic unit economics calculator (LTV, CAC payback, LTV:CAC)."""
    if price_usd < 0:
        raise ValueError("price_usd must be >= 0.")
    if cac_usd < 0:
        raise ValueError("cac_usd must be >= 0.")
    if not (0.0 < gross_margin <= 1.0):
        raise ValueError("gross_margin must be in (0.0, 1.0].")
    if not (0.0 < monthly_churn_rate <= 1.0):
        raise ValueError("monthly_churn_rate must be in (0.0, 1.0].")

    monthly_gross_profit = price_usd * gross_margin
    implied_lifetime_months = 1.0 / monthly_churn_rate
    ltv_usd = monthly_gross_profit * implied_lifetime_months
    ltv_to_cac_ratio = (ltv_usd / cac_usd) if cac_usd > 0 else None
    cac_payback_months = (
        (cac_usd / monthly_gross_profit) if monthly_gross_profit > 0 else None
    )
    annual_contribution = (monthly_gross_profit * 12.0) - cac_usd

    warnings: list[str] = []
    if ltv_to_cac_ratio is not None and ltv_to_cac_ratio < 3.0:
        warnings.append("LTV:CAC ratio is below the 3.0x SaaS viability benchmark.")
    if cac_payback_months is not None and cac_payback_months > 12.0:
        warnings.append("CAC payback exceeds 12 months, straining bootstrap runway.")
    if monthly_gross_profit <= 0:
        warnings.append("Zero gross profit per user; CAC cannot be recovered.")

    return {
        "inputs": {
            "price_usd": price_usd,
            "cac_usd": cac_usd,
            "gross_margin": gross_margin,
            "monthly_churn_rate": monthly_churn_rate,
        },
        "monthly_gross_profit_usd": round(monthly_gross_profit, 2),
        "implied_lifetime_months": round(implied_lifetime_months, 2),
        "ltv_usd": round(ltv_usd, 2),
        "ltv_to_cac_ratio": round(ltv_to_cac_ratio, 2) if ltv_to_cac_ratio is not None else None,
        "cac_payback_months": (
            round(cac_payback_months, 2) if cac_payback_months is not None else None
        ),
        "annual_contribution_per_customer_usd": round(annual_contribution, 2),
        "healthy_ltv_cac_ge_3": bool(ltv_to_cac_ratio is None or ltv_to_cac_ratio >= 3.0),
        "payback_under_12_months": bool(
            cac_payback_months is not None and cac_payback_months <= 12.0
        ),
        "warnings": warnings,
    }


CAPACITY_ESTIMATE_TOOL = ToolSpec(
    name="capacity_estimate",
    description=(
        "Compute deterministic throughput, daily/monthly ingest, bandwidth, and retained storage "
        "from peak_rps, payload_kb, daily_active_users, and retention_days."
    ),
    parameters={
        "type": "object",
        "properties": {
            "peak_rps": {"type": "number", "description": "Peak requests or events per second (>0)."},
            "payload_kb": {"type": "number", "description": "Average payload size in KB (default 4.0)."},
            "daily_active_users": {"type": "integer", "description": "Daily active users (default 10000)."},
            "retention_days": {"type": "integer", "description": "Data retention window in days (default 90)."},
        },
        "required": ["peak_rps"],
    },
    fn=capacity_estimate,
    is_calculator=True,
)

COST_ESTIMATE_TOOL = ToolSpec(
    name="cost_estimate",
    description=(
        "Compute deterministic monthly and annual cloud infrastructure costs from monthly_requests, "
        "avg_storage_gb, egress_gb, and compute_hours."
    ),
    parameters={
        "type": "object",
        "properties": {
            "monthly_requests": {"type": "integer", "description": "Total monthly requests (>=0)."},
            "avg_storage_gb": {"type": "number", "description": "Average stored GB (default 50.0)."},
            "egress_gb": {"type": "number", "description": "Monthly egress GB (default 100.0)."},
            "compute_hours": {"type": "number", "description": "Monthly compute instance hours (default 730.0)."},
        },
        "required": ["monthly_requests"],
    },
    fn=cost_estimate,
    is_calculator=True,
)

UNIT_ECONOMICS_TOOL = ToolSpec(
    name="unit_economics",
    description=(
        "Compute deterministic SaaS/product LTV, CAC payback months, LTV:CAC ratio, and annual "
        "contribution from price_usd, cac_usd, gross_margin, and monthly_churn_rate."
    ),
    parameters={
        "type": "object",
        "properties": {
            "price_usd": {"type": "number", "description": "Monthly price per customer in USD."},
            "cac_usd": {"type": "number", "description": "Customer acquisition cost in USD."},
            "gross_margin": {"type": "number", "description": "Gross margin ratio in (0, 1], default 0.80."},
            "monthly_churn_rate": {"type": "number", "description": "Monthly churn ratio in (0, 1], default 0.05."},
        },
        "required": ["price_usd", "cac_usd"],
    },
    fn=unit_economics,
    is_calculator=True,
)
