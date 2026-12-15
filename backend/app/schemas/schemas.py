"""Pydantic schemas for TestPilot AI API requests and responses."""

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


SeverityLevel = Literal["Critical", "High", "Medium", "Low", "Info"]
FindingCategory = Literal["Syntax", "Security", "Static Analysis", "Duplication", "Maintainability"]
DetectedByTool = Literal["AST", "Ruff", "Bandit", "Quality Engine"]


class ProjectImportRequest(BaseModel):
    """Request payload for importing a public GitHub repository."""

    repo_url: str = Field(..., min_length=1, max_length=1024)


class ProjectRenameRequest(BaseModel):
    """Request payload for safely renaming an imported project workspace."""

    name: str = Field(..., min_length=1, max_length=120)


class ProjectDeleteResponse(BaseModel):
    """Confirmation payload after deleting a project and its isolated workspace."""

    deleted: bool
    project_id: str


class ProjectResponse(BaseModel):
    """Persisted project representation with real SQLite execution counters."""

    id: str
    name: str
    source_type: str
    source_url: Optional[str] = None
    status: str
    created_at: datetime
    static_findings_count: int = 0
    ai_findings_count: int = 0
    latest_test_passed: Optional[int] = None
    latest_test_total: Optional[int] = None
    latest_coverage_percentage: Optional[float] = None
    latest_verification_status: Optional[str] = None
    last_analyzed_at: Optional[datetime] = None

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

    @field_validator("issue_type", mode="before")
    @classmethod
    def _normalize_issue_type(cls, value: object) -> str:
        raw = str(value or "").strip()
        allowed = {
            "Logic Bug",
            "Edge Case",
            "Validation Gap",
            "Security Risk",
            "Static Defect",
            "Maintainability",
        }
        if raw in allowed:
            return raw
        low = raw.lower()
        if any(k in low for k in ("secur", "vuln", "secret", "cred", "inject", "unsafe", "pickle", "yaml", "eval")):
            return "Security Risk"
        if any(k in low for k in ("valid", "sanit", "input", "bound")):
            return "Validation Gap"
        if any(k in low for k in ("edge", "zero", "empty", "null", "none", "runtime", "exception")):
            return "Edge Case"
        if any(k in low for k in ("duplic", "maint", "missing", "stub", "placeholder", "complex", "clean", "quality")):
            return "Maintainability"
        if any(k in low for k in ("static", "unused", "lint", "syntax", "import")):
            return "Static Defect"
        return "Logic Bug"

    @field_validator("severity", mode="before")
    @classmethod
    def _normalize_severity(cls, value: object) -> str:
        low = str(value or "Medium").strip().lower()
        mapping = {"critical": "Critical", "high": "High", "medium": "Medium", "low": "Low", "info": "Info"}
        return mapping.get(low, "Medium")

    @field_validator("confidence", mode="before")
    @classmethod
    def _normalize_confidence(cls, value: object) -> str:
        low = str(value or "Medium").strip().lower()
        mapping = {"high": "High", "medium": "Medium", "low": "Low"}
        return mapping.get(low, "Medium")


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
    """Response for running or fetching Phase 2/3 AI analysis results."""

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
    retrieved_patterns: list["RetrievedPatternInfo"] = Field(default_factory=list)
    created_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    findings: list[AIFindingResponse] = Field(default_factory=list)


class TestGenerateRequest(BaseModel):
    """Consent-controlled request payload for Phase 2 automated Pytest generation."""

    source_sharing_consent: bool = False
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
    test_type: Literal["normal", "boundary", "invalid_input", "regression"] = "normal"
    needs_review: bool = False
    behavior_note: Optional[str] = None

    @field_validator("test_type", mode="before")
    @classmethod
    def _normalize_test_type(cls, value: object) -> str:
        low = str(value or "normal").strip().lower().replace("-", "_").replace(" ", "_")
        if low in {"normal", "boundary", "invalid_input", "regression"}:
            return low
        if any(k in low for k in ("edge", "bound", "limit", "empty", "zero")):
            return "boundary"
        if any(k in low for k in ("invalid", "neg", "error", "erroneous", "exception")):
            return "invalid_input"
        if "regress" in low:
            return "regression"
        return "normal"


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


# ---------------------------------------------------------------------------
# Phase 3: Secure Docker Test Execution, Debugging, Fix Verification & Learning
# ---------------------------------------------------------------------------

