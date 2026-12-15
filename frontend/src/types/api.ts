export type SeverityLevel = "Critical" | "High" | "Medium" | "Low" | "Info";

export type FindingCategory =
  | "Syntax"
  | "Security"
  | "Static Analysis"
  | "Duplication"
  | "Maintainability";

export type DetectedByTool = "AST" | "Ruff" | "Bandit" | "Quality Engine";

export interface Project {
  id: string;
  name: string;
  source_type: "zip" | "github" | "demo" | string;
  source_url: string | null;
  status: string;
  created_at: string;
  static_findings_count?: number;
  ai_findings_count?: number;
  latest_test_passed?: number | null;
  latest_test_total?: number | null;
  latest_coverage_percentage?: number | null;
  latest_verification_status?: string | null;
  last_analyzed_at?: string | null;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  extension?: string | null;
  size_bytes?: number | null;
  children: FileTreeNode[];
}

export interface ProjectFilesResponse {
  project_id: string;
  total_files: number;
  python_files: number;
  tree: FileTreeNode[];
}

export interface SourceFileResponse {
  project_id: string;
  file_path: string;
  language: string;
  line_count: number;
  content: string;
}

export interface Finding {
  id: string;
  file_path: string;
  line_number: number;
  end_line: number | null;
  category: FindingCategory;
  severity: SeverityLevel;
  rule_id: string;
  title: string;
  description: string;
  recommendation: string;
  detected_by: DetectedByTool;
  status: string;
}

export interface FindingsListResponse {
  project_id: string;
  analysis_run_id: string | null;
  total_findings: number;
  findings: Finding[];
}

export interface DependencyItem {
  name: string;
  category: "stdlib" | "external" | "internal" | "declared";
  source: string;
  spec: string | null;
}

export interface ParsedSymbol {
  name: string;
  kind: "function" | "async_function" | "class";
  file_path: string;
  line_number: number;
  end_line: number | null;
  args: string[];
  is_placeholder: boolean;
  estimated_complexity: number | null;
  max_nesting_depth: number | null;
}

export interface MeasuredMetrics {
  total_python_files: number;
  parsed_successfully: number;
  syntax_error_files: number;
  total_lines: number;
  code_lines: number;
  blank_or_comment_lines: number;
  total_functions: number;
  total_classes: number;
}

export interface HeuristicMetrics {
  long_functions_count: number;
  deeply_nested_functions_count: number;
  high_complexity_functions_count: number;
  duplicate_function_groups_count: number;
  incomplete_placeholder_functions_count: number;
  thresholds: Record<string, number>;
}

export interface AnalysisLogEntry {
  timestamp: string;
  stage: string;
  level: "info" | "warning" | "error";
  message: string;
}

export interface AnalysisSummary {
  project_id: string;
  analysis_run_id: string | null;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  severity_counts: Record<string, number>;
  category_counts: Record<string, number>;
  tool_counts: Record<string, number>;
  measured_metrics: MeasuredMetrics;
  heuristic_metrics: HeuristicMetrics;
  dependencies: DependencyItem[];
  symbols: ParsedSymbol[];
  logs: AnalysisLogEntry[];
  notes: string[];
}

export interface AnalyzeRunResponse {
  project_id: string;
  analysis_run_id: string;
  status: string;
  summary: AnalysisSummary;
  findings: Finding[];
}

export type AIFindingIssueType =
  | "Logic Bug"
  | "Edge Case"
  | "Validation Gap"
  | "Security Risk"
  | "Static Defect"
  | "Maintainability";

export type ConfidenceLevel = "High" | "Medium" | "Low";

export interface AIStatusResponse {
  configured: boolean;
  connected: boolean;
  primary_model: string;
  fallback_model: string;
  available_models: string[];
  error: string | null;
}

export interface AIFinding {
  id: string;
  file_path: string;
  line_number: number;
  end_line: number | null;
  linked_finding_id: string | null;
  issue_type: AIFindingIssueType;
  severity: SeverityLevel;
  title: string;
  root_cause: string;
  impact: string;
  fix_suggestion: string;
  suggested_patch: string | null;
  confidence: ConfidenceLevel;
  status: string;
}

