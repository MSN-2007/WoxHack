from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pytest

from backend.app.config import ModelSpec
from backend.app.db import LedgerDB
from backend.app.llm.router import LLMRouter
from backend.app.tools.search import MultiSearchClient


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--run-live",
        action="store_true",
        default=False,
        help="Run @pytest.mark.live tests against real free-tier LLM providers.",
    )


def pytest_collection_modifyitems(
    config: pytest.Config, items: list[pytest.Item]
) -> None:
    run_live = config.getoption("--run-live") or os.getenv("IDEASIEGE_RUN_LIVE") == "1"
    if run_live:
        return
    skip_live = pytest.mark.skip(reason="Pass --run-live (or set IDEASIEGE_RUN_LIVE=1) to run live API smoke tests.")
    for item in items:
        if "live" in item.keywords:
            item.add_marker(skip_live)


@dataclass
class FakeToolFunction:
    name: str
    arguments: str


@dataclass
class FakeToolCall:
    id: str
    function: FakeToolFunction
    type: str = "function"


@dataclass
class FakeMessage:
    content: str | None = ""
    tool_calls: list[FakeToolCall] = field(default_factory=list)


@dataclass
class FakeChoice:
    message: FakeMessage


@dataclass
class FakeResponse:
    choices: list[FakeChoice]


def make_text_response(payload: dict[str, Any] | str) -> FakeResponse:
    content = payload if isinstance(payload, str) else json.dumps(payload)
    return FakeResponse(choices=[FakeChoice(message=FakeMessage(content=content))])


def make_tool_call_response(
    tool_name: str, arguments: dict[str, Any], *, call_id: str = "call_1"
) -> FakeResponse:
    return FakeResponse(
        choices=[
            FakeChoice(
                message=FakeMessage(
                    content=None,
                    tool_calls=[
                        FakeToolCall(
                            id=call_id,
                            function=FakeToolFunction(
                                name=tool_name,
                                arguments=json.dumps(arguments),
                            ),
                        )
                    ],
                )
            )
        ]
    )


class FakeSearchProvider:
    name = "fake_search"

    def __init__(self, canned: list[dict[str, str]] | None = None) -> None:
        self.queries: list[str] = []
        self.canned = canned or [
            {
                "title": "Fintech Compliance Postmortem",
                "url": "https://example.com/compliance-failures",
                "snippet": "65% of bootstrap compliance startups fail due to slow enterprise security reviews and high CAC.",
            }
        ]

    def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
        self.queries.append(query)
        return self.canned[:max_results]


@pytest.fixture
def temp_db(tmp_path: Path) -> LedgerDB:
    return LedgerDB(tmp_path / "test_ideasiege.db")


@pytest.fixture
def fake_search_client(temp_db: LedgerDB) -> MultiSearchClient:
    return MultiSearchClient([FakeSearchProvider()], db=temp_db, use_cache=True)


@pytest.fixture
def test_attacker_specs() -> list[ModelSpec]:
    return [
        ModelSpec(
            model="groq/llama-3.3-70b-versatile",
            provider="groq",
            family="llama",
            api_key_env="GROQ_API_KEY",
        ),
        ModelSpec(
            model="nvidia_nim/qwen/qwen4-35b-a3b",
            provider="nvidia_nim",
            family="qwen",
            api_key_env="NVIDIA_NIM_API_KEY",
        ),
    ]


@pytest.fixture
def test_judge_specs() -> list[ModelSpec]:
    return [
        ModelSpec(
            model="gemini/gemini-2.5-flash",
            provider="gemini",
            family="gemini",
            api_key_env="GEMINI_API_KEY",
        ),
        ModelSpec(
            model="openrouter/deepseek/deepseek-r1-0528:free",
            provider="openrouter",
            family="deepseek",
            api_key_env="OPENROUTER_API_KEY",
            supports_tools=False,
        ),
    ]


def build_mock_router(
    completion_fn: Any,
    *,
    attacker_specs: list[ModelSpec],
    judge_specs: list[ModelSpec],
    budget: int = 90,
    time_fn: Any = None,
    on_budget_warning: Any = None,
) -> LLMRouter:
    return LLMRouter(
        attacker_chain=attacker_specs,
        judge_chain=judge_specs,
        default_budget=budget,
        completion_fn=completion_fn,
        require_configured_keys=False,
        time_fn=time_fn,
        on_budget_warning=on_budget_warning,
    )
