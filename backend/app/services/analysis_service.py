"""Analysis orchestration service combining AST, Ruff, Bandit, and Quality Engine."""

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import AnalysisRun, Finding, Project
from app.schemas.schemas import (
    AnalysisLogEntry,
    AnalysisSummaryResponse,
    AnalyzeRunResponse,
    FindingResponse,
    FindingsListResponse,
    HeuristicMetrics,
    MeasuredMetrics,
)
from app.services.exceptions import ScannerExecutionError
from app.services.parser_service import parse_project_workspace
from app.services.quality_service import evaluate_code_quality
from app.services.security_analysis_service import run_bandit_analysis
from app.services.static_analysis_service import run_ruff_analysis

SEVERITY_ORDER = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3, "Info": 4}
ALL_SEVERITIES = ["Critical", "High", "Medium", "Low", "Info"]
ALL_CATEGORIES = ["Syntax", "Security", "Static Analysis", "Duplication", "Maintainability"]
ALL_TOOLS = ["AST", "Ruff", "Bandit", "Quality Engine"]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log(stage: str, message: str, level: str = "info") -> AnalysisLogEntry:
    return AnalysisLogEntry(
        timestamp=_now_iso(),
        stage=stage,
        level=level,  # type: ignore[arg-type]
        message=message,
    )


def _finding_to_schema(row: Finding) -> FindingResponse:
    return FindingResponse(
        id=row.id,
        file_path=row.file_path,
        line_number=row.line_number,
        end_line=row.end_line,
        category=row.category,  # type: ignore[arg-type]
        severity=row.severity,  # type: ignore[arg-type]
        rule_id=row.rule_id,
        title=row.title,
        description=row.description,
        recommendation=row.recommendation,
        detected_by=row.detected_by,  # type: ignore[arg-type]
        status=row.status,
    )


def run_project_analysis(db: Session, project: Project) -> AnalyzeRunResponse:
    """Execute Phase 1 static analysis pipeline and persist results to SQLite."""
    workspace_root = Path(project.workspace_path)
    run_id = str(uuid.uuid4())
    started_at = datetime.now(timezone.utc)

    run = AnalysisRun(
        id=run_id,
        project_id=project.id,
        run_type="phase1_static",
        status="running",
        started_at=started_at,
    )
    db.add(run)
    db.commit()

    logs: list[AnalysisLogEntry] = [
        _log("pipeline", f"Started Phase 1 static analysis for '{project.name}' (isolated workspace).")
    ]

    try:
        # 1. AST Parsing & Dependency Discovery
        parse_output = parse_project_workspace(workspace_root)
        logs.append(
            _log(
                "ast",
                f"Parsed {parse_output.parsed_successfully}/{len(parse_output.python_files)} "
                f"Python file(s); discovered {len(parse_output.dependencies)} dependency entries.",
            )
        )
        if parse_output.syntax_error_files > 0:
            logs.append(
                _log(
                    "ast",
                    f"Detected {parse_output.syntax_error_files} file(s) with Python syntax errors.",
                    level="warning",
                )
            )

        # 2. Ruff Static Analysis
        ruff_findings, ruff_logs = run_ruff_analysis(workspace_root)
        for msg in ruff_logs:
            logs.append(_log("ruff", msg))

        # 3. Bandit Security Analysis
        bandit_findings, bandit_logs = run_bandit_analysis(workspace_root)
        for msg in bandit_logs:
            logs.append(_log("bandit", msg))

        # 4. Code Quality & Duplication Engine
        measured_metrics, heuristic_metrics, quality_findings = evaluate_code_quality(parse_output)
        logs.append(
            _log(
                "quality",
                f"Computed measured & heuristic metrics: {len(quality_findings)} "
                f"duplication/maintainability finding(s), "
                f"{heuristic_metrics.duplicate_function_groups_count} duplicate group(s).",
            )
        )

        all_findings = (
            parse_output.findings + ruff_findings + bandit_findings + quality_findings
        )
        all_findings.sort(
            key=lambda f: (SEVERITY_ORDER.get(f.severity, 99), f.file_path, f.line_number)
        )

        severity_counts = {sev: 0 for sev in ALL_SEVERITIES}
        category_counts = {cat: 0 for cat in ALL_CATEGORIES}
        tool_counts = {tool: 0 for tool in ALL_TOOLS}

        for f in all_findings:
            severity_counts[f.severity] = severity_counts.get(f.severity, 0) + 1
            category_counts[f.category] = category_counts.get(f.category, 0) + 1
            tool_counts[f.detected_by] = tool_counts.get(f.detected_by, 0) + 1

            db.add(
                Finding(
                    id=f.id,
                    analysis_run_id=run_id,
                    project_id=project.id,
                    file_path=f.file_path,
                    line_number=f.line_number,
                    end_line=f.end_line,
                    category=f.category,
                    severity=f.severity,
                    rule_id=f.rule_id,
                    title=f.title,
                    description=f.description,
                    recommendation=f.recommendation,
                    detected_by=f.detected_by,
                    status=f.status,
                )
            )

        completed_at = datetime.now(timezone.utc)
        logs.append(
            _log(
                "pipeline",
                f"Analysis completed with {len(all_findings)} total finding(s) persisted to SQLite.",
            )
        )

        notes = [
            "Measured metrics (file counts, LOC, functions, classes) are counted directly from parsed source.",
            "Heuristic metrics (complexity, deep nesting, long functions, AST duplicates) use documented thresholds.",
            "No arbitrary quality score or unexecuted test coverage percentage is reported in Phase 1.",
            "Imported source code was never executed or modified.",
        ]

        summary_payload = AnalysisSummaryResponse(
            project_id=project.id,
            analysis_run_id=run_id,
            status="completed",
            started_at=started_at,
            completed_at=completed_at,
            severity_counts=severity_counts,
            category_counts=category_counts,
            tool_counts=tool_counts,
            measured_metrics=measured_metrics,
            heuristic_metrics=heuristic_metrics,
            dependencies=parse_output.dependencies,
            symbols=parse_output.symbols,
            logs=logs,
            notes=notes,
        )

        run.status = "completed"
        run.completed_at = completed_at
        run.summary_json = summary_payload.model_dump_json()
        project.status = "analyzed"
        db.commit()

        return AnalyzeRunResponse(
            project_id=project.id,
            analysis_run_id=run_id,
            status="completed",
            summary=summary_payload,
            findings=all_findings,
        )
    except ScannerExecutionError as exc:
        completed_at = datetime.now(timezone.utc)
        run.status = "failed"
        run.completed_at = completed_at
        project.status = "analysis_failed"
        logs.append(_log("scanner", str(exc), level="error"))
        failed_summary = AnalysisSummaryResponse(
            project_id=project.id,
            analysis_run_id=run_id,
            status="failed",
            started_at=started_at,
            completed_at=completed_at,
            severity_counts={sev: 0 for sev in ALL_SEVERITIES},
            category_counts={cat: 0 for cat in ALL_CATEGORIES},
            tool_counts={tool: 0 for tool in ALL_TOOLS},
            measured_metrics=MeasuredMetrics(
                total_python_files=0,
                parsed_successfully=0,
                syntax_error_files=0,
                total_lines=0,
                code_lines=0,
                blank_or_comment_lines=0,
                total_functions=0,
                total_classes=0,
            ),
            heuristic_metrics=HeuristicMetrics(
                long_functions_count=0,
                deeply_nested_functions_count=0,
                high_complexity_functions_count=0,
                duplicate_function_groups_count=0,
                incomplete_placeholder_functions_count=0,
                thresholds={
                    "long_function_lines": 40,
                    "deep_nesting_depth": 4,
                    "high_cyclomatic_complexity": 10,
                },
            ),
            dependencies=[],
            symbols=[],
            logs=logs,
            notes=[f"Scanner execution error: {exc}"],
        )
        run.summary_json = failed_summary.model_dump_json()
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Static/security scanner execution failed: {exc}",
        ) from exc
    except Exception as exc:
        run.status = "failed"
        run.completed_at = datetime.now(timezone.utc)
        project.status = "analysis_failed"
        logs.append(_log("pipeline", f"Analysis failed: {exc}", level="error"))
        db.commit()
        raise