export interface AIAnalysisRunResponse {
  ai_analysis_id: string | null;
  project_id: string;
  status: string;
  model_used: string | null;
  fallback_used: boolean;
  summary_text: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  latency_ms: number;
  files_analyzed: number;
  retrieved_patterns?: RetrievedPatternInfo[];
  created_at: string | null;
  completed_at: string | null;
  findings: AIFinding[];
}

export interface GeneratedTestCase {
  name: string;
  target_function: string;
  scenario: string;
  expected_behavior: string;
  test_type?: "normal" | "boundary" | "invalid_input" | "regression";
  needs_review?: boolean;
  behavior_note?: string | null;
}

export interface GeneratedTest {
  id: string;
  project_id: string;
  target_file: string;
  test_file_name: string;
  framework: string;
  model_used: string;
  test_code: string;
  test_cases: GeneratedTestCase[];
  syntax_valid: boolean;
  syntax_error: string | null;
  created_at: string;
}

export interface GeneratedTestsListResponse {
  project_id: string;
  total_tests: number;
  tests: GeneratedTest[];
}

export type VerificationStatus =
  | "Unverified"
  | "Verified for Tested Behaviour"
  | "Partially Verified"
  | "Regression Detected"
  | "Verification Failed"
  | "Blocked";

export interface RetrievedPatternInfo {
  id: string;
  category: string;
  pattern: string;
  correction_strategy: string;
  similarity_score: number;
}

export interface RunnerStatusResponse {
  docker_available: boolean;
  image_ready: boolean;
  runner_image: string;
  docker_version: string | null;
  os_type: string | null;
  security_profile: Record<string, string | number | boolean>;
  unsupported_dependency_policy: string;
  error: string | null;
}

export interface TestCaseResult {
  id: string;
  test_name: string;
  file_path: string;
  test_origin?: "developer" | "ai_generated";
  status: "passed" | "failed" | "skipped" | "error";
  duration_ms: number;
  failure_message: string | null;
  traceback: string | null;
}

export interface FileCoverageItem {
  file_path: string;
  covered_lines: number[];
  missing_lines: number[];
  num_statements: number;
  covered_count: number;
  coverage_percentage: number | null;
}

export interface CoverageReport {
  available: boolean;
  total_percentage: number | null;
  total_statements: number;
  covered_statements: number;
  files: FileCoverageItem[];
  note: string | null;
}

export interface TestRunResponse {
  id: string;
  project_id: string;
  status: string;
  runner_type: string;
  selected_test_ids: string[];
  include_existing_tests: boolean;
  total_tests: number;
  passed: number;
  failed: number;
  skipped: number;
  errors: number;
  coverage_percentage: number | null;
  coverage_report: CoverageReport | null;
  exit_code: number | null;
  duration_ms: number;
  stdout_excerpt: string | null;
  stderr_excerpt: string | null;
  started_at: string;
  completed_at: string | null;
  results: TestCaseResult[];
}

export interface DebugProposal {
  test_name: string;
  target_file: string;
  category?: string | null;
  defect_title?: string | null;
  severity?: SeverityLevel | null;
  line_number?: number | null;
  root_cause: string;
  linked_finding_summary: string | null;
  assumptions: string[];
  correction_strategy: string;
  original_snippet: string;
  replacement_snippet: string;
  unified_diff: string;
  patch_syntax_valid: boolean;
  patch_validation_error: string | null;
}

export interface DebugAnalysisResponse {
  id: string;
  test_run_id: string;
  project_id: string;
  model_used: string;
  summary_text: string;
  proposals: DebugProposal[];
  created_at: string;
}

export interface FixVerificationResponse {
  id: string;
  project_id: string;
  finding_id: string | null;
  target_file: string;
  baseline_run_id: string;
  corrected_run_id: string | null;
  proposed_diff: string;
  verification_status: VerificationStatus;
  source_integrity_verified: boolean;
  baseline_passed: number;
  baseline_failed: number;
  baseline_coverage: number | null;
  corrected_passed: number;
  corrected_failed: number;
  corrected_coverage: number | null;
  coverage_delta: number | null;
  newly_passing_tests: string[];
  unchanged_passing_tests?: string[];
  still_failing_tests?: string[];
  regressed_tests: string[];
  decision_reason?: string | null;
  learning_pattern_id: string | null;
  notes: string[];
  created_at: string;
}

