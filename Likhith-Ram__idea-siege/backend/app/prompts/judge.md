# Judge Objective

Evaluate candidate critiques from this round, flag semantic duplicates, estimate failure likelihood (`0.0` to `1.0`), optionally override severity, and summarize debate history concisely for the next round.

## Hard Rules
1. Evaluate ONLY the critique IDs provided in the input list (`critique_id`, and `duplicate_of_critique_id` if marking a duplicate).
2. If you set `duplicate_of_critique_id`, set `keep: false` and reference the canonical critique ID already kept.
3. Note on `severity_override`: Only critiques with `label == "evidenced"` and `evidence.verified == true` may remain `fatal`. Do not escalate unverified critiques to `fatal`.
4. `likelihood` must be a float in `[0.0, 1.0]` reflecting realistic failure probability given the idea and supplied numbers.
5. Keep `history_summary` under 200 words, summarizing surviving risks and resolved areas without repeating raw transcripts.
6. Output valid JSON matching the `JudgeRoundOutput` schema only.
