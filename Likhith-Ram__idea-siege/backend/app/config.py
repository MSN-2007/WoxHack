from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field

PROJECT_ROOT = Path(__file__).resolve().parents[2]
PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"

load_dotenv(PROJECT_ROOT / ".env", override=False)

DEFAULT_LLM_CALL_BUDGET = int(os.getenv("IDEASIEGE_LLM_BUDGET", "90"))
DEFAULT_MAX_ROUNDS = int(os.getenv("IDEASIEGE_MAX_ROUNDS", "5"))
DEFAULT_DB_PATH = os.getenv("IDEASIEGE_DB_PATH", str(PROJECT_ROOT / "ideasiege.db"))
DEFAULT_DEDUPE_BACKEND = os.getenv("IDEASIEGE_DEDUPE_BACKEND", "rapidfuzz")
BUDGET_WARNING_THRESHOLD = 0.8
EVIDENCE_MATCH_THRESHOLD = 90.0
DEDUPE_SIMILARITY_THRESHOLD = 0.72
SEARCH_CACHE_TTL_SECONDS = 86400


class BreakScoreWeights(BaseModel):
    """Weights and status multipliers for deterministic break_score calculation."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    fatal_weight: float = Field(default=40.0, gt=0.0)
    major_weight: float = Field(default=15.0, gt=0.0)
    minor_weight: float = Field(default=5.0, gt=0.0)

    open_multiplier: float = Field(default=1.0, ge=0.0)
    patched_multiplier: float = Field(default=0.5, ge=0.0)
    reopened_multiplier: float = Field(default=1.2, ge=0.0)
    verified_multiplier: float = Field(default=0.0, ge=0.0)
    weakly_verified_multiplier: float = Field(default=0.25, ge=0.0)


DEFAULT_BREAK_SCORE_WEIGHTS = BreakScoreWeights()


@dataclass(frozen=True)
class ModelSpec:
    model: str
    provider: str
    family: str
    api_key_env: str
    api_base: str | None = None
    cooldown_seconds: float = 60.0
    supports_tools: bool = True
    supports_json_mode: bool = True


# Free-tier fallback chains ordered by speed, reliability, and strict model-family separation.
# Verified against live OpenRouter / NVIDIA NIM / Groq / Gemini catalogs (no credit-card tiers).
DEFAULT_ATTACKER_CHAIN: tuple[ModelSpec, ...] = (
    ModelSpec(
        model="groq/qwen/qwen3.8-27b",
        provider="groq",
        family="qwen",
        api_key_env="GROQ_API_KEY",
    ),
    ModelSpec(
        model="groq/openai/gpt-oss-120b",
        provider="groq",
        family="gpt_oss",
        api_key_env="GROQ_API_KEY",
    ),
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
    ModelSpec(
        model="nvidia_nim/z-ai/glm-5.3-flash",
        provider="nvidia_nim",
        family="glm",
        api_key_env="NVIDIA_NIM_API_KEY",
    ),
    ModelSpec(
        model="nvidia_nim/nvidia/nemotron-3.5-super-vl-120b-a12b",
        provider="nvidia_nim",
        family="nemotron",
        api_key_env="NVIDIA_NIM_API_KEY",
    ),
    ModelSpec(
        model="openrouter/nvidia/nemotron-3.5-super-vl:free",
        provider="openrouter",
        family="nemotron",
        api_key_env="OPENROUTER_API_KEY",
    ),
    ModelSpec(
        model="openrouter/z-ai/glm-5.3:free",
        provider="openrouter",
        family="glm",
        api_key_env="OPENROUTER_API_KEY",
    ),
    ModelSpec(
        model="openrouter/nvidia/nemotron-3.5-lightning:free",
        provider="openrouter",
        family="nemotron",
        api_key_env="OPENROUTER_API_KEY",
        supports_json_mode=False,
    ),
    ModelSpec(
        model="openrouter/openrouter/free",
        provider="openrouter",
        family="openrouter_auto",
        api_key_env="OPENROUTER_API_KEY",
    ),
)

DEFAULT_JUDGE_CHAIN: tuple[ModelSpec, ...] = (
    ModelSpec(
        model="gemini/gemini-3.5-flash-lite",
        provider="gemini",
        family="gemini",
        api_key_env="GEMINI_API_KEY",
    ),
    ModelSpec(
        model="gemini/gemini-3.5-flash",
        provider="gemini",
        family="gemini",
        api_key_env="GEMINI_API_KEY",
    ),
    ModelSpec(
        model="gemini/gemini-3.6-flash",
        provider="gemini",
        family="gemini",
        api_key_env="GEMINI_API_KEY",
    ),
    ModelSpec(
        model="gemini/gemini-3.8-flash",
        provider="gemini",
        family="gemini",
        api_key_env="GEMINI_API_KEY",
    ),
    ModelSpec(
        model="nvidia_nim/z-ai/glm-5.3-flash",
        provider="nvidia_nim",
        family="glm",
        api_key_env="NVIDIA_NIM_API_KEY",
    ),
    ModelSpec(
        model="nvidia_nim/nvidia/nemotron-3.5-lightning-30b-a3b",
        provider="nvidia_nim",
        family="nemotron",
        api_key_env="NVIDIA_NIM_API_KEY",
    ),
    ModelSpec(
        model="nvidia_nim/nvidia/nemotron-3.5-super-vl-120b-a12b",
        provider="nvidia_nim",
        family="nemotron",
        api_key_env="NVIDIA_NIM_API_KEY",
    ),
    ModelSpec(
        model="openrouter/google/gemma-4-31b-it:free",
        provider="openrouter",
        family="gemma",
        api_key_env="OPENROUTER_API_KEY",
    ),
    ModelSpec(
        model="openrouter/z-ai/glm-5.3:free",
        provider="openrouter",
        family="glm",
        api_key_env="OPENROUTER_API_KEY",
    ),
    ModelSpec(
        model="openrouter/nvidia/nemotron-3.5-super-vl:free",
        provider="openrouter",
        family="nemotron",
        api_key_env="OPENROUTER_API_KEY",
    ),
    ModelSpec(
        model="openrouter/recursive/flint-v1.1:free",
        provider="openrouter",
        family="flint",
        api_key_env="OPENROUTER_API_KEY",
    ),
)
