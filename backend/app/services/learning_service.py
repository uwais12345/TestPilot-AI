"""Persistent feedback-based self-learning memory using TF-IDF cosine similarity.

Retrieves previously verified bug patterns and correction strategies as advisory
context for future AI analyses. Does not retrain model weights or retrieve
rejected/unverified patterns.
"""

import ast
import hashlib
import json
import re
import textwrap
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


class _IdentifierNormalizer(ast.NodeTransformer):
    """Replace local variable/parameter names with canonical aliases to match renamed duplicates."""

    def __init__(self) -> None:
        self._aliases: dict[str, str] = {}

    def _alias(self, name: str) -> str:
        if name in {"True", "False", "None", "self", "cls", "ValueError", "TypeError", "IndexError", "KeyError", "ZeroDivisionError", "NotImplementedError", "len", "range", "sum", "round", "min", "max", "int", "float", "str", "list", "dict", "set"}:
            return name
        if name not in self._aliases:
            self._aliases[name] = f"v{len(self._aliases)}"
        return self._aliases[name]

    def visit_Name(self, node: ast.Name) -> ast.AST:
        node.id = self._alias(node.id)
        return node

    def visit_arg(self, node: ast.arg) -> ast.AST:
        node.arg = self._alias(node.arg)
        return node


def compute_normalized_fingerprint(
    code_snippet: str,
    root_cause: str = "",
    category: str = "",
) -> str:
    """Compute a normalized SHA-256 fingerprint of a Python snippet without false collisions."""
    dedented = textwrap.dedent(code_snippet or "").strip()
    try:
        tree = ast.parse(dedented)
        node_count = sum(1 for _ in ast.walk(tree))
        # Normalize local identifiers so renamed duplicates of the same bug map cleanly
        normalized_tree = _IdentifierNormalizer().visit(tree)
        dumped = ast.dump(normalized_tree, annotate_fields=True, include_attributes=False)
        # Include normalized root_cause/category context when snippet is trivial (e.g., `pass`, `return 0`)
        if node_count <= 5 and (root_cause or category):
            cause_norm = " ".join(re.findall(r"[a-z0-9]+", f"{category} {root_cause}".lower()))
            payload = f"{dumped}|{cause_norm}"
        else:
            payload = dumped
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]
    except SyntaxError:
        normalized_code = " ".join(dedented.split()).lower()
        cause_norm = " ".join(re.findall(r"[a-z0-9]+", f"{category} {root_cause}".lower()))
        payload = f"{normalized_code}|{cause_norm}" if cause_norm else normalized_code
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]


