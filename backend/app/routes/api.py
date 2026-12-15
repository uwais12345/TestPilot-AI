"""Thin FastAPI route handlers for TestPilot AI Phases 1, 2, and 3."""

from typing import Optional
from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.entities import TestRun
from app.schemas.schemas import (
    AIAnalysisRunResponse,
    AIAnalyzeRequest,
    AIStatusResponse,
    AnalysisSummaryResponse,
    AnalyzeRunResponse,
    ConsolidatedQualityReportResponse,
    DebugAnalysisResponse,
    DebugRunRequest,
    FindingsListResponse,
    FixVerificationRequest,
    FixVerificationResponse,
    GeneratedTestsListResponse,
    LearningFeedbackRequest,
    LearningPatternResponse,
    LearningStatsResponse,
    ProjectDeleteResponse,
    ProjectFilesResponse,
    ProjectImportRequest,
    ProjectRenameRequest,
    ProjectResponse,
    RunnerStatusResponse,
    SourceFileResponse,
    TestGenerateRequest,
    TestRunRequest,
    TestRunResponse,
)
from app.services import (
    ai_analysis_service,
    analysis_service,
    debugging_service,
    fix_verification_service,
    groq_client,
    learning_service,
    project_service,
    report_service,
    test_execution_service,
    test_generation_service,
)

router = APIRouter(prefix="/api")


@router.get("/health")
def health_check() -> dict[str, str]:
    """Verify backend availability and current platform phase status."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "phase": "4",
        "phase_name": "Final Integration, Quality Reporting and Submission",
    }


@router.get("/ai/status", response_model=AIStatusResponse)
def get_ai_status() -> AIStatusResponse:
    """Check Groq API key configuration and live model connectivity without exposing secrets."""
    return groq_client.check_groq_health()


@router.post("/projects/upload", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def upload_project_zip(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Upload and safely extract a Python project ZIP archive using bounded chunk reading."""
    chunks: list[bytes] = []
    total_bytes = 0
    max_bytes = settings.max_upload_bytes
    while True:
        chunk = await file.read(65536)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"ZIP upload exceeds the {settings.max_upload_size_mb} MB limit.",
            )
        chunks.append(chunk)
    project = project_service.ingest_zip_project(db, file.filename or "upload.zip", b"".join(chunks))
    return ProjectResponse.model_validate(project)


