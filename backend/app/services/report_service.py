"""Consolidated evidence-based quality report engine using persisted SQLite records."""

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.entities import (
    AIAnalysis,
    AIFinding,
    AnalysisRun,
    Finding,
    FixVerification,
    GeneratedTest,
    Project,
    TestResult,
    TestRun,
)
from app.schemas.schemas import (
    AnalysisSummaryResponse,
    ConsolidatedQualityReportResponse,
    CoverageReportResponse,
    ReportAISection,
    ReportConclusionSection,
    ReportFixVerificationSection,
    ReportMaintainabilitySection,
    ReportProjectOverview,
    ReportSecuritySection,
    ReportSelfLearningSection,
    ReportStaticSection,
    ReportTestingSection,
    TestCaseResultResponse,
)
from app.services.ai_analysis_service import get_latest_ai_analysis
from app.services.analysis_service import ALL_CATEGORIES, ALL_SEVERITIES, ALL_TOOLS, SEVERITY_ORDER
from app.services.learning_service import get_learning_stats, list_learning_patterns
from app.services.test_execution_service import _UNSUPPORTED_DEP_POLICY


def sanitize_filename_slug(name: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9_.-]+", "_", (name or "project").strip()).strip("_.")
    return slug[:60] or "project"


def build_consolidated_report(
    db: Session,
    project: Project,
    analysis_run_id: Optional[str] = None,
    test_run_id: Optional[str] = None,
    verification_id: Optional[str] = None,
) -> ConsolidatedQualityReportResponse:
    """Assemble the consolidated quality report directly from persisted SQLite tables."""
    now = datetime.now(timezone.utc)

    # 1. Resolve static analysis run (latest completed if omitted; validate ownership)
    if analysis_run_id:
        static_run = db.get(AnalysisRun, analysis_run_id)
        if not static_run or static_run.project_id != project.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Requested analysis_run_id not found for this project.",
            )
    else:
        static_run = db.scalars(
            select(AnalysisRun)
            .where(AnalysisRun.project_id == project.id, AnalysisRun.status == "completed")
            .order_by(AnalysisRun.started_at.desc())
            .limit(1)
        ).first()

    static_summary: Optional[AnalysisSummaryResponse] = None
    if static_run and static_run.summary_json:
        try:
            static_summary = AnalysisSummaryResponse.model_validate(json.loads(static_run.summary_json))
        except Exception:
            static_summary = None

    static_rows = (
        list(db.scalars(select(Finding).where(Finding.analysis_run_id == static_run.id)).all())
        if static_run
        else []
    )
    static_rows.sort(key=lambda r: (SEVERITY_ORDER.get(r.severity, 99), r.file_path, r.line_number))

    from app.services.analysis_service import _finding_to_schema

    static_findings = [_finding_to_schema(r) for r in static_rows]
    sev_dist = {s: 0 for s in ALL_SEVERITIES}
    cat_dist = {c: 0 for c in ALL_CATEGORIES}
    tool_dist = {t: 0 for t in ALL_TOOLS}
    for f in static_findings:
        sev_dist[f.severity] = sev_dist.get(f.severity, 0) + 1
        cat_dist[f.category] = cat_dist.get(f.category, 0) + 1
        tool_dist[f.detected_by] = tool_dist.get(f.detected_by, 0) + 1

    # 2. Resolve AI analysis run
    ai_run_resp = get_latest_ai_analysis(db, project.id)
    ai_available = ai_run_resp.status == "completed" and ai_run_resp.ai_analysis_id is not None
    logical_count = sum(
        1 for f in ai_run_resp.findings if f.issue_type in {"Logic Bug", "Edge Case", "Validation Gap"}
    )
    sec_ai_count = sum(1 for f in ai_run_resp.findings if f.issue_type == "Security Risk")
    other_ai_count = max(0, len(ai_run_resp.findings) - logical_count - sec_ai_count)

    # Compute conservative overlap note without double-counting static + AI findings
    static_locs = {(f.file_path, f.line_number) for f in static_findings}
    overlap_count = sum(
        1
        for af in ai_run_resp.findings
        if af.linked_finding_id is not None or (af.file_path, af.line_number) in static_locs
    )
    finding_overlap_note = (
        f"Static analysis reported {len(static_findings)} finding(s) and AI analysis reported "
        f"{len(ai_run_resp.findings)} finding(s) ({overlap_count} overlapping or linked by file/line). "
        "Counts are reported separately and never summed blindly."
    )

    # 3. Project overview + maintainability
    deps = static_summary.dependencies if static_summary else []
    dep_counts: dict[str, int] = {}
    for d in deps:
        dep_counts[d.category] = dep_counts.get(d.category, 0) + 1

    measured = static_summary.measured_metrics if static_summary else None
    heuristic = static_summary.heuristic_metrics if static_summary else None

    overview = ReportProjectOverview(
        project_id=project.id,
        project_name=project.name,
        source_type=project.source_type,
        source_url=project.source_url,
        status=project.status,
        created_at=project.created_at,
        analysis_date=(static_run.completed_at or static_run.started_at) if static_run else None,
        analyzed_files=measured.total_python_files if measured else 0,
        total_lines=measured.total_lines if measured else 0,
        code_lines=measured.code_lines if measured else 0,
        functions_count=measured.total_functions if measured else 0,
        classes_count=measured.total_classes if measured else 0,
        dependency_counts=dep_counts,
        dependencies=deps,
    )

    maint_findings = [f for f in static_findings if f.category in {"Duplication", "Maintainability"}]
    maintainability_section = ReportMaintainabilitySection(
        available=static_summary is not None,
        measured_metrics=measured,
        heuristic_metrics=heuristic,
        maintainability_findings=maint_findings,
    )

    # 4. Resolve fix verification first so automated_testing accurately reflects the baseline suite
    if verification_id:
        ver_row = db.get(FixVerification, verification_id)
        if not ver_row or ver_row.project_id != project.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Requested verification_id not found for this project.",
            )
    else:
        ver_row = db.scalars(
            select(FixVerification)
            .where(FixVerification.project_id == project.id)
            .order_by(FixVerification.created_at.desc())
            .limit(1)
        ).first()

    # Resolve baseline test execution run (never silently substitute corrected sandbox run)
    if test_run_id:
        test_run = db.get(TestRun, test_run_id)
        if not test_run or test_run.project_id != project.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Requested test_run_id not found for this project.",
            )
    elif ver_row and ver_row.baseline_run_id:
        test_run = db.get(TestRun, ver_row.baseline_run_id)
        if not test_run:
            test_run = db.scalars(
                select(TestRun)
                .where(TestRun.project_id == project.id)
                .order_by(TestRun.started_at.desc())
                .limit(1)
            ).first()
    else:
        test_run = db.scalars(
            select(TestRun)
            .where(TestRun.project_id == project.id)
            .order_by(TestRun.started_at.desc())
            .limit(1)
        ).first()

    gen_tests = list(
        db.scalars(select(GeneratedTest).where(GeneratedTest.project_id == project.id)).all()
    )
    ai_cases_total = 0
    for gt in gen_tests:
        try:
            parsed_cases = json.loads(gt.test_cases_json or "[]")
            if isinstance(parsed_cases, list):
                ai_cases_total += len(parsed_cases)
        except ValueError:
            pass

    test_results_rows = (
        list(db.scalars(select(TestResult).where(TestResult.test_run_id == test_run.id)).all())
        if test_run
        else []
    )
    test_results_schemas = [
        TestCaseResultResponse(
            id=r.id,
            test_name=r.test_name,
            file_path=r.file_path,
            status=r.status,  # type: ignore[arg-type]
            duration_ms=r.duration_ms,
            failure_message=r.failure_message,
            traceback=r.traceback,
        )
        for r in test_results_rows
    ]
    existing_executed = sum(
        1 for r in test_results_schemas if not r.file_path.replace("\\", "/").startswith("ai_tests/")
    )

    testing_section = ReportTestingSection(
        available=test_run is not None,
        test_run_id=test_run.id if test_run else None,
        status=test_run.status if test_run else None,
        existing_test_cases_count=existing_executed,
        ai_generated_suites_count=len(gen_tests),
        ai_generated_test_cases_count=ai_cases_total,
        executed_total=test_run.total_tests if test_run else 0,
        passed=test_run.passed if test_run else 0,
        failed=test_run.failed if test_run else 0,
        skipped=test_run.skipped if test_run else 0,
        errors=test_run.errors if test_run else 0,
        duration_ms=test_run.duration_ms if test_run else 0,
        results=test_results_schemas,
    )

    # 5. Coverage section
    coverage_section = CoverageReportResponse(
        available=False,
        total_percentage=None,
        note="Coverage unavailable (no test execution record found).",
    )
    if test_run and test_run.coverage_json:
        try:
            coverage_section = CoverageReportResponse.model_validate(json.loads(test_run.coverage_json))
        except Exception:
            pass

    # 6. Fix verification section (resolved above)

    if ver_row:
        comp = {}
        try:
            comp = json.loads(ver_row.comparison_json or "{}")
        except ValueError:
            comp = {}
        base_run = db.get(TestRun, ver_row.baseline_run_id)
        corr_run = db.get(TestRun, ver_row.corrected_run_id) if ver_row.corrected_run_id else None
        corr_results = (
            list(db.scalars(select(TestResult).where(TestResult.test_run_id == corr_run.id)).all())
            if corr_run
            else []
        )
        remaining_failing = [
            f"{r.file_path}::{r.test_name}"
            for r in corr_results
            if r.status in {"failed", "error"}
        ]
        fix_section = ReportFixVerificationSection(
            available=True,
            verification_id=ver_row.id,
            target_file=ver_row.target_file,
            verification_status=ver_row.verification_status,
            baseline_run_id=ver_row.baseline_run_id,
            corrected_run_id=ver_row.corrected_run_id,
            unified_diff=ver_row.proposed_diff,
            baseline_passed=int(comp.get("baseline_passed", base_run.passed if base_run else 0)),
            baseline_failed=int(
                comp.get("baseline_failed", (base_run.failed + base_run.errors) if base_run else 0)
            ),
            corrected_passed=int(comp.get("corrected_passed", corr_run.passed if corr_run else 0)),
            corrected_failed=int(
                comp.get("corrected_failed", (corr_run.failed + corr_run.errors) if corr_run else 0)
            ),
            newly_passing_tests=list(comp.get("newly_passing_tests") or []),
            remaining_failing_tests=remaining_failing,
            regressed_tests=list(comp.get("regressed_tests") or []),
            baseline_coverage=base_run.coverage_percentage if base_run else None,
            corrected_coverage=corr_run.coverage_percentage if corr_run else None,
            coverage_delta=comp.get("coverage_delta"),
            source_integrity_verified=ver_row.source_integrity_verified,
        )
    else:
        fix_section = ReportFixVerificationSection(available=False)

    # 7. Self-learning section
    l_stats = get_learning_stats(db)
    l_patterns = list_learning_patterns(db)
    learning_section = ReportSelfLearningSection(
        total_verified_patterns=l_stats.total_verified_patterns,
        rejected_correction_count=l_stats.rejected_correction_count,
        total_pattern_reuses=l_stats.total_pattern_reuses,
        patterns_retrieved_in_latest_ai_run=len(ai_run_resp.retrieved_patterns),
        retrieved_patterns=ai_run_resp.retrieved_patterns,
        stored_patterns=l_patterns,
    )

    # 8. Security & integrity section
    security_section = ReportSecuritySection(
        docker_isolation_controls={
            "network": "none",
            "memory_limit": settings.docker_memory_limit,
            "cpu_limit": settings.docker_cpu_limit,
            "pids_limit": settings.docker_pids_limit,
            "run_as_non_root_uid": 10001,
            "read_only_root_filesystem": True,
            "drop_all_capabilities": True,
            "no_new_privileges": True,
            "groq_api_key_in_container": False,
        },
        execution_permission_enforced=True,
        external_ai_consent_required=True,
        secret_redaction_enabled=True,
        original_source_integrity=(
            "Verified unchanged (SHA-256 matched before and after sandbox verification)"
            if fix_section.source_integrity_verified
            else "Read-only workspace mounts enforced; original imported files are never modified automatically"
        ),
        unsupported_dependency_policy=_UNSUPPORTED_DEP_POLICY,
        security_limitations=[
            "Docker container isolation reduces risk but is not an absolute security boundary.",
            "Projects requiring external packages beyond the pre-built runner image are unsupported without extending the trusted Dockerfile.",
            "Local development server binds to 127.0.0.1 with SQLite single-writer concurrency.",
        ],
    )

    # 9. Final evidence-based conclusion
    major_defects = [
        f"[{f.severity}] {f.file_path}:{f.line_number} — {f.title}"
        for f in static_findings[:5]
    ] + [
        f"[AI {f.severity}] {f.file_path}:{f.line_number} — {f.title}"
        for f in ai_run_resp.findings[:5]
    ]
    verified_corrections = (
        [
            f"{fix_section.target_file}: {fix_section.verification_status} "
            f"(newly passing: {', '.join(fix_section.newly_passing_tests) or 'none'})"
        ]
        if fix_section.available
        else []
    )
    unresolved = [
        f"{r.file_path}::{r.test_name} ({r.failure_message or r.status})"
        for r in test_results_schemas
        if r.status in {"failed", "error"}
    ]
    if fix_section.available and fix_section.verification_status == "Verified for Tested Behaviour":
        unresolved = []
    elif fix_section.available and fix_section.remaining_failing_tests:
        unresolved = fix_section.remaining_failing_tests

    known_lims = [
        "Static analysis and AI reasoning identify defects but do not prove absence of bugs.",
        "Code coverage measures executed lines only and does not equate to functional correctness.",
        "Groq free-tier rate limits (8,000 TPM on configured models) apply to live AI calls.",
    ]

    summary_parts = [
        f"Project '{project.name}' was inspected without modifying original imported source files.",
        f"Static analysis recorded {len(static_findings)} finding(s)."
        if static_run
        else "Static analysis has not been run yet.",
        f"AI reasoning ({ai_run_resp.model_used}) recorded {len(ai_run_resp.findings)} finding(s)."
        if ai_available
        else "AI reasoning has not been run yet.",
        f"Docker test execution ran {testing_section.executed_total} test(s): "
        f"{testing_section.passed} passed, {testing_section.failed} failed, {testing_section.errors} error(s)."
        if testing_section.available
        else "No Docker test execution has been run yet.",
    ]

    conclusion = ReportConclusionSection(
        major_identified_defects=major_defects,
        verified_corrections=verified_corrections,
        remaining_unresolved_defects=unresolved,
        recommended_next_actions=[
            "Review remaining failing tests and apply approved fixes one defect at a time via sandbox verification.",
            "Re-run static and security checks after applying verified patches outside the read-only assessment workspace.",
        ],
        known_limitations=known_lims,
        evidence_based_summary=" ".join(summary_parts),
    )

    return ConsolidatedQualityReportResponse(
        report_generated_at=now,
        project_overview=overview,
        finding_overlap_note=finding_overlap_note,
        static_analysis=ReportStaticSection(
            available=static_run is not None,
            analysis_run_id=static_run.id if static_run else None,
            total_findings=len(static_findings),
            tool_counts=tool_dist,
            severity_distribution=sev_dist,
            category_distribution=cat_dist,
            findings=static_findings,
        ),
        ai_analysis=ReportAISection(
            available=ai_available,
            ai_analysis_id=ai_run_resp.ai_analysis_id,
            model_used=ai_run_resp.model_used,
            fallback_used=ai_run_resp.fallback_used,
            summary_text=ai_run_resp.summary_text,
            total_findings=len(ai_run_resp.findings),
            logical_defects_count=logical_count,
            security_weaknesses_count=sec_ai_count,
            other_findings_count=other_ai_count,
            prompt_tokens=ai_run_resp.prompt_tokens,
            completion_tokens=ai_run_resp.completion_tokens,
            latency_ms=ai_run_resp.latency_ms,
            findings=ai_run_resp.findings,
        ),
        maintainability=maintainability_section,
        automated_testing=testing_section,
        coverage=coverage_section,
        fix_verification=fix_section,
        self_learning=learning_section,
        security_and_integrity=security_section,
        final_conclusion=conclusion,
    )


