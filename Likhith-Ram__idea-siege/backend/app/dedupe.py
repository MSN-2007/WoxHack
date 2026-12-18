from __future__ import annotations

import math
import re
from collections import Counter

from rapidfuzz import fuzz

from backend.app.config import DEDUPE_SIMILARITY_THRESHOLD, DEFAULT_DEDUPE_BACKEND
from backend.app.models import Critique

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def _tfidf_vectors(texts: list[str]) -> list[dict[str, float]]:
    docs = [_tokenize(t) for t in texts]
    n_docs = len(docs)
    if n_docs == 0:
        return []

    df: Counter[str] = Counter()
    for tokens in docs:
        df.update(set(tokens))

    vectors: list[dict[str, float]] = []
    for tokens in docs:
        if not tokens:
            vectors.append({})
            continue
        tf = Counter(tokens)
        total = len(tokens)
        vec: dict[str, float] = {}
        for term, count in tf.items():
            idf = math.log((1.0 + n_docs) / (1.0 + df[term])) + 1.0
            vec[term] = (count / total) * idf
        norm = math.sqrt(sum(v * v for v in vec.values()))
        if norm > 0:
            vec = {k: v / norm for k, v in vec.items()}
        vectors.append(vec)
    return vectors


def _cosine_dict(a: dict[str, float], b: dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    if len(a) > len(b):
        a, b = b, a
    return sum(val * b.get(key, 0.0) for key, val in a.items())


def _fastembed_vectors(texts: list[str]) -> list[list[float]]:
    try:
        from fastembed import TextEmbedding  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "fastembed backend requested but 'fastembed' is not installed. "
            "Install fastembed or set IDEASIEGE_DEDUPE_BACKEND=rapidfuzz."
        ) from exc

    embedder = TextEmbedding()
    return [list(map(float, vec)) for vec in embedder.embed(texts)]


def _cosine_dense(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def find_duplicate_candidates(
    critiques: list[Critique],
    *,
    threshold: float = DEDUPE_SIMILARITY_THRESHOLD,
    backend: str = DEFAULT_DEDUPE_BACKEND,
) -> dict[str, tuple[str, float]]:
    """Identify probable duplicate critiques without requiring PyTorch.

    Returns a mapping `{duplicate_critique_id: (canonical_critique_id, similarity_score)}`.
    Canonical preference prioritizes evidenced > reasoned > unknown and higher severity.
    """
    if len(critiques) < 2:
        return {}

    rank_order = sorted(
        range(len(critiques)),
        key=lambda idx: (
            {"evidenced": 2, "reasoned": 1, "unknown": 0}[critiques[idx].label.value],
            {"fatal": 3, "major": 2, "minor": 1}[critiques[idx].severity.value],
            -idx,
        ),
        reverse=True,
    )
    ordered = [critiques[i] for i in rank_order]
    texts = [f"{c.attacked_claim_id} {c.failure_scenario}" for c in ordered]

    use_fastembed = backend == "fastembed"
    dense_vecs: list[list[float]] | None = None
    sparse_vecs: list[dict[str, float]] | None = None

    if use_fastembed:
        try:
            dense_vecs = _fastembed_vectors(texts)
        except RuntimeError:
            use_fastembed = False

    if not use_fastembed:
        sparse_vecs = _tfidf_vectors(texts)

    duplicates: dict[str, tuple[str, float]] = {}
    canonical_indices: list[int] = []

    for i, candidate in enumerate(ordered):
        matched_canonical: tuple[int, float] | None = None
        for c_idx in canonical_indices:
            canon = ordered[c_idx]
            if canon.attacked_claim_id != candidate.attacked_claim_id:
                continue

            if use_fastembed and dense_vecs is not None:
                sim = _cosine_dense(dense_vecs[i], dense_vecs[c_idx])
            else:
                assert sparse_vecs is not None
                tfidf_sim = _cosine_dict(sparse_vecs[i], sparse_vecs[c_idx])
                fuzzy_sim = (
                    fuzz.token_set_ratio(
                        candidate.failure_scenario.lower(),
                        canon.failure_scenario.lower(),
                    )
                    / 100.0
                )
                sim = 0.55 * tfidf_sim + 0.45 * fuzzy_sim

            if sim >= threshold and (
                matched_canonical is None or sim > matched_canonical[1]
            ):
                matched_canonical = (c_idx, round(sim, 3))

        if matched_canonical is not None:
            c_idx, score = matched_canonical
            duplicates[candidate.id] = (ordered[c_idx].id, score)
        else:
            canonical_indices.append(i)

    return duplicates
