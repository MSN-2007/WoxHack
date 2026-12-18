from __future__ import annotations

import argparse
import sys
from pathlib import Path

from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from backend.app.config import DEFAULT_DB_PATH
from backend.app.db import LedgerDB
from backend.app.graph import run_phase1_session
from backend.app.llm.router import LLMRouter, RouterError
from backend.app.models import Session


def render_session_report(session: Session, console: Console) -> None:
    console.print(
        Panel.fit(
            f"[bold cyan]IdeaSiege[/bold cyan] — Session [bold]{session.id}[/bold]\n"
            f"Type: [yellow]{session.idea_type.value}[/yellow] | "
            f"Round: {session.round}/{session.max_rounds} | "
            f"Status: {session.status.value}\n"
            f"Attacker Families: {', '.join(session.attacker_model_families) or 'none'} | "
            f"Judge Family: {session.judge_model_family or 'none'}\n"
            f"LLM Calls: {session.llm_calls_used}/{session.llm_call_budget} | "
            f"Break Score: [bold red]{session.break_score}[/bold red]",
            title="Stress-Test Summary",
        )
    )

    claims_table = Table(title="Extracted Claims", show_lines=True)
    claims_table.add_column("ID", style="bold cyan", width=6)
    claims_table.add_column("Type", width=10)
    claims_table.add_column("Load-Bearing", width=12)
    claims_table.add_column("Source", width=9)
    claims_table.add_column("Claim")
    for claim in session.claims:
        claims_table.add_row(
            claim.id,
            claim.type.value,
            "yes" if claim.load_bearing else "no",
            claim.source.value,
            claim.text,
        )
    console.print(claims_table)

    if session.clarifying_questions:
        q_table = Table(title="Clarifying Questions (Max 5)", show_lines=True)
        q_table.add_column("ID", style="bold", width=6)
        q_table.add_column("Field", width=24)
        q_table.add_column("Question")
        for q in session.clarifying_questions:
            q_table.add_row(q.id, q.maps_to_field, q.text)
        console.print(q_table)

    if session.tool_calls:
        t_table = Table(title="Logged Tool & Calculator Calls", show_lines=True)
        t_table.add_column("Call ID", style="bold", width=12)
        t_table.add_column("Agent", width=18)
        t_table.add_column("Tool", width=18)
        t_table.add_column("Calculator?", width=11)
        t_table.add_column("Arguments")
        for tc in session.tool_calls:
            t_table.add_row(
                tc.call_id,
                tc.agent,
                tc.tool_name,
                "yes" if tc.is_calculator else "no",
                str(tc.arguments),
            )
        console.print(t_table)

    critiques_by_id = {c.id: c for c in session.critiques}
    ledger_table = Table(title="Flaw Ledger", show_lines=True)
    ledger_table.add_column("Flaw", style="bold", width=11)
    ledger_table.add_column("Claim", width=6)
    ledger_table.add_column("Agent", width=17)
    ledger_table.add_column("Label", width=10)
    ledger_table.add_column("Severity", width=9)
    ledger_table.add_column("Risk", width=6)
    ledger_table.add_column("Calc IDs", width=13)
    ledger_table.add_column("Failure Scenario & Suggested Fix")

    for flaw in session.flaws:
        c = critiques_by_id.get(flaw.critique_id)
        scenario = c.failure_scenario if c else ""
        fix = c.suggested_fix if c else ""
        calc_ids = ", ".join(c.calculator_call_ids) if (c and c.calculator_call_ids) else "-"
        evidence_note = (
            f"\n[dim]Evidence: {c.evidence.url} (verified={c.evidence.verified})[/dim]"
            if c and c.evidence
            else ""
        )
        ledger_table.add_row(
            f"{flaw.id}\n({flaw.status.value})",
            flaw.attacked_claim_id or (c.attacked_claim_id if c else "-"),
            c.agent if c else "-",
            c.label.value if c else "-",
            flaw.severity.value,
            f"{flaw.risk_score:.1f}",
            calc_ids,
            f"{scenario}\n[green]Fix:[/green] {fix}{evidence_note}",
        )
    console.print(ledger_table)

    if session.history_summary:
        console.print(Panel(session.history_summary, title="Judge History Summary"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="run.py",
        description="IdeaSiege Phase 1 CLI — run one adversarial stress-test round and print the flaw ledger.",
    )
    parser.add_argument(
        "idea",
        nargs="?",
        help="Idea text to stress-test (or pass --file).",
    )
    parser.add_argument(
        "--file",
        type=Path,
        help="Path to a text file containing the idea description.",
    )
    parser.add_argument(
        "--db",
        default=DEFAULT_DB_PATH,
        help=f"SQLite database path (default: {DEFAULT_DB_PATH}).",
    )
    parser.add_argument(
        "--budget",
        type=int,
        default=None,
        help="Override LLM call budget cap for this session (default: 90).",
    )
    args = parser.parse_args(argv)

    idea_text = args.idea
    if args.file:
        idea_text = args.file.read_text(encoding="utf-8").strip()
    if not idea_text or len(idea_text.strip()) < 5:
        parser.error("Provide an idea string (>= 5 chars) or --file <path>.")

    console = Console()
    db = LedgerDB(args.db)
    router = LLMRouter()

    try:
        session = run_phase1_session(
            idea_text.strip(),
            router=router,
            db=db,
            max_rounds=1,
            llm_call_budget=args.budget,
        )
    except RouterError as exc:
        console.print(f"[bold red]LLM Router Error:[/bold red] {exc}")
        return 1

    render_session_report(session, console)
    return 0


if __name__ == "__main__":
    sys.exit(main())