VerificationStatus = Literal[
    "Unverified",
    "Verified for Tested Behaviour",
    "Partially Verified",
    "Regression Detected",
    "Verification Failed",
    "Blocked",
]


class RunnerStatusResponse(BaseModel):
    """Docker CLI, engine, and isolated runner image readiness."""

    docker_available: bool
    image_ready: bool
    runner_image: str
    docker_version: Optional[str] = None
    os_type: Optional[str] = None
    security_profile: dict[str, str | int | bool] = Field(default_factory=dict)
    unsupported_dependency_policy: str
    error: Optional[str] = None


class TestRunRequest(BaseModel):
    """Permission-controlled request to run selected tests inside Docker."""

    selected_test_ids: list[str] = Field(default_factory=list)
    include_existing_tests: bool = True
    permission_granted: bool = False


class TestCaseResultResponse(BaseModel):
    """Individual test outcome parsed from JUnit XML."""

    id: str
    test_name: str
    file_path: str
    test_origin: Literal["developer", "ai_generated"] = "developer"
    status: Literal["passed", "failed", "skipped", "error"]
    duration_ms: int
    failure_message: Optional[str] = None
    traceback: Optional[str] = None


class FileCoverageItem(BaseModel):
    """Per-file measured coverage lines excluding test files."""

    file_path: str
    covered_lines: list[int] = Field(default_factory=list)
    missing_lines: list[int] = Field(default_factory=list)
    num_statements: int = 0
    covered_count: int = 0
    coverage_percentage: Optional[float] = None


class CoverageReportResponse(BaseModel):
    """Measured source code coverage report parsed from coverage.json."""

    available: bool
    total_percentage: Optional[float] = None
    total_statements: int = 0
    covered_statements: int = 0
    files: list[FileCoverageItem] = Field(default_factory=list)
    note: Optional[str] = None


class TestRunResponse(BaseModel):
    """Persisted Docker test execution and coverage summary."""

    id: str
    project_id: str
    status: str
    runner_type: str = "docker"
    selected_test_ids: list[str] = Field(default_factory=list)
    include_existing_tests: bool = True
    total_tests: int = 0
    passed: int = 0
    failed: int = 0
    skipped: int = 0
    errors: int = 0
    coverage_percentage: Optional[float] = None
    coverage_report: Optional[CoverageReportResponse] = None
    exit_code: Optional[int] = None
    duration_ms: int = 0
    stdout_excerpt: Optional[str] = None
    stderr_excerpt: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None
    results: list[TestCaseResultResponse] = Field(default_factory=list)


class DebugRunRequest(BaseModel):
    """Consent-controlled request to debug runtime test failures with Groq."""

    source_sharing_consent: bool = False
    test_result_id: Optional[str] = None


class AIAnalyzeRequest(BaseModel):
    """Consent-controlled request to execute external Groq AI code analysis."""

    source_sharing_consent: bool = False


class GroqDebugProposalItem(BaseModel):
    """Strict structured JSON schema validated against Groq runtime debugging output."""

    test_name: str = Field(..., min_length=1)
    target_file: str = Field(..., min_length=1)
    category: Optional[str] = None
    root_cause: str = Field(..., min_length=5)
    linked_finding_summary: Optional[str] = None
    assumptions: list[str] = Field(default_factory=list)
    correction_strategy: str = Field(..., min_length=5)
    original_lines: list[str] = Field(default_factory=list)
    replacement_lines: list[str] = Field(..., min_length=1)


class GroqDebugPayload(BaseModel):
    """Top-level structured JSON response expected from Groq failure debugging."""

    summary: str = Field(..., min_length=5)
    proposals: list[GroqDebugProposalItem] = Field(..., min_length=1)


class DebugProposalResponse(BaseModel):
    """Validated debugging explanation and unified diff ready for user review."""

    test_name: str
    target_file: str
    category: Optional[str] = None
    defect_title: Optional[str] = None
    severity: Optional[SeverityLevel] = None
    line_number: Optional[int] = None
    root_cause: str
    linked_finding_summary: Optional[str] = None
    assumptions: list[str] = Field(default_factory=list)
    correction_strategy: str
    original_snippet: str
    replacement_snippet: str
    unified_diff: str
    patch_syntax_valid: bool
    patch_validation_error: Optional[str] = None


