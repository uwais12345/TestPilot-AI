"""Persistent feedback-based self-learning memory using TF-IDF cosine similarity.

Retrieves previously verified bug patterns and correction strategies as advisory
context for future AI analyses. Does not retrain model weights or retrieve
rejected/unverified patterns.
"""

import ast
import hashlib
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException, status
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.entities import AIAnalysis, LearningPattern
from app.schemas.schemas import (
    LearningPatternResponse,
    LearningStatsResponse,
    RetrievedPatternInfo,
)


def compute_normalized_fingerprint(code_snippet: str) -> str:
    """Compute a normalized SHA-256 fingerprint of a Python snippet or pattern text."""
    try:
        tree = ast.parse(code_snippet)
        dumped = ast.dump(tree, annotate_fields=True, include_attributes=False)
        return hashlib.sha256(dumped.encode("utf-8")).hexdigest()[:32]
    except SyntaxError:
        normalized = " ".join(code_snippet.split()).lower()
        return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:32]


def _row_to_schema(row: LearningPattern) -> LearningPatternResponse:
    return LearningPatternResponse(
        id=row.id,
        language=row.language,
        category=row.category,
        pattern=row.pattern,
        root_cause=row.root_cause,
        fingerprint=row.fingerprint,
        correction_strategy=row.correction_strategy,
        verification_id=row.verification_id,
        baseline_failed_tests=row.baseline_failed_tests,
        corrected_failed_tests=row.corrected_failed_tests,
        verification_status=row.verification_status,
        user_feedback=row.user_feedback,
        status=row.status,
        retrieval_count=row.retrieval_count,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def store_verified_pattern(
    db: Session,
    category: str,
    pattern: str,
    root_cause: str,
    correction_strategy: str,
    code_snippet: str,
    verification_id: str,
    baseline_failed_tests: int,
    corrected_failed_tests: int,
    verification_status: str,
) -> LearningPatternResponse:
    """Persist a verified bug pattern and correction strategy in SQLite."""
    if verification_status not in {"Verified for Tested Behaviour", "Partially Verified"}:
        raise ValueError("Only verified corrections may be stored in learning memory.")

    fingerprint = compute_normalized_fingerprint(code_snippet)
    now = datetime.now(timezone.utc)

    # Deduplicate by fingerprint + category if an identical verified pattern already exists
    existing = db.scalars(
        select(LearningPattern).where(
            LearningPattern.fingerprint == fingerprint,
            LearningPattern.category == category,
            LearningPattern.status == "verified",
        )
    ).first()
    if existing:
        existing.verification_id = verification_id
        existing.correction_strategy = correction_strategy
        existing.baseline_failed_tests = baseline_failed_tests
        existing.corrected_failed_tests = corrected_failed_tests
        existing.verification_status = verification_status
        existing.updated_at = now
        db.commit()
        db.refresh(existing)
        return _row_to_schema(existing)

    row = LearningPattern(
        id=str(uuid.uuid4()),
        language="python",
        category=category,
        pattern=pattern[:500],
        root_cause=root_cause[:1000],
        fingerprint=fingerprint,
        correction_strategy=correction_strategy[:1000],
        verification_id=verification_id,
        baseline_failed_tests=baseline_failed_tests,
        corrected_failed_tests=corrected_failed_tests,
        verification_status=verification_status,
        user_feedback=None,
        status="verified",
        retrieval_count=0,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _row_to_schema(row)


def _tokenize_for_similarity(text: str) -> str:
    """Expand snake_case identifiers into space-separated sub-tokens for TF-IDF."""
    base_tokens = re.findall(r"[A-Za-z_][A-Za-z0-9_]+", text)
    expanded: list[str] = []
    for tok in base_tokens:
        expanded.append(tok.lower())
        if "_" in tok:
            expanded.extend(part.lower() for part in tok.split("_") if len(part) > 1)
    return " ".join(expanded)


def retrieve_relevant_patterns(
    db: Session,
    query_text: str,
    top_k: Optional[int] = None,
    threshold: Optional[float] = None,
) -> list[RetrievedPatternInfo]:
    """Retrieve top-k verified patterns via TF-IDF cosine similarity."""
    if not query_text or not query_text.strip():
        return []

    k = top_k if top_k is not None else settings.learning_top_k
    min_sim = threshold if threshold is not None else settings.learning_similarity_threshold

    candidates = list(
        db.scalars(
            select(LearningPattern).where(
                LearningPattern.status == "verified",
                LearningPattern.verification_status.in_(
                    ["Verified for Tested Behaviour", "Partially Verified"]
                ),
            )
        ).all()
    )
    # Strictly exclude user-rejected patterns
    candidates = [c for c in candidates if c.user_feedback != "rejected"]
    if not candidates:
        return []

    corpus = [
        _tokenize_for_similarity(
            f"{c.category} {c.pattern} {c.root_cause} {c.correction_strategy}"
        )
        for c in candidates
    ]
    query_norm = _tokenize_for_similarity(query_text)
    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 1), sublinear_tf=True)
    try:
        matrix = vectorizer.fit_transform(corpus + [query_norm])
    except ValueError:
        return []

    query_vec = matrix[-1]
    doc_vecs = matrix[:-1]
    scores = cosine_similarity(query_vec, doc_vecs).flatten()

    ranked = sorted(
        zip(candidates, scores),
        key=lambda pair: float(pair[1]),
        reverse=True,
    )

    selected: list[RetrievedPatternInfo] = []
    now = datetime.now(timezone.utc)
    for pattern_row, score in ranked[:k]:
        sim = float(score)
        if sim < min_sim:
            continue
        pattern_row.retrieval_count += 1
        pattern_row.updated_at = now
        selected.append(
            RetrievedPatternInfo(
                id=pattern_row.id,
                category=pattern_row.category,
                pattern=pattern_row.pattern,
                correction_strategy=pattern_row.correction_strategy,
                similarity_score=round(sim, 4),
            )
        )

    if selected:
        db.commit()

    return selected


