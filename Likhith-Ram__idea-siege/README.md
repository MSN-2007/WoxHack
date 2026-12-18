# IdeaSiege — Adversarial Multi-Agent Idea Stress-Tester

- **Team Name:** Warden
- **PS_ID:** 1.5

> *"Tell me which assumption will kill my idea, prove it, and verify my fix actually works."*

**IdeaSiege** is an adversarial multi-agent system that stress-tests startup ideas, system architectures, and project plans across iterative attack-fix-retest rounds, backs serious critiques with verifiable evidence and deterministic calculations, and outputs a hardened blueprint with a replay-verified flaw ledger.

---

## Approach & Core Architecture

Most LLM "critics" hallucinate generic feedback, invent numbers in prose, or praise weak patches. IdeaSiege eliminates theatrical AI feedback ("anti-larp" guarantees) through tool-grounded agents, schema-level invariants, and replay-based verification:

1. **Structured Decomposition (`Decomposer`)**
   - Breaks a raw idea into atomic, falsifiable claims (`market`, `tech`, `economic`, `legal`, `execution`, `security`) tagged as `user`-stated or `inferred` and `load_bearing`.
   - Generates up to 5 targeted clarifying questions mapped to typed per-idea-type numeric inputs (`StartupInputs`, `SystemInputs`, `ProjectInputs`).

2. **Tool-Differentiated Parallel Attackers**
   - Personas differ by **tools, data sources, and objectives**, not roleplay prompts:
     - **Red-Teamer:** Abuse cases, adversarial users, security and compliance failure modes (`web_search`, `fetch_page`).
     - **Systems Architect:** Scale, throughput, latency, cloud cost, and dependency bottlenecks (`web_search`, `fetch_page`, deterministic `capacity_estimate()`, `cost_estimate()`).
     - **Market & Economics Critic:** Competitors, pricing, CAC/LTV viability, and failed-startup precedents (`web_search`, `hn_search`, `github_search`, deterministic `unit_economics()`).

3. **Deterministic Math & Explicit Traceability**
   - Agents never compute unit economics, load, or infrastructure cost in prose.
   - Every calculator call is executed by deterministic Python functions, persisted in the SQLite `tool_calls` table, and automatically attached (`calculator_call_ids`) to the resulting critiques.

4. **Strict Anti-Larp Schema & Evidence Gates**
   - All LLM outputs are validated against Pydantic v2 schemas (`extra="forbid"`, `validate_assignment=True`) with up to 2 corrective retries.
   - Critiques carry labels `evidenced`, `reasoned` (must include a `falsification_test`), or `unknown`.
   - **Fatal Gate:** Only `evidenced` critiques with `evidence.verified=True` (URL reachable + `rapidfuzz` quote match `>= 90` + LLM claim-support check) may hold `severity="fatal"`. Before verification, attacker drafts carrying `proposed_severity="fatal"` are capped at `major`.

5. **Cross-Family Judge & Lightweight Deduplication**
   - Semantic duplicates are clustered without PyTorch bloat using TF-IDF + `rapidfuzz` (with optional `fastembed` ONNX support).
   - The **Judge** runs on a strictly separate model family from all Attackers and the Builder, scoring `severity × likelihood` into the flaw ledger (`Flaw`) and computing a deterministic `break_score`.

6. **Free-Tier Resilient LLM Routing**
   - Built on LiteLLM with automatic fallback across free LLM providers (Groq, Google Gemini, OpenRouter `:free`, NVIDIA NIM), per-provider rate-limit cooldowns, per-session call budget enforcement (`< ~90` calls), and summarized debate memory instead of raw transcripts.

7. **Iterative Break–Fix–Retest Pipeline (LangGraph)**
   ```text
   intake -> decompose -> (clarifying inputs)
          -> attack_round [parallel attackers]
          -> evidence_gate -> cross_examine -> judge
          -> fix [Builder proposes 2 options w/ trade-offs]
          -> retest [replay original attacks + hunt patch-induced flaws]
          -> loop until 2 clean rounds or budget/round cap -> export
   ```
   - A flaw transitions to `verified` only if replaying the original attack against the patched plan no longer succeeds (`Flaw.mark_verified`).
   - Final reporting states `"survived N attacks"` alongside remaining risks and concrete **Kill Tests** (cheapest 7-day experiments to falsify remaining high-risk assumptions).

---

## Phased Build Status

- **Phase 1 (Implemented):** Pydantic v2 schemas & anti-larp invariants, LiteLLM fallback router with cooldowns & session budget, Decomposer, 3 parallel tool-using attackers + deterministic calculators, lightweight dedupe, cross-family Judge, SQLite ledger (`sessions`, `flaws`, `tool_calls`), CLI runner, and mocked + live test suites.
- **Phase 2 (Next):** Live Evidence Gate (fetch + `rapidfuzz` quote verification, label/severity downgrading & dropping, SQLite search cache).
- **Phase 3 (Planned):** Builder 2-option patch flow, attack replay verification, patch-induced flaw hunting, convergence stop rules, and Markdown blueprint + Kill Tests export.
- **Phase 4 (Planned):** FastAPI SSE streaming endpoints (`agent_started`, `critique_added`, `evidence_verified`, `flaw_status_changed`, `round_summary`, `final_report`, etc.).