class DebugAnalysisResponse(BaseModel):
    """Persisted Groq runtime failure debugging report for a test run."""

    id: str
    test_run_id: str
    project_id: str
    model_used: str
    summary_text: str
    proposals: list[DebugProposalResponse] = Field(default_factory=list)
    created_at: datetime


class FixVerificationRequest(BaseModel):
    """Explicitly approved request to verify a proposed patch in a temporary sandbox."""

    approval_granted: bool = False
    baseline_run_id: str = Field(..., min_length=1)
    target_file: str = Field(..., min_length=1)
    original_snippet: str = Field(..., min_length=1)
    replacement_snippet: str = Field(..., min_length=1)
    finding_id: Optional[str] = None
    bug_category: str = "Logic Bug"
    root_cause: Optional[str] = None
    correction_strategy: Optional[str] = None
    save_to_learning_memory: bool = True


class FixVerificationResponse(BaseModel):
    """Before-and-after sandbox verification comparison and source integrity check."""

    id: str
    project_id: str
    finding_id: Optional[str] = None
    target_file: str
    baseline_run_id: str
    corrected_run_id: Optional[str] = None
    proposed_diff: str
    verification_status: VerificationStatus
    source_integrity_verified: bool
    baseline_passed: int = 0
    baseline_failed: int = 0
    baseline_coverage: Optional[float] = None
    corrected_passed: int = 0
    corrected_failed: int = 0
    corrected_coverage: Optional[float] = None
    coverage_delta: Optional[float] = None
    newly_passing_tests: list[str] = Field(default_factory=list)
    unchanged_passing_tests: list[str] = Field(default_factory=list)
    still_failing_tests: list[str] = Field(default_factory=list)
    regressed_tests: list[str] = Field(default_factory=list)
    decision_reason: Optional[str] = None
    learning_pattern_id: Optional[str] = None
    notes: list[str] = Field(default_factory=list)
    created_at: datetime


class LearningPatternResponse(BaseModel):
    """Persistent verified bug pattern stored for TF-IDF similarity retrieval."""

    id: str
    language: str
    category: str
    pattern: str
    root_cause: str
    fingerprint: str
    correction_strategy: str
    verification_id: Optional[str] = None
    baseline_failed_tests: int = 0
    corrected_failed_tests: int = 0
    verification_status: str
    user_feedback: Optional[str] = None
    status: str
    retrieval_count: int = 0
    created_at: datetime
    updated_at: datetime


class RetrievedPatternInfo(BaseModel):
    """Advisory pattern retrieved during AI analysis via TF-IDF cosine similarity."""

    id: str
    category: str
    pattern: str
    correction_strategy: str
    similarity_score: float


class LearningStatsResponse(BaseModel):
    """Measured self-learning memory statistics (no fabricated accuracy percentages)."""

    total_verified_patterns: int
    rejected_correction_count: int
    total_pattern_reuses: int
    patterns_retrieved_in_latest_analysis: int
    similarity_threshold: float
    retrieval_method: str = "TF-IDF cosine similarity (scikit-learn)"
    threshold_justification: str = (
        "Threshold 0.12 filters low-relevance lexical noise while matching snake_case-expanded "
        "short defect pattern text against broader multi-file module queries."
    )


class LearningFeedbackRequest(BaseModel):
    """User feedback on a stored learning pattern."""

    feedback: Literal["accepted", "rejected"]


# ---------------------------------------------------------------------------
# Phase 4: Consolidated Final Quality Report Schemas
# ---------------------------------------------------------------------------


class ReportProjectOverview(BaseModel):
    project_id: str
    project_name: str
    source_type: str
    source_url: Optional[str] = None
    status: str
    created_at: datetime
    analysis_date: Optional[datetime] = None
    language: str = "Python"
    analyzed_files: int = 0
    total_lines: int = 0
    code_lines: int = 0
    functions_count: int = 0
    classes_count: int = 0
    dependency_counts: dict[str, int] = Field(default_factory=dict)
    dependencies: list[DependencyItem] = Field(default_factory=list)


class ReportStaticSection(BaseModel):
    available: bool
    analysis_run_id: Optional[str] = None
    total_findings: int = 0
    tool_counts: dict[str, int] = Field(default_factory=dict)
    severity_distribution: dict[str, int] = Field(default_factory=dict)
    category_distribution: dict[str, int] = Field(default_factory=dict)
    findings: list[FindingResponse] = Field(default_factory=list)