def render_markdown_report(report: ConsolidatedQualityReportResponse) -> str:
    """Render a clean, self-contained Markdown quality report without secrets or host paths."""
    ov = report.project_overview
    st = report.static_analysis
    ai = report.ai_analysis
    mt = report.maintainability
    ts = report.automated_testing
    cov = report.coverage
    fv = report.fix_verification
    sl = report.self_learning
    sec = report.security_and_integrity
    conc = report.final_conclusion

    security_static = [f for f in st.findings if f.category == "Security"]
    security_ai = [f for f in ai.findings if f.issue_type == "Security Risk"]

    lines: list[str] = [
        "# TestPilot AI — Consolidated Software Quality Report",
        "",
        "## 1. Executive Summary",
        conc.evidence_based_summary,
        "",
        "> **Deduplication Note:** " + report.finding_overlap_note,
        "",
        "## 2. Project Information",
        f"- **Project Name:** {ov.project_name} (`{ov.project_id}`)",
        f"- **Source Type:** {ov.source_type} | **Language:** {ov.language} | **Status:** {ov.status}",
        f"- **Analysis Timestamp:** {ov.analysis_date.isoformat() if ov.analysis_date else 'Not analysed'}",
        f"- **Report Generated:** {report.report_generated_at.isoformat()}",
        "",
        "## 3. Source Code and Dependency Analysis",
        f"- **Analyzed Python Files:** {ov.analyzed_files}",
        f"- **Lines of Code:** {ov.code_lines} code lines ({ov.total_lines} total lines)",
        f"- **Symbols:** {ov.functions_count} functions, {ov.classes_count} classes",
        f"- **Dependencies Discovered:** {len(ov.dependencies)} entries ({ov.dependency_counts})",
        "",
        "## 4. Static Analysis Findings",
    ]
    if not st.available:
        lines.append("- Static analysis has not been executed for this project.")
    else:
        lines.extend([
            f"- **Run ID:** `{st.analysis_run_id}` | **Total Findings:** {st.total_findings}",
            f"- **By Tool:** {st.tool_counts}",
            f"- **By Severity:** {st.severity_distribution}",
            "",
            "| Severity | Tool | Rule | Location | Title |",
            "| --- | --- | --- | --- | --- |",
        ])
        for f in st.findings[:40]:
            lines.append(
                f"| {f.severity} | {f.detected_by} | `{f.rule_id}` | `{f.file_path}:{f.line_number}` | {f.title} |"
            )

    lines.extend(["", "## 5. AI Analysis Findings"])
    if not ai.available:
        lines.append("- AI reasoning has not been executed for this project.")
    else:
        lines.extend([
            f"- **Model:** `{ai.model_used}` (fallback_used={ai.fallback_used}) | **Tokens:** {ai.prompt_tokens}+{ai.completion_tokens} | **Latency:** {ai.latency_ms}ms",
            f"- **Total AI Findings:** {ai.total_findings} (Logical/Edge/Validation: {ai.logical_defects_count}, Security: {ai.security_weaknesses_count}, Other: {ai.other_findings_count})",
            f"- **Summary:** {ai.summary_text}",
            "",
        ])
        for f in ai.findings:
            lines.append(
                f"- **[{f.severity}] ({f.issue_type} · {f.confidence}) `{f.file_path}:{f.line_number}` — {f.title}**"
            )

    lines.extend(["", "## 6. Security Weaknesses & Integrity Controls"])
    lines.extend([
        f"- **Static Security Findings:** {len(security_static)} | **AI Security Findings:** {len(security_ai)}",
        f"- **Docker Isolation Controls:** {sec.docker_isolation_controls}",
        f"- **Execution Permission Enforced:** {sec.execution_permission_enforced} | **External AI Consent Required:** {sec.external_ai_consent_required}",
        f"- **Original Source Integrity:** {sec.original_source_integrity}",
    ])
    for sf in security_static[:10]:
        lines.append(f"- [Static {sf.severity}] `{sf.file_path}:{sf.line_number}` ({sf.rule_id}): {sf.title}")
    for af in security_ai[:10]:
        lines.append(f"- [AI {af.severity}] `{af.file_path}:{af.line_number}`: {af.title}")

    lines.extend(["", "## 7. Code Duplication and Maintainability"])
    if mt.measured_metrics and mt.heuristic_metrics:
        lines.extend([
            f"- **Measured:** {mt.measured_metrics.total_python_files} files, {mt.measured_metrics.code_lines} code LOC, {mt.measured_metrics.total_functions} functions, {mt.measured_metrics.total_classes} classes, {mt.measured_metrics.syntax_error_files} syntax-error files.",
            f"- **Heuristic:** {mt.heuristic_metrics.duplicate_function_groups_count} duplicate group(s), {mt.heuristic_metrics.high_complexity_functions_count} high-complexity function(s), {mt.heuristic_metrics.deeply_nested_functions_count} deeply nested function(s), {mt.heuristic_metrics.long_functions_count} long function(s), {mt.heuristic_metrics.incomplete_placeholder_functions_count} placeholder stub(s).",
        ])
    else:
        lines.append("- Maintainability metrics unavailable (run static analysis first).")

    lines.extend([
        "",
        "## 8. Generated Unit Tests",
        f"- **AI-Generated Pytest Suites Stored:** {ts.ai_generated_suites_count} ({ts.ai_generated_test_cases_count} test cases, stored separately from project files)",
        f"- **Existing Developer Tests Executed:** {ts.existing_test_cases_count}",
        "",
        "## 9. Test Execution Results",
    ])
    if not ts.available:
        lines.append("- No isolated Docker test run recorded yet.")
    else:
        lines.extend([
            f"- **Test Run ID:** `{ts.test_run_id}` | **Status:** `{ts.status}` | **Duration:** {ts.duration_ms}ms",
            f"- **Results:** Total={ts.executed_total}, Passed={ts.passed}, Failed={ts.failed}, Skipped={ts.skipped}, Errors={ts.errors}",
            "",
        ])
        for r in ts.results:
            if r.status in {"failed", "error"}:
                lines.append(f"- **FAIL** `{r.file_path}::{r.test_name}`: {r.failure_message or r.status}")

    lines.extend([
        "",
        "## 10. Code Coverage",
        f"- **Measured Source Coverage:** {f'{cov.total_percentage}% ({cov.covered_statements}/{cov.total_statements} statements)' if cov.available else 'Unavailable'}",
        f"- **Coverage Note:** {cov.note or 'Source coverage excludes AI-generated tests.'}",
        "",
        "## 11. Root Cause Analysis",
    ])
    if ai.findings:
        for f in ai.findings[:10]:
            lines.append(f"- `{f.file_path}:{f.line_number}` — {f.root_cause}")
    else:
        lines.append("- No AI root-cause entries recorded yet.")

    lines.extend(["", "## 12. Proposed Corrections"])
    if ai.findings:
        for f in ai.findings[:10]:
            lines.append(f"- `{f.file_path}:{f.line_number}` — {f.fix_suggestion}")
    else:
        lines.append("- No AI proposed corrections recorded yet.")

    lines.extend(["", "## 13. Sandbox Verification Evidence"])
    if not fv.available:
        lines.append("- No sandbox fix verification recorded yet.")
    else:
        lines.extend([
            f"- **Target File:** `{fv.target_file}` | **Status:** `{fv.verification_status}`",
            f"- **Baseline:** {fv.baseline_passed} passed / {fv.baseline_failed} failed (coverage: {fv.baseline_coverage}%)",
            f"- **Corrected Sandbox:** {fv.corrected_passed} passed / {fv.corrected_failed} failed (coverage: {fv.corrected_coverage}%)",
            f"- **Original Source Integrity Verified:** {fv.source_integrity_verified}",
            "",
            "```diff",
            fv.unified_diff or "",
            "```",
            "",
            "## 14. Regression Results",
            f"- **Newly Passing Tests:** {', '.join(fv.newly_passing_tests) or 'None'}",
            f"- **Observed Regressions:** {', '.join(fv.regressed_tests) or 'None'}",
            f"- **Remaining Failing Tests:** {', '.join(fv.remaining_failing_tests) or 'None'}",
        ])

    if not fv.available:
        lines.extend(["", "## 14. Regression Results", "- Sandbox fix verification not yet run."])

    lines.extend([
        "",
        "## 15. Learning Memory Summary",
        f"- **Method:** {sl.explanation}",
        f"- **Verified Patterns Stored:** {sl.total_verified_patterns} | **Rejected:** {sl.rejected_correction_count} | **Pattern Reuses:** {sl.total_pattern_reuses} | **Retrieved in Latest AI Run:** {sl.patterns_retrieved_in_latest_ai_run}",
        "",
        "## 16. Remaining Risks",
    ])
    for risk in conc.remaining_unresolved_defects[:15] or ["No open failed test cases recorded in latest run."]:
        lines.append(f"- {risk}")
    for lim in conc.known_limitations:
        lines.append(f"- *Limitation:* {lim}")

    lines.extend(["", "## 17. Recommended Next Actions"])
    for act in conc.recommended_next_actions:
        lines.append(f"- {act}")

    return "\n".join(lines) + "\n"
