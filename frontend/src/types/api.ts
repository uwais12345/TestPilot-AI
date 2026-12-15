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
  created_at: string | null;
  completed_at: string | null;
  findings: AIFinding[];
}

export interface GeneratedTestCase {
  name: string;
  target_function: string;
  scenario: string;
  expected_behavior: string;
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
