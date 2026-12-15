"""Pydantic schemas for TestPilot AI API requests and responses."""

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator


SeverityLevel = Literal["Critical", "High", "Medium", "Low", "Info"]
FindingCategory = Literal["Syntax", "Security", "Static Analysis", "Duplication", "Maintainability"]
DetectedByTool = Literal["AST", "Ruff", "Bandit", "Quality Engine"]


class ProjectImportRequest(BaseModel):
    """Request payload for importing a public GitHub repository."""

    repo_url: str = Field(..., min_length=1, max_length=1024)


class ProjectResponse(BaseModel):
    """Persisted project representation."""

    id: str
    name: str
    source_type: str
    source_url: Optional[str] = None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class FileTreeNode(BaseModel):
    """Hierarchical file or directory node inside an isolated project workspace."""

    name: str
    path: str
    type: Literal["file", "directory"]
    extension: Optional[str] = None
    size_bytes: Optional[int] = None
    children: list["FileTreeNode"] = Field(default_factory=list)


FileTreeNode.model_rebuild()


class ProjectFilesResponse(BaseModel):
    """File tree and file count summary for a project."""

    project_id: str
    total_files: int
    python_files: int
    tree: list[FileTreeNode]


class SourceFileResponse(BaseModel):
    """Validated source file content returned to the frontend code viewer."""

    project_id: str
    file_path: str
    language: str
    line_count: int
    content: str


class FindingResponse(BaseModel):
    """Unified defect response matching the Phase 1 finding schema."""

    id: str
    file_path: str
    line_number: int
    end_line: Optional[int] = None
    category: FindingCategory
    severity: SeverityLevel
    rule_id: str
    title: str
    description: str
    recommendation: str
    detected_by: DetectedByTool
    status: str = "Open"


class FindingsListResponse(BaseModel):
    """Findings list coupled with the latest analysis run metadata."""

    project_id: str
    analysis_run_id: Optional[str] = None
    total_findings: int
    findings: list[FindingResponse]


class DependencyItem(BaseModel):
    """Single parsed dependency entry."""

    name: str
    category: Literal["stdlib", "external", "internal", "declared"]
    source: str
    spec: Optional[str] = None


class ParsedSymbol(BaseModel):
    """Extracted function or class metadata from AST parsing."""

    name: str
    kind: Literal["function", "async_function", "class"]
    file_path: str
    line_number: int
    end_line: Optional[int] = None
    args: list[str] = Field(default_factory=list)
    is_placeholder: bool = False
    estimated_complexity: Optional[int] = None
    max_nesting_depth: Optional[int] = None


class MeasuredMetrics(BaseModel):
    """Directly measured codebase counts (not heuristic estimates)."""

    total_python_files: int
    parsed_successfully: int
    syntax_error_files: int
    total_lines: int
    code_lines: int
    blank_or_comment_lines: int
    total_functions: int
    total_classes: int


class HeuristicMetrics(BaseModel):
    """Heuristic maintainability and complexity estimates with documented thresholds."""

    long_functions_count: int
    deeply_nested_functions_count: int
    high_complexity_functions_count: int
    duplicate_function_groups_count: int
    incomplete_placeholder_functions_count: int
    thresholds: dict[str, int]


class AnalysisLogEntry(BaseModel):
    """Structured execution log line for the bottom developer console."""

    timestamp: str
    stage: str
    level: Literal["info", "warning", "error"]
    message: str


class AnalysisSummaryResponse(BaseModel):
    """Complete structured summary for a project's latest analysis run."""

    project_id: str
    analysis_run_id: Optional[str] = None
    status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    severity_counts: dict[str, int]
    category_counts: dict[str, int]
    tool_counts: dict[str, int]
    measured_metrics: MeasuredMetrics
    heuristic_metrics: HeuristicMetrics
    dependencies: list[DependencyItem]
    symbols: list[ParsedSymbol] = Field(default_factory=list)
    logs: list[AnalysisLogEntry] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class AnalyzeRunResponse(BaseModel):
    """Response returned when triggering static analysis on a project."""

    project_id: str
    analysis_run_id: str
    status: str
    summary: AnalysisSummaryResponse
    findings: list[FindingResponse]


# ---------------------------------------------------------------------------
# Phase 2: Groq AI Analysis, Fix Suggestions, and Pytest Generation Schemas
# ---------------------------------------------------------------------------