def _get_latest_run(db: Session, project_id: str) -> Optional[AnalysisRun]:
    stmt = (
        select(AnalysisRun)
        .where(AnalysisRun.project_id == project_id)
        .order_by(AnalysisRun.started_at.desc())
        .limit(1)
    )
    return db.scalars(stmt).first()


def get_project_findings(db: Session, project_id: str) -> FindingsListResponse:
    """Return findings from the latest completed analysis run for a project."""
    latest_run = _get_latest_run(db, project_id)
    if not latest_run:
        return FindingsListResponse(
            project_id=project_id,
            analysis_run_id=None,
            total_findings=0,
            findings=[],
        )

    stmt = select(Finding).where(Finding.analysis_run_id == latest_run.id)
    rows = list(db.scalars(stmt).all())
    rows.sort(key=lambda r: (SEVERITY_ORDER.get(r.severity, 99), r.file_path, r.line_number))
    schemas = [_finding_to_schema(row) for row in rows]
    return FindingsListResponse(
        project_id=project_id,
        analysis_run_id=latest_run.id,
        total_findings=len(schemas),
        findings=schemas,
    )


def get_project_summary(db: Session, project_id: str) -> AnalysisSummaryResponse:
    """Return persisted analysis summary or a clean pending summary if not yet analyzed."""
    latest_run = _get_latest_run(db, project_id)
    if latest_run and latest_run.summary_json:
        data = json.loads(latest_run.summary_json)
        return AnalysisSummaryResponse.model_validate(data)

    return AnalysisSummaryResponse(
        project_id=project_id,
        analysis_run_id=latest_run.id if latest_run else None,
        status=latest_run.status if latest_run else "not_analyzed",
        started_at=latest_run.started_at if latest_run else None,
        completed_at=latest_run.completed_at if latest_run else None,
        severity_counts={sev: 0 for sev in ALL_SEVERITIES},
        category_counts={cat: 0 for cat in ALL_CATEGORIES},
        tool_counts={tool: 0 for tool in ALL_TOOLS},
        measured_metrics=MeasuredMetrics(
            total_python_files=0,
            parsed_successfully=0,
            syntax_error_files=0,
            total_lines=0,
            code_lines=0,
            blank_or_comment_lines=0,
            total_functions=0,
            total_classes=0,
        ),
        heuristic_metrics=HeuristicMetrics(
            long_functions_count=0,
            deeply_nested_functions_count=0,
            high_complexity_functions_count=0,
            duplicate_function_groups_count=0,
            incomplete_placeholder_functions_count=0,
            thresholds={
                "long_function_lines": 40,
                "deep_nesting_depth": 4,
                "high_cyclomatic_complexity": 10,
            },
        ),
        dependencies=[],
        symbols=[],
        logs=[],
        notes=["Run static analysis to populate metrics, dependencies, and findings."],
    )