@router.post("/projects/import", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def import_github_repo(
    payload: ProjectImportRequest,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Import a public GitHub HTTPS repository into an isolated workspace."""
    project = project_service.import_github_project(db, payload.repo_url)
    return ProjectResponse.model_validate(project)


@router.post("/projects/demo", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def load_demo_project(
    reuse_existing: bool = Query(default=False, description="Reuse active demo workspace instead of duplicating"),
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Create or reuse an isolated workspace copy of the built-in Buggy Store demo project."""
    project = project_service.create_demo_project(db, reuse_existing=reuse_existing)
    return project_service.build_project_response(db, project)


@router.get("/projects", response_model=list[ProjectResponse])
def list_projects(db: Session = Depends(get_db)) -> list[ProjectResponse]:
    """List all imported projects with real SQLite execution counters."""
    return project_service.list_projects_with_stats(db)


@router.patch("/projects/{project_id}", response_model=ProjectResponse)
def rename_project(
    project_id: str,
    payload: ProjectRenameRequest,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Rename an existing project session safely."""
    project = project_service.rename_project(db, project_id, payload.name)
    return project_service.build_project_response(db, project)


@router.delete("/projects/{project_id}", response_model=ProjectDeleteResponse)
def delete_project(
    project_id: str,
    db: Session = Depends(get_db),
) -> ProjectDeleteResponse:
    """Delete a project, its persisted records, and its isolated workspace directory."""
    project_service.delete_project(db, project_id)
    return ProjectDeleteResponse(deleted=True, project_id=project_id)


@router.get("/projects/{project_id}/files", response_model=ProjectFilesResponse)
def get_project_files(
    project_id: str,
    db: Session = Depends(get_db),
) -> ProjectFilesResponse:
    """Return the hierarchical source file tree for a project."""
    project = project_service.get_project_or_404(db, project_id)
    return project_service.get_project_file_tree(project)


@router.get("/projects/{project_id}/source", response_model=SourceFileResponse)
def get_project_source(
    project_id: str,
    path: str = Query(..., min_length=1, description="Validated relative path inside project workspace"),
    db: Session = Depends(get_db),
) -> SourceFileResponse:
    """Safely return the contents of a selected source file."""
    project = project_service.get_project_or_404(db, project_id)
    return project_service.read_project_source(project, path)


@router.post("/projects/{project_id}/analyze", response_model=AnalyzeRunResponse)
def analyze_project(
    project_id: str,
    db: Session = Depends(get_db),
) -> AnalyzeRunResponse:
    """Execute Phase 1 static, security, AST, and quality analysis on a project."""
    project = project_service.get_project_or_404(db, project_id)
    return analysis_service.run_project_analysis(db, project)


@router.get("/projects/{project_id}/findings", response_model=FindingsListResponse)
def get_findings(
    project_id: str,
    db: Session = Depends(get_db),
) -> FindingsListResponse:
    """Return persisted Phase 1 static analysis findings for a project."""
    project_service.get_project_or_404(db, project_id)
    return analysis_service.get_project_findings(db, project_id)


@router.get("/projects/{project_id}/summary", response_model=AnalysisSummaryResponse)
def get_summary(
    project_id: str,
    db: Session = Depends(get_db),
) -> AnalysisSummaryResponse:
    """Return Phase 1 project metrics, dependencies, and analysis summary."""
    project_service.get_project_or_404(db, project_id)
    return analysis_service.get_project_summary(db, project_id)


@router.post("/projects/{project_id}/ai-analyze", response_model=AIAnalysisRunResponse)
def run_ai_analysis(
    project_id: str,
    payload: Optional[AIAnalyzeRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> AIAnalysisRunResponse:
    """Execute Phase 2/3 Groq AI semantic defect analysis after explicit source-sharing consent."""
    if payload is None or not payload.source_sharing_consent:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit source-sharing consent is required before sending code snippets to Groq AI.",
        )
    project = project_service.get_project_or_404(db, project_id)
    return ai_analysis_service.run_ai_project_analysis(
        db,
        project,
        source_sharing_consent=payload.source_sharing_consent,
    )


@router.get("/projects/{project_id}/ai-findings", response_model=AIAnalysisRunResponse)
def get_ai_findings(
    project_id: str,
    db: Session = Depends(get_db),
) -> AIAnalysisRunResponse:
    """Return persisted Phase 2/3 AI analysis summary and fix suggestions."""
    project_service.get_project_or_404(db, project_id)
    return ai_analysis_service.get_latest_ai_analysis(db, project_id)


@router.post("/projects/{project_id}/tests/generate", response_model=GeneratedTestsListResponse)
def generate_tests(
    project_id: str,
    payload: Optional[TestGenerateRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> GeneratedTestsListResponse:
    """Generate AST-validated Pytest suites using Groq AI after explicit source-sharing consent."""
    if payload is None or not payload.source_sharing_consent:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit source-sharing consent is required before sending code snippets to Groq AI for test generation.",
        )
    project = project_service.get_project_or_404(db, project_id)
    target_file = payload.target_file
    return test_generation_service.generate_tests_for_project(
        db,
        project,
        target_file=target_file,
        source_sharing_consent=payload.source_sharing_consent,
    )


@router.get("/projects/{project_id}/tests", response_model=GeneratedTestsListResponse)
def list_generated_tests(
    project_id: str,
    db: Session = Depends(get_db),
) -> GeneratedTestsListResponse:
    """Return persisted generated Pytest suites for a project."""
    project_service.get_project_or_404(db, project_id)
    return test_generation_service.list_generated_tests(db, project_id)


# ---------------------------------------------------------------------------
# Phase 3: Secure Docker Test Execution, Debugging, Fix Verification & Learning
# ---------------------------------------------------------------------------


@router.get("/runner/status", response_model=RunnerStatusResponse)
def get_runner_status() -> RunnerStatusResponse:
    """Check Docker Engine connectivity and runner image readiness."""
    return test_execution_service.get_runner_status()


@router.post("/projects/{project_id}/tests/run", response_model=TestRunResponse)
def run_project_tests(
    project_id: str,
    payload: TestRunRequest,
    db: Session = Depends(get_db),
) -> TestRunResponse:
    """Execute selected tests inside an isolated Docker container after explicit permission."""
    project = project_service.get_project_or_404(db, project_id)
    return test_execution_service.execute_tests_in_sandbox(
        db=db,
        project=project,
        selected_test_ids=payload.selected_test_ids,
        include_existing_tests=payload.include_existing_tests,
        permission_granted=payload.permission_granted,
    )


@router.get("/projects/{project_id}/test-runs", response_model=list[TestRunResponse])
def list_project_test_runs(
    project_id: str,
    db: Session = Depends(get_db),
) -> list[TestRunResponse]:
    """Return previous isolated Docker test executions for a project."""
    project_service.get_project_or_404(db, project_id)
    return test_execution_service.list_project_test_runs(db, project_id)


@router.get("/test-runs/{run_id}", response_model=TestRunResponse)
def get_test_run(
    run_id: str,
    db: Session = Depends(get_db),
) -> TestRunResponse:
    """Return detailed results and measured coverage for a single test run."""
    return test_execution_service.get_test_run_or_404(db, run_id)


@router.post("/test-runs/{run_id}/debug", response_model=DebugAnalysisResponse)
def debug_test_run(
    run_id: str,
    payload: DebugRunRequest,
    db: Session = Depends(get_db),
) -> DebugAnalysisResponse:
    """Analyze failed tests from a test run using Groq after explicit source-sharing consent."""
    run = db.get(TestRun, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test run not found.")
    project = project_service.get_project_or_404(db, run.project_id)
    return debugging_service.run_runtime_debugging(
        db=db,
        project=project,
        test_run=run,
        source_sharing_consent=payload.source_sharing_consent,
        test_result_id=payload.test_result_id,
    )


@router.get("/test-runs/{run_id}/debug", response_model=Optional[DebugAnalysisResponse])
def get_test_run_debug(
    run_id: str,
    db: Session = Depends(get_db),
) -> Optional[DebugAnalysisResponse]:
    """Retrieve latest persisted debugging report for a test run."""
    return debugging_service.get_latest_debug_analysis(db, run_id)


@router.post("/projects/{project_id}/verify-fix", response_model=FixVerificationResponse)
def verify_fix(
    project_id: str,
    payload: FixVerificationRequest,
    db: Session = Depends(get_db),
) -> FixVerificationResponse:
    """Apply an approved proposed patch ONLY to a temporary sandbox copy and re-run tests."""
    project = project_service.get_project_or_404(db, project_id)
    return fix_verification_service.verify_fix_in_sandbox(db, project, payload)


@router.get("/projects/{project_id}/fix-verifications", response_model=list[FixVerificationResponse])
def list_fix_verifications(
    project_id: str,
    db: Session = Depends(get_db),
) -> list[FixVerificationResponse]:
    """List persisted sandbox fix verification runs for a project."""
    project = project_service.get_project_or_404(db, project_id)
    return fix_verification_service.list_project_fix_verifications(db, project.id)


@router.get("/learning/patterns", response_model=list[LearningPatternResponse])
def get_learning_patterns(db: Session = Depends(get_db)) -> list[LearningPatternResponse]:
    """Return persistent verified bug patterns stored in learning memory."""
    return learning_service.list_learning_patterns(db)


@router.get("/learning/stats", response_model=LearningStatsResponse)
def get_learning_stats(
    project_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> LearningStatsResponse:
    """Return actual measured learning memory counts."""
    return learning_service.get_learning_stats(db, project_id=project_id)


@router.post("/learning/{pattern_id}/feedback", response_model=LearningPatternResponse)
def submit_learning_feedback(
    pattern_id: str,
    payload: LearningFeedbackRequest,
    db: Session = Depends(get_db),
) -> LearningPatternResponse:
    """Record user feedback ('accepted' or 'rejected') for a stored pattern."""
    return learning_service.record_pattern_feedback(db, pattern_id, payload.feedback)


# ---------------------------------------------------------------------------
# Phase 4: Consolidated Final Quality Report & Export
# ---------------------------------------------------------------------------


@router.get("/projects/{project_id}/report", response_model=ConsolidatedQualityReportResponse)
def get_project_quality_report(
    project_id: str,
    analysis_run_id: Optional[str] = Query(default=None),
    test_run_id: Optional[str] = Query(default=None),
    verification_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> ConsolidatedQualityReportResponse:
    """Return the consolidated quality report assembled from persisted SQLite records."""
    project = project_service.get_project_or_404(db, project_id)
    return report_service.build_consolidated_report(
        db=db,
        project=project,
        analysis_run_id=analysis_run_id,
        test_run_id=test_run_id,
        verification_id=verification_id,
    )


@router.get("/projects/{project_id}/report/export")
def export_project_quality_report(
    project_id: str,
    format: str = Query(default="markdown", description="Report export format: markdown or json"),
    analysis_run_id: Optional[str] = Query(default=None),
    test_run_id: Optional[str] = Query(default=None),
    verification_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    """Download a sanitized Markdown or JSON consolidated quality report."""
    fmt = (format or "").strip().lower()
    if fmt == "md":
        fmt = "markdown"
    if fmt not in {"markdown", "json"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported report format. Use 'markdown' or 'json'.",
        )

    project = project_service.get_project_or_404(db, project_id)
    report = report_service.build_consolidated_report(
        db=db,
        project=project,
        analysis_run_id=analysis_run_id,
        test_run_id=test_run_id,
        verification_id=verification_id,
    )
    slug = report_service.sanitize_filename_slug(project.name)
    short_id = project.id[:8]

    if fmt == "json":
        filename = f"testpilot_quality_report_{slug}_{short_id}.json"
        return Response(
            content=report.model_dump_json(indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    filename = f"testpilot_quality_report_{slug}_{short_id}.md"
    md_body = report_service.render_markdown_report(report)
    return Response(
        content=md_body,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