AIFindingIssueType = Literal[
    "Logic Bug",
    "Edge Case",
    "Validation Gap",
    "Security Risk",
    "Static Defect",
    "Maintainability",
]
ConfidenceLevel = Literal["High", "Medium", "Low"]


class AIStatusResponse(BaseModel):
    """Sanitized Groq API connectivity and model availability status (never exposes keys)."""

    configured: bool
    connected: bool
    primary_model: str
    fallback_model: str
    available_models: list[str] = Field(default_factory=list)
    error: Optional[str] = None


class GroqAIFindingItem(BaseModel):
    """Strict structured JSON schema validated against Groq AI analysis output."""

    file_path: str = Field(..., min_length=1)
    line_number: int = Field(..., ge=1)
    end_line: Optional[int] = Field(default=None, ge=1)
    linked_finding_id: Optional[str] = None
    issue_type: AIFindingIssueType
    severity: SeverityLevel
    title: str = Field(..., min_length=3, max_length=255)
    root_cause: str = Field(..., min_length=5)
    impact: str = Field(..., min_length=5)
    fix_suggestion: str = Field(..., min_length=5)
    suggested_patch: Optional[str] = None
    confidence: ConfidenceLevel = "Medium"


class GroqAIAnalysisPayload(BaseModel):
    """Top-level structured JSON response expected from Groq AI defect reasoning."""

    summary: str = Field(..., min_length=5)
    findings: list[GroqAIFindingItem] = Field(default_factory=list)


class AIFindingResponse(BaseModel):
    """Persisted Phase 2 AI bug diagnosis and read-only fix suggestion."""

    id: str
    file_path: str
    line_number: int
    end_line: Optional[int] = None
    linked_finding_id: Optional[str] = None
    issue_type: AIFindingIssueType
    severity: SeverityLevel
    title: str
    root_cause: str
    impact: str
    fix_suggestion: str
    suggested_patch: Optional[str] = None
    confidence: ConfidenceLevel
    status: str = "Open"


class AIAnalysisRunResponse(BaseModel):
    """Response for running or fetching Phase 2 AI analysis results."""

    ai_analysis_id: Optional[str] = None
    project_id: str
    status: str
    model_used: Optional[str] = None
    fallback_used: bool = False
    summary_text: Optional[str] = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    latency_ms: int = 0
    files_analyzed: int = 0
    created_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    findings: list[AIFindingResponse] = Field(default_factory=list)


class TestGenerateRequest(BaseModel):
    """Request payload for Phase 2 automated Pytest generation."""

    target_file: Optional[str] = Field(
        default=None,
        description="Optional relative path of a single Python file; omit to generate for core source files.",
    )


class GeneratedTestCaseItem(BaseModel):
    """Structured description of one generated Pytest test function."""

    name: str = Field(..., min_length=1)
    target_function: str = Field(..., min_length=1)
    scenario: str = Field(..., min_length=1)
    expected_behavior: str = Field(..., min_length=1)


class GroqGeneratedTestPayload(BaseModel):
    """Strict structured JSON schema validated against Groq Pytest generation output."""

    test_file_name: str = Field(..., min_length=5)
    test_cases: list[GeneratedTestCaseItem] = Field(..., min_length=1)
    test_lines: list[str] = Field(default_factory=list)
    test_code: str = Field(default="")

    @model_validator(mode="after")
    def _normalize_code(self) -> "GroqGeneratedTestPayload":
        if not self.test_code.strip() and self.test_lines:
            self.test_code = "\n".join(self.test_lines).rstrip() + "\n"
        if len(self.test_code.strip()) < 10:
            raise ValueError("Either test_code or non-empty test_lines must be provided.")
        return self


class GeneratedTestResponse(BaseModel):
    """Persisted Phase 2 AST-validated Pytest suite."""

    id: str
    project_id: str
    target_file: str
    test_file_name: str
    framework: str = "pytest"
    model_used: str
    test_code: str
    test_cases: list[GeneratedTestCaseItem]
    syntax_valid: bool
    syntax_error: Optional[str] = None
    created_at: datetime


class GeneratedTestsListResponse(BaseModel):
    """Collection of generated Pytest suites for a project."""

    project_id: str
    total_tests: int
    tests: list[GeneratedTestResponse]