def list_learning_patterns(db: Session) -> list[LearningPatternResponse]:
    """Return all stored learning patterns ordered newest first."""
    rows = list(
        db.scalars(
            select(LearningPattern).order_by(LearningPattern.created_at.desc())
        ).all()
    )
    return [_row_to_schema(r) for r in rows]


def record_pattern_feedback(
    db: Session,
    pattern_id: str,
    feedback: str,
) -> LearningPatternResponse:
    """Record user feedback ('accepted' or 'rejected') on a learning pattern."""
    row = db.get(LearningPattern, pattern_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning pattern not found.")

    row.user_feedback = feedback
    row.status = "rejected" if feedback == "rejected" else "verified"
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return _row_to_schema(row)


def get_learning_stats(db: Session) -> LearningStatsResponse:
    """Return actual measured learning memory counts without fabricated accuracy metrics."""
    rows = list(db.scalars(select(LearningPattern)).all())
    verified = [r for r in rows if r.status == "verified" and r.user_feedback != "rejected"]
    rejected = [r for r in rows if r.status == "rejected" or r.user_feedback == "rejected"]
    total_reuses = sum(r.retrieval_count for r in rows)

    latest_ai = db.scalars(
        select(AIAnalysis)
        .where(AIAnalysis.status == "completed")
        .order_by(AIAnalysis.created_at.desc())
        .limit(1)
    ).first()
    latest_retrieved_count = 0
    if latest_ai and latest_ai.raw_metrics_json:
        import json

        try:
            meta = json.loads(latest_ai.raw_metrics_json)
            latest_retrieved_count = len(meta.get("retrieved_patterns") or [])
        except ValueError:
            latest_retrieved_count = 0

    return LearningStatsResponse(
        total_verified_patterns=len(verified),
        rejected_correction_count=len(rejected),
        total_pattern_reuses=total_reuses,
        patterns_retrieved_in_latest_analysis=latest_retrieved_count,
        similarity_threshold=settings.learning_similarity_threshold,
    )