def _extract_structural_cues(text_or_code: str) -> list[str]:
    """Extract domain-neutral Python AST behavioral cues for cross-project matching."""
    cues: list[str] = []
    dedented = textwrap.dedent(text_or_code or "").strip()
    parsed = None
    try:
        parsed = ast.parse(dedented)
    except SyntaxError:
        # Try parsing indented lines/snippets extracted inside markdown or numbered source blocks
        cleaned_lines = [
            re.sub(r"^\d+:\s?", "", ln)
            for ln in dedented.splitlines()
            if not ln.strip().startswith("#") and not ln.strip().startswith("```")
        ]
        try:
            parsed = ast.parse(textwrap.dedent("\n".join(cleaned_lines)))
        except SyntaxError:
            parsed = None

    if parsed is not None:
        for node in ast.walk(parsed):
            if isinstance(node, ast.Sub):
                cues.append("ast_op_sub")
            elif isinstance(node, ast.Div):
                cues.append("ast_op_div")
            elif isinstance(node, ast.Mult):
                cues.append("ast_op_mult")
            elif isinstance(node, ast.Add):
                cues.append("ast_op_add")
            elif isinstance(node, ast.Lt):
                cues.append("ast_cmp_lt")
            elif isinstance(node, ast.LtE):
                cues.append("ast_cmp_lte")
            elif isinstance(node, ast.Gt):
                cues.append("ast_cmp_gt")
            elif isinstance(node, ast.GtE):
                cues.append("ast_cmp_gte")
            elif isinstance(node, ast.Eq):
                cues.append("ast_cmp_eq")
            elif isinstance(node, ast.Pass):
                cues.append("ast_stmt_pass")
            elif isinstance(node, ast.Raise):
                cues.append("ast_stmt_raise")
            elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
                cues.append("ast_unary_not")
            elif isinstance(node, ast.Subscript):
                cues.append("ast_subscript")
            elif isinstance(node, ast.Call):
                fn = node.func
                if isinstance(fn, ast.Name):
                    if fn.id in {"round", "len", "range", "sum", "eval", "exec"}:
                        cues.append(f"ast_call_{fn.id}")
                elif isinstance(fn, ast.Attribute) and fn.attr in {"loads", "load", "execute"}:
                    cues.append(f"ast_attr_{fn.attr}")

    lower = text_or_code.lower()
    if "discount" in lower or "percent" in lower or "pct" in lower or "rate" in lower:
        cues.append("sem_percentage_calc")
    if "negative" in lower or "validation" in lower or "valueerror" in lower:
        cues.append("sem_input_validation")
    if "off-by-one" in lower or "off by one" in lower or "boundary" in lower or "index" in lower:
        cues.append("sem_boundary_index")
    if "placeholder" in lower or "incomplete" in lower or "notimplemented" in lower:
        cues.append("sem_incomplete_impl")
    return cues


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
    initial_feedback: Optional[str] = None,
) -> LearningPatternResponse:
    """Persist a verified bug pattern and correction strategy in SQLite."""
    if verification_status not in {"Verified for Tested Behaviour", "Partially Verified"}:
        raise ValueError("Only verified corrections may be stored in learning memory.")
    if corrected_failed_tests >= baseline_failed_tests:
        raise ValueError("Correction must reduce failing test count without regressions to be learned.")

    clean_category = (category or "Logic Bug").strip() or "Logic Bug"
    fingerprint = compute_normalized_fingerprint(
        code_snippet,
        root_cause=root_cause,
        category=clean_category,
    )
    now = datetime.now(timezone.utc)

    # Deduplicate strictly within the same normalized AST fingerprint AND bug category
    existing = db.scalars(
        select(LearningPattern).where(
            LearningPattern.fingerprint == fingerprint,
            LearningPattern.category == clean_category,
            LearningPattern.status == "verified",
        )
    ).first()
    if existing:
        existing.verification_id = verification_id
        existing.correction_strategy = correction_strategy[:1000]
        existing.baseline_failed_tests = baseline_failed_tests
        existing.corrected_failed_tests = corrected_failed_tests
        existing.verification_status = verification_status
        if initial_feedback and existing.user_feedback is None:
            existing.user_feedback = initial_feedback
        existing.updated_at = now
        db.commit()
        db.refresh(existing)
        return _row_to_schema(existing)

    row = LearningPattern(
        id=str(uuid.uuid4()),
        language="python",
        category=clean_category[:64],
        pattern=pattern[:500],
        root_cause=root_cause[:1000],
        fingerprint=fingerprint,
        correction_strategy=correction_strategy[:1000],
        verification_id=verification_id,
        baseline_failed_tests=baseline_failed_tests,
        corrected_failed_tests=corrected_failed_tests,
        verification_status=verification_status,
        user_feedback=initial_feedback,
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
    """Expand snake_case identifiers and extract structural AST cues for TF-IDF."""
    base_tokens = re.findall(r"[A-Za-z_][A-Za-z0-9_]+", text)
    expanded: list[str] = []
    for tok in base_tokens:
        expanded.append(tok.lower())
        if "_" in tok:
            expanded.extend(part.lower() for part in tok.split("_") if len(part) > 1)
    expanded.extend(_extract_structural_cues(text))
    return " ".join(expanded)


def retrieve_relevant_patterns(
    db: Session,
    query_text: str,
    top_k: Optional[int] = None,
    threshold: Optional[float] = None,
    query_chunks: Optional[list[str]] = None,
) -> list[RetrievedPatternInfo]:
    """Retrieve top-k verified patterns via TF-IDF cosine similarity across whole & chunk queries."""
    if (not query_text or not query_text.strip()) and not query_chunks:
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
    raw_queries = [q for q in [query_text, *(query_chunks or [])] if q and q.strip()]
    query_docs = [_tokenize_for_similarity(q) for q in raw_queries]
    if not any(query_docs):
        return []

    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 1), sublinear_tf=True)
    try:
        matrix = vectorizer.fit_transform(corpus + query_docs)
    except ValueError:
        return []

    n_corpus = len(corpus)
    doc_vecs = matrix[:n_corpus]
    query_vecs = matrix[n_corpus:]
    sim_matrix = cosine_similarity(query_vecs, doc_vecs)
    max_scores = sim_matrix.max(axis=0)

    ranked = sorted(
        zip(candidates, max_scores),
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


def get_learning_stats(db: Session, project_id: Optional[str] = None) -> LearningStatsResponse:
    """Return actual measured learning memory counts without fabricated accuracy metrics."""
    rows = list(db.scalars(select(LearningPattern)).all())
    verified = [r for r in rows if r.status == "verified" and r.user_feedback != "rejected"]
    rejected = [r for r in rows if r.status == "rejected" or r.user_feedback == "rejected"]
    total_reuses = sum(r.retrieval_count for r in rows)

    stmt = select(AIAnalysis).where(AIAnalysis.status == "completed")
    if project_id:
        stmt = stmt.where(AIAnalysis.project_id == project_id)
    latest_ai = db.scalars(stmt.order_by(AIAnalysis.created_at.desc()).limit(1)).first()
    latest_retrieved_count = 0
    if latest_ai and latest_ai.raw_metrics_json:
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