class ReportAISection(BaseModel):
    available: bool
    ai_analysis_id: Optional[str] = None
    model_used: Optional[str] = None
    fallback_used: bool = False
    summary_text: Optional[str] = None
    total_findings: int = 0
    logical_defects_count: int = 0
    security_weaknesses_count: int = 0
    other_findings_count: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    latency_ms: int = 0
    findings: list[AIFindingResponse] = Field(default_factory=list)


class ReportMaintainabilitySection(BaseModel):
    available: bool
    measured_metrics: Optional[MeasuredMetrics] = None
    heuristic_metrics: Optional[HeuristicMetrics] = None
    maintainability_findings: list[FindingResponse] = Field(default_factory=list)
    note: str = (
        "Measured metrics count AST entities directly; heuristic metrics use documented thresholds. "
        "No arbitrary composite quality score is fabricated."
    )


class ReportTestingSection(BaseModel):
    available: bool
    test_run_id: Optional[str] = None
    status: Optional[str] = None
    existing_test_cases_count: int = 0
    ai_generated_suites_count: int = 0
    ai_generated_test_cases_count: int = 0
    executed_total: int = 0
    passed: int = 0
    failed: int = 0
    skipped: int = 0
    errors: int = 0
    duration_ms: int = 0
    results: list[TestCaseResultResponse] = Field(default_factory=list)


class ReportFixVerificationSection(BaseModel):
    available: bool
    verification_id: Optional[str] = None
    target_file: Optional[str] = None
    verification_status: Optional[str] = None
    baseline_run_id: Optional[str] = None
    corrected_run_id: Optional[str] = None
    unified_diff: Optional[str] = None
    baseline_passed: int = 0
    baseline_failed: int = 0
    corrected_passed: int = 0
    corrected_failed: int = 0
    newly_passing_tests: list[str] = Field(default_factory=list)
    remaining_failing_tests: list[str] = Field(default_factory=list)
    regressed_tests: list[str] = Field(default_factory=list)
    baseline_coverage: Optional[float] = None
    corrected_coverage: Optional[float] = None
    coverage_delta: Optional[float] = None
    source_integrity_verified: Optional[bool] = None


class ReportSelfLearningSection(BaseModel):
    total_verified_patterns: int = 0
    rejected_correction_count: int = 0
    total_pattern_reuses: int = 0
    patterns_retrieved_in_latest_ai_run: int = 0
    retrieved_patterns: list[RetrievedPatternInfo] = Field(default_factory=list)
    stored_patterns: list[LearningPatternResponse] = Field(default_factory=list)
    explanation: str = (
        "Persistent feedback-based TF-IDF cosine similarity retrieval over verified bug patterns. "
        "Groq LLM model weights are never retrained."
    )


class ReportSecuritySection(BaseModel):
    docker_isolation_controls: dict[str, str | int | bool] = Field(default_factory=dict)
    execution_permission_enforced: bool = True
    external_ai_consent_required: bool = True
    secret_redaction_enabled: bool = True
    original_source_integrity: str
    unsupported_dependency_policy: str
    security_limitations: list[str] = Field(default_factory=list)


class ReportConclusionSection(BaseModel):
    major_identified_defects: list[str] = Field(default_factory=list)
    verified_corrections: list[str] = Field(default_factory=list)
    remaining_unresolved_defects: list[str] = Field(default_factory=list)
    recommended_next_actions: list[str] = Field(default_factory=list)
    known_limitations: list[str] = Field(default_factory=list)
    evidence_based_summary: str


class ConsolidatedQualityReportResponse(BaseModel):
    """Evidence-backed quality report assembled exclusively from persisted SQLite records."""

    report_generated_at: datetime
    project_overview: ReportProjectOverview
    finding_overlap_note: str
    static_analysis: ReportStaticSection
    ai_analysis: ReportAISection
    maintainability: ReportMaintainabilitySection
    automated_testing: ReportTestingSection
    coverage: CoverageReportResponse
    fix_verification: ReportFixVerificationSection
    self_learning: ReportSelfLearningSection
    security_and_integrity: ReportSecuritySection
    final_conclusion: ReportConclusionSection
