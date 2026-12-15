"""Thin FastAPI route handlers for TestPilot AI Phases 1 & 2."""

from typing import Optional
from fastapi import APIRouter, Body, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.schemas.schemas import (
    AIAnalysisRunResponse,
    AIStatusResponse,
    AnalysisSummaryResponse,
    AnalyzeRunResponse,
    FindingsListResponse,
    GeneratedTestsListResponse,
    ProjectFilesResponse,
    ProjectImportRequest,
    ProjectResponse,
    SourceFileResponse,
    TestGenerateRequest,
)
from app.services import (
    ai_analysis_service,
    analysis_service,
    groq_client,
    project_service,
    test_generation_service,
)

router = APIRouter(prefix="/api")


@router.get("/health")
def health_check() -> dict[str, str]:
    """Verify backend availability and current platform phase status."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "phase": "2",
        "phase_name": "AI Bug Reasoning and Automated Pytest Generation",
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
    """Upload and safely extract a Python project ZIP archive."""
    content = await file.read()
    project = project_service.ingest_zip_project(db, file.filename or "upload.zip", content)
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
def load_demo_project(db: Session = Depends(get_db)) -> ProjectResponse:
    """Create an isolated workspace copy of the built-in Buggy Store demo project."""
    project = project_service.create_demo_project(db)
    return ProjectResponse.model_validate(project)


@router.get("/projects", response_model=list[ProjectResponse])
def list_projects(db: Session = Depends(get_db)) -> list[ProjectResponse]:
    """List all imported projects."""
    projects = project_service.list_projects(db)
    return [ProjectResponse.model_validate(p) for p in projects]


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
    db: Session = Depends(get_db),
) -> AIAnalysisRunResponse:
    """Execute Phase 2 Groq AI semantic defect analysis and read-only fix suggestions."""
    project = project_service.get_project_or_404(db, project_id)
    return ai_analysis_service.run_ai_project_analysis(db, project)


@router.get("/projects/{project_id}/ai-findings", response_model=AIAnalysisRunResponse)
def get_ai_findings(
    project_id: str,
    db: Session = Depends(get_db),
) -> AIAnalysisRunResponse:
    """Return persisted Phase 2 AI analysis summary and fix suggestions."""
    project_service.get_project_or_404(db, project_id)
    return ai_analysis_service.get_latest_ai_analysis(db, project_id)


@router.post("/projects/{project_id}/tests/generate", response_model=GeneratedTestsListResponse)
def generate_tests(
    project_id: str,
    payload: Optional[TestGenerateRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> GeneratedTestsListResponse:
    """Generate AST-validated Pytest suites using Groq AI without executing them."""
    project = project_service.get_project_or_404(db, project_id)
    target_file = payload.target_file if payload else None
    return test_generation_service.generate_tests_for_project(db, project, target_file=target_file)


@router.get("/projects/{project_id}/tests", response_model=GeneratedTestsListResponse)
def list_generated_tests(
    project_id: str,
    db: Session = Depends(get_db),
) -> GeneratedTestsListResponse:
    """Return persisted Phase 2 generated Pytest suites for a project."""
    project_service.get_project_or_404(db, project_id)
    return test_generation_service.list_generated_tests(db, project_id)