export interface LearningPattern {
  id: string;
  language: string;
  category: string;
  pattern: string;
  root_cause: string;
  fingerprint: string;
  correction_strategy: string;
  verification_id: string | null;
  baseline_failed_tests: number;
  corrected_failed_tests: number;
  verification_status: string;
  user_feedback: string | null;
  status: string;
  retrieval_count: number;
  created_at: string;
  updated_at: string;
}

export interface LearningStats {
  total_verified_patterns: number;
  rejected_correction_count: number;
  total_pattern_reuses: number;
  patterns_retrieved_in_latest_analysis: number;
  similarity_threshold: number;
  retrieval_method: string;
  threshold_justification?: string;
}

export interface ConsolidatedQualityReport {
  report_generated_at: string;
  project_overview: {
    project_id: string;
    project_name: string;
    source_type: string;
    source_url: string | null;
    status: string;
    created_at: string;
    analysis_date: string | null;
    language: string;
    analyzed_files: number;
    total_lines: number;
    code_lines: number;
    functions_count: number;
    classes_count: number;
    dependency_counts: Record<string, number>;
    dependencies: DependencyItem[];
  };
  finding_overlap_note: string;
  static_analysis: {
    available: boolean;
    analysis_run_id: string | null;
    total_findings: number;
    tool_counts: Record<string, number>;
    severity_distribution: Record<string, number>;
    category_distribution: Record<string, number>;
    findings: Finding[];
  };
  ai_analysis: {
    available: boolean;
    ai_analysis_id: string | null;
    model_used: string | null;
    fallback_used: boolean;
    summary_text: string | null;
    total_findings: number;
    logical_defects_count: number;
    security_weaknesses_count: number;
    other_findings_count: number;
    prompt_tokens: number;
    completion_tokens: number;
    latency_ms: number;
    findings: AIFinding[];
  };
  maintainability: {
    available: boolean;
    measured_metrics: MeasuredMetrics | null;
    heuristic_metrics: HeuristicMetrics | null;
    maintainability_findings: Finding[];
    note: string;
  };
  automated_testing: {
    available: boolean;
    test_run_id: string | null;
    status: string | null;
    existing_test_cases_count: number;
    ai_generated_suites_count: number;
    ai_generated_test_cases_count: number;
    executed_total: number;
    passed: number;
    failed: number;
    skipped: number;
    errors: number;
    duration_ms: number;
    results: TestCaseResult[];
  };
  coverage: CoverageReport;
  fix_verification: {
    available: boolean;
    verification_id: string | null;
    target_file: string | null;
    verification_status: string | null;
    baseline_run_id: string | null;
    corrected_run_id: string | null;
    unified_diff: string | null;
    baseline_passed: number;
    baseline_failed: number;
    corrected_passed: number;
    corrected_failed: number;
    newly_passing_tests: string[];
    remaining_failing_tests: string[];
    regressed_tests: string[];
    baseline_coverage: number | null;
    corrected_coverage: number | null;
    coverage_delta: number | null;
    source_integrity_verified: boolean | null;
  };
  self_learning: {
    total_verified_patterns: number;
    rejected_correction_count: number;
    total_pattern_reuses: number;
    patterns_retrieved_in_latest_ai_run: number;
    retrieved_patterns: RetrievedPatternInfo[];
    stored_patterns: LearningPattern[];
    explanation: string;
  };
  security_and_integrity: {
    docker_isolation_controls: Record<string, string | number | boolean>;
    execution_permission_enforced: boolean;
    external_ai_consent_required: boolean;
    secret_redaction_enabled: boolean;
    original_source_integrity: string;
    unsupported_dependency_policy: string;
    security_limitations: string[];
  };
  final_conclusion: {
    major_identified_defects: string[];
    verified_corrections: string[];
    remaining_unresolved_defects: string[];
    recommended_next_actions: string[];
    known_limitations: string[];
    evidence_based_summary: string;
  };
}
