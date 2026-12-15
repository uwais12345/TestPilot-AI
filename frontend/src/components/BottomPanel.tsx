import { useState } from "react";
import {
  Activity,
  BarChart3,
  Brain,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  Play,
  Printer,
  RefreshCw,
  ShieldCheck,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Wand2,
  XCircle,
} from "lucide-react";
import type {
  AnalysisSummary,
  ConsolidatedQualityReport,
  DebugAnalysisResponse,
  DebugProposal,
  FixVerificationResponse,
  GeneratedTest,
  LearningPattern,
  LearningStats,
  RunnerStatusResponse,
  TestRunResponse,
} from "../types/api";

interface BottomPanelProps {
  summary: AnalysisSummary | null;
  generatedTests: GeneratedTest[];
  selectedFilePath: string | null;
  isGeneratingTests: boolean;
  hasActiveProject: boolean;
  onGenerateTests: (targetFile?: string | null) => void;
  // Phase 3 props
  runnerStatus: RunnerStatusResponse | null;
  testRuns: TestRunResponse[];
  activeTestRun: TestRunResponse | null;
  onSelectTestRun: (run: TestRunResponse) => void;
  onOpenRunTestsModal: () => void;
  debugAnalysis: DebugAnalysisResponse | null;
  isDebugging: boolean;
  onDebugTestRun: (runId: string, consent: boolean) => void;
  fixVerification: FixVerificationResponse | null;
  isVerifyingFix: boolean;
  onVerifyFix: (proposal: DebugProposal, approvalGranted: boolean) => void;
  learningPatterns: LearningPattern[];
  learningStats: LearningStats | null;
  onLearningFeedback: (patternId: string, feedback: "accepted" | "rejected") => void;
  // Phase 4 props
  activeProjectId: string | null;
  qualityReport: ConsolidatedQualityReport | null;
  isLoadingReport: boolean;
  onRefreshReport: () => void;
  onExportReport: (format: "markdown" | "json") => void;
}

type TabKey = "quality" | "summary" | "logs" | "tests" | "runner" | "learning" | "report";

export function BottomPanel({
  summary,
  generatedTests,
  selectedFilePath,
  isGeneratingTests,
  hasActiveProject,
  onGenerateTests,
  runnerStatus,
  testRuns,
  activeTestRun,
  onSelectTestRun,
  onOpenRunTestsModal,
  debugAnalysis,
  isDebugging,
  onDebugTestRun,
  fixVerification,
  isVerifyingFix,
  onVerifyFix,
  learningPatterns,
  learningStats,
  onLearningFeedback,
  activeProjectId,
  qualityReport,
  isLoadingReport,
  onRefreshReport,
  onExportReport,
}: BottomPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("runner");
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [copiedTestId, setCopiedTestId] = useState<string | null>(null);
  const [debugConsent, setDebugConsent] = useState(false);
  const [patchApprovalByTest, setPatchApprovalByTest] = useState<Record<string, boolean>>({});
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);

  const logs = summary?.logs ?? [];
  const measured = summary?.measured_metrics;
  const heuristic = summary?.heuristic_metrics;

  const activeGeneratedTest =
    generatedTests.find((t) => t.id === selectedTestId) ?? generatedTests[0] ?? null;
  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTestId(id);
      setTimeout(() => setCopiedTestId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      className={`shrink-0 border-t border-charcoal-700 bg-charcoal-900 transition-all ${
        collapsed ? "h-9" : "h-72"
      } flex flex-col`}
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-charcoal-800 px-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab("runner");
              setCollapsed(false);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "runner"
                ? "bg-charcoal-800 text-emerald-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            Pytest Runner &amp; Coverage ({testRuns.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("learning");
              setCollapsed(false);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "learning"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            Self-Learning ({learningStats?.total_verified_patterns ?? learningPatterns.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("report");
              setCollapsed(false);
              if (activeProjectId) onRefreshReport();
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "report"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Quality Report
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("tests");
              setCollapsed(false);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "tests"
                ? "bg-charcoal-800 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Generated Pytests ({generatedTests.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("quality");
              setCollapsed(false);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "quality"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Code Quality Metrics
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("summary");
              setCollapsed(false);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "summary"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Static Summary
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("logs");
              setCollapsed(false);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "logs"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Logs ({logs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="rounded p-1 text-slate-400 hover:bg-charcoal-800 hover:text-slate-200"
          aria-label={collapsed ? "Expand bottom panel" : "Collapse bottom panel"}
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="flex-1 overflow-y-auto p-3 text-xs">
          {activeTab === "report" ? (
            !hasActiveProject ? (
              <div className="flex h-full items-center justify-center text-slate-500">
                Select or import a project to view and export its consolidated quality report.
              </div>
            ) : isLoadingReport && !qualityReport ? (
              <div className="flex h-full items-center justify-center text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-400" />
                Assembling consolidated quality report from SQLite...
              </div>
            ) : !qualityReport ? (
              <div className="flex h-full items-center justify-center text-slate-500">
                Click Refresh Report to load persisted metrics.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-charcoal-700 bg-charcoal-950/70 px-3 py-2">
                  <div>
                    <span className="font-semibold text-slate-100">
                      {qualityReport.project_overview.project_name}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-400">
                      {qualityReport.project_overview.analyzed_files} Python files ·{" "}
                      {qualityReport.project_overview.code_lines} code LOC
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onRefreshReport}
                      disabled={isLoadingReport}
                      className="flex items-center gap-1 rounded border border-charcoal-600 bg-charcoal-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-charcoal-700"
                    >
                      <RefreshCw className={`h-3 w-3 ${isLoadingReport ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportReport("markdown")}
                      className="flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                    >
                      <Download className="h-3 w-3" />
                      Export Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportReport("json")}
                      className="flex items-center gap-1 rounded border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                    >
                      <Download className="h-3 w-3" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex items-center gap-1 rounded border border-charcoal-600 bg-charcoal-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-charcoal-700"
                    >
                      <Printer className="h-3 w-3" />
                      Print PDF
                    </button>
                  </div>
                </div>

                <p className="rounded border border-indigo-500/25 bg-indigo-500/5 px-3 py-1.5 text-[11px] text-indigo-200">
                  {qualityReport.finding_overlap_note}
                </p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                  <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5">
                    <div className="text-[10.5px] uppercase text-slate-400">Static Analysis</div>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                      {qualityReport.static_analysis.available
                        ? `${qualityReport.static_analysis.total_findings} findings`
                        : "Not run"}
                    </div>
                    <div className="mt-1 text-[10.5px] text-slate-500">
                      C:{qualityReport.static_analysis.severity_distribution.Critical ?? 0} · H:
                      {qualityReport.static_analysis.severity_distribution.High ?? 0} · M:
                      {qualityReport.static_analysis.severity_distribution.Medium ?? 0} · L:
                      {qualityReport.static_analysis.severity_distribution.Low ?? 0}
                    </div>
                  </div>
                  <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5">
                    <div className="text-[10.5px] uppercase text-slate-400">AI Reasoning</div>
                    <div className="mt-1 font-mono text-base font-semibold text-indigo-300">
                      {qualityReport.ai_analysis.available
                        ? `${qualityReport.ai_analysis.total_findings} findings`
                        : "Not run"}
                    </div>
                    <div className="mt-1 text-[10.5px] text-slate-500">
                      {qualityReport.ai_analysis.model_used || "Groq not executed"}
                    </div>
                  </div>
                  <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5">
                    <div className="text-[10.5px] uppercase text-slate-400">Docker Test Execution</div>
                    <div className="mt-1 font-mono text-base font-semibold text-emerald-300">
                      {qualityReport.automated_testing.available
                        ? `${qualityReport.automated_testing.passed}/${qualityReport.automated_testing.executed_total} passed`
                        : "Not run"}
                    </div>
                    <div className="mt-1 text-[10.5px] text-slate-500">
                      Coverage:{" "}
                      {qualityReport.coverage.available
                        ? `${qualityReport.coverage.total_percentage}%`
                        : "Unavailable"}
                    </div>
                  </div>
                  <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5">
                    <div className="text-[10.5px] uppercase text-slate-400">Fix &amp; Learning</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                      {qualityReport.fix_verification.available
                        ? qualityReport.fix_verification.verification_status
                        : "No verification run"}
                    </div>
                    <div className="mt-1 text-[10.5px] text-slate-500">
                      Patterns: {qualityReport.self_learning.total_verified_patterns} verified ·{" "}
                      {qualityReport.self_learning.patterns_retrieved_in_latest_ai_run} retrieved
                    </div>
                  </div>
                </div>

                {qualityReport.fix_verification.available && (
                  <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px]">
                    <span className="font-semibold text-emerald-200">
                      Before/After Correction ({qualityReport.fix_verification.target_file}):{" "}
                    </span>
                    <span className="text-slate-200">
                      {qualityReport.fix_verification.baseline_passed} passed /{" "}
                      {qualityReport.fix_verification.baseline_failed} failed &rarr;{" "}
                      {qualityReport.fix_verification.corrected_passed} passed /{" "}
                      {qualityReport.fix_verification.corrected_failed} failed | Newly passing:{" "}
                      {qualityReport.fix_verification.newly_passing_tests.join(", ") || "None"} |
                      Source unchanged:{" "}
                      {String(qualityReport.fix_verification.source_integrity_verified)}
                    </span>
                  </div>
                )}

                <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5 text-[11px] text-slate-300">
                  <span className="font-semibold text-slate-400">Evidence Summary: </span>
                  {qualityReport.final_conclusion.evidence_based_summary}
                </div>
              </div>
            )
          ) : activeTab === "runner" ? (
            !hasActiveProject ? (
              <div className="flex h-full items-center justify-center text-slate-500">
                Import a project to run tests in an isolated Docker sandbox with measured coverage.
              </div>
            ) : !activeTestRun ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <p className="text-slate-400">
                  {dockerReady
                    ? "No Docker test executions yet. Explicit user permission is required before running tests."
                    : `Docker runner unavailable: ${runnerStatus?.error || "Docker not reachable"}`}
                </p>
                <button
                  type="button"
                  disabled={!dockerReady}
                  onClick={onOpenRunTestsModal}
                  className="flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Select &amp; Run Tests in Docker
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Summary header */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-charcoal-700 bg-charcoal-950/70 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select Test Run"
                      value={activeTestRun.id}
                      onChange={(e) => {
                        const match = testRuns.find((r) => r.id === e.target.value);
                        if (match) onSelectTestRun(match);
                      }}
                      className="rounded border border-charcoal-700 bg-charcoal-850 px-2 py-1 font-mono text-[11px] text-slate-200"
                    >
                      {testRuns.map((r) => (
                        <option key={r.id} value={r.id}>
                          Run {r.id.slice(0, 8)} ({r.status} · {r.passed}/{r.total_tests} passed)
                        </option>
                      ))}
                    </select>
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      Passed: {activeTestRun.passed}
                    </span>
                    <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                      Failed: {activeTestRun.failed}
                    </span>
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                      Errors: {activeTestRun.errors} · Skipped: {activeTestRun.skipped}
                    </span>
                    <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-200">
                      Coverage:{" "}
                      {activeTestRun.coverage_percentage !== null
                        ? `${activeTestRun.coverage_percentage}%`
                        : "Unavailable"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {activeTestRun.duration_ms}ms · exit={activeTestRun.exit_code ?? "N/A"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!dockerReady}
                      onClick={onOpenRunTestsModal}
                      className="rounded border border-charcoal-600 bg-charcoal-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-charcoal-700 disabled:opacity-50"
                    >
                      New Run
                    </button>
                  </div>
                </div>

                {/* Test Results + Coverage split */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5">
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Test Outcomes ({activeTestRun.results.length})
                    </h4>
                    <div className="max-h-40 space-y-1.5 overflow-y-auto">
                      {activeTestRun.results.map((r) => {
                        const isBad = r.status === "failed" || r.status === "error";
                        const expanded = expandedTraceId === r.id;
                        return (
                          <div
                            key={r.id}
                            className="rounded border border-charcoal-800 bg-charcoal-900/80 px-2.5 py-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-[11px] text-slate-100">
                                {r.test_name}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                  r.status === "passed"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : isBad
                                      ? "bg-rose-500/15 text-rose-300"
                                      : "bg-slate-600/20 text-slate-400"
                                }`}
                              >
                                {r.status}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-slate-500">
                              <span className="truncate font-mono">{r.file_path}</span>
                              {r.traceback && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedTraceId(expanded ? null : r.id)}
                                  className="text-indigo-300 hover:text-indigo-200"
                                >
                                  {expanded ? "Hide Trace" : "Show Trace"}
                                </button>
                              )}
                            </div>
                            {r.failure_message && (
                              <p className="mt-1 text-[11px] text-rose-300">{r.failure_message}</p>
                            )}
                            {expanded && r.traceback && (
                              <pre className="mt-1 max-h-28 overflow-auto rounded bg-charcoal-950 p-2 font-mono text-[10.5px] text-rose-200">
                                {r.traceback}
                              </pre>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-2.5">
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Measured Source Coverage (Tests Excluded)
                    </h4>
                    {!activeTestRun.coverage_report?.available ? (
                      <p className="text-[11px] text-slate-500">
                        {activeTestRun.coverage_report?.note || "Coverage unavailable."}
                      </p>
                    ) : (
                      <div className="max-h-40 space-y-1.5 overflow-y-auto">
                        {activeTestRun.coverage_report.files.map((fc) => (
                          <div
                            key={fc.file_path}
                            className="rounded border border-charcoal-800 bg-charcoal-900/80 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-slate-200">{fc.file_path}</span>
                              <span className="font-mono font-semibold text-indigo-300">
                                {fc.coverage_percentage}% ({fc.covered_count}/{fc.num_statements})
                              </span>
                            </div>
                            {fc.missing_lines.length > 0 && (
                              <p className="mt-0.5 truncate font-mono text-[10.5px] text-amber-300/90">
                                Missing lines: {fc.missing_lines.join(", ")}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* AI Debug Failure & Sandbox Fix Verification */}
                {(activeTestRun.failed > 0 || activeTestRun.errors > 0) && (
                  <div className="rounded border border-indigo-500/30 bg-indigo-500/5 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bug className="h-4 w-4 text-indigo-400" />
                        <span className="font-semibold text-indigo-200">
                          Intelligent Failure Debugging &amp; Sandbox Fix Verification
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={debugConsent}
                            onChange={(e) => setDebugConsent(e.target.checked)}
                            className="accent-indigo-500"
                          />
                          Consent to share source &amp; failure traces with Groq
                        </label>
                        <button
                          type="button"
                          disabled={!debugConsent || isDebugging}
                          onClick={() => onDebugTestRun(activeTestRun.id, debugConsent)}
                          className="flex items-center gap-1.5 rounded bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isDebugging && <Loader2 className="h-3 w-3 animate-spin" />}
                          AI Debug Failure
                        </button>
                      </div>
                    </div>

                    {debugAnalysis && (
                      <div className="space-y-2 pt-1">
                        <p className="text-[11.5px] text-slate-300">
                          <span className="font-mono text-indigo-300">[{debugAnalysis.model_used}]</span>{" "}
                          {debugAnalysis.summary_text}
                        </p>
                        {debugAnalysis.proposals.map((prop, idx) => {
                          const key = `${prop.test_name}-${idx}`;
                          const approved = Boolean(patchApprovalByTest[key]);
                          return (
                            <div
                              key={key}
                              className="rounded border border-charcoal-700 bg-charcoal-950/90 p-2.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[11px] font-semibold text-slate-100">
                                  {prop.test_name} &rarr; {prop.target_file}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    prop.patch_syntax_valid
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-rose-500/15 text-rose-300"
                                  }`}
                                >
                                  {prop.patch_syntax_valid ? "Patch Syntax Valid" : "Patch Invalid"}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300">
                                <span className="font-semibold text-slate-400">Root Cause: </span>
                                {prop.root_cause}
                              </p>
                              {prop.assumptions.length > 0 && (
                                <p className="text-[10.5px] text-slate-400">
                                  Assumptions: {prop.assumptions.join("; ")}
                                </p>
                              )}
                              <pre className="max-h-36 overflow-auto rounded border border-charcoal-800 bg-charcoal-900 p-2 font-mono text-[10.5px] text-emerald-300">
                                {prop.unified_diff}
                              </pre>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <label className="flex items-center gap-1.5 text-[11px] text-amber-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={approved}
                                    onChange={(e) =>
                                      setPatchApprovalByTest((prev) => ({
                                        ...prev,
                                        [key]: e.target.checked,
                                      }))
                                    }
                                    className="accent-emerald-500"
                                  />
                                  Approve temporary patch in isolated sandbox copy (original workspace untouched)
                                </label>
                                <button
                                  type="button"
                                  disabled={!approved || !prop.patch_syntax_valid || isVerifyingFix}
                                  onClick={() => onVerifyFix(prop, approved)}
                                  className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {isVerifyingFix && <Loader2 className="h-3 w-3 animate-spin" />}
                                  Verify Fix in Sandbox
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {fixVerification && (
                      <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-semibold text-emerald-200">
                            <ShieldCheck className="h-4 w-4" />
                            Sandbox Verification: {fixVerification.verification_status}
                          </span>
                          <span className="rounded bg-charcoal-900 px-2 py-0.5 text-[10.5px] text-emerald-300">
                            Source Integrity:{" "}
                            {fixVerification.source_integrity_verified ? "Unchanged (Verified)" : "Mismatch!"}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                          <div>
                            Baseline: {fixVerification.baseline_passed} passed / {fixVerification.baseline_failed} failed
                          </div>
                          <div>
                            Corrected: {fixVerification.corrected_passed} passed / {fixVerification.corrected_failed} failed
                          </div>
                          <div>
                            Coverage: {fixVerification.baseline_coverage ?? "N/A"}% &rarr; {fixVerification.corrected_coverage ?? "N/A"}%
                          </div>
                          <div>
                            Newly Passing: {fixVerification.newly_passing_tests.length} | Regressions: {fixVerification.regressed_tests.length}
                          </div>
                        </div>
                        {fixVerification.learning_pattern_id && (
                          <p className="text-[10.5px] text-indigo-200">
                            Saved verified pattern `{fixVerification.learning_pattern_id.slice(0, 8)}` to persistent self-learning memory.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : activeTab === "learning" ? (
            <div className="space-y-3">
              {learningStats && (
                <div className="grid grid-cols-2 gap-2 rounded border border-charcoal-700 bg-charcoal-950/60 p-3 sm:grid-cols-5">
                  <div>
                    <div className="text-[10.5px] text-slate-500">Verified Patterns</div>
                    <div className="font-mono text-sm font-semibold text-emerald-300">
                      {learningStats.total_verified_patterns}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500">Retrieved Latest AI</div>
                    <div className="font-mono text-sm font-semibold text-indigo-300">
                      {learningStats.patterns_retrieved_in_latest_analysis}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500">Total Pattern Reuses</div>
                    <div className="font-mono text-sm font-semibold text-slate-100">
                      {learningStats.total_pattern_reuses}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500">Rejected Patterns</div>
                    <div className="font-mono text-sm font-semibold text-rose-300">
                      {learningStats.rejected_correction_count}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500">TF-IDF Threshold</div>
                    <div className="font-mono text-sm font-semibold text-slate-200">
                      {learningStats.similarity_threshold}
                    </div>
                  </div>
                </div>
              )}

              {learningPatterns.length === 0 ? (
                <p className="py-6 text-center text-slate-500">
                  No verified bug patterns stored yet. Verify a proposed fix in the Docker sandbox to populate self-learning memory.
                </p>
              ) : (
                <div className="space-y-2">
                  {learningPatterns.map((pat) => (
                    <div
                      key={pat.id}
                      className="rounded border border-charcoal-700 bg-charcoal-950/70 p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                            {pat.category}
                          </span>
                          <span className="font-mono text-[10.5px] text-slate-400">
                            {pat.verification_status} · reuses={pat.retrieval_count} · failed {pat.baseline_failed_tests}&rarr;{pat.corrected_failed_tests}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10.5px] text-slate-500">
                            Status: {pat.user_feedback || pat.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => onLearningFeedback(pat.id, "accepted")}
                            title="Accept pattern"
                            className="rounded border border-emerald-500/30 bg-emerald-500/10 p-1 text-emerald-300 hover:bg-emerald-500/20"
                          >
                            <ThumbsUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onLearningFeedback(pat.id, "rejected")}
                            title="Reject pattern (excludes from future retrieval)"
                            className="rounded border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
                          >
                            <ThumbsDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-200">{pat.pattern}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Strategy: {pat.correction_strategy}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === "tests" ? (
            !hasActiveProject ? (
              <div className="flex h-full items-center justify-center text-slate-500">
                Import a project to generate AST-validated Pytest suites with Groq AI.
              </div>
            ) : generatedTests.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <p className="text-slate-400">
                  No AI-generated Pytest suites yet. Tests are AST-validated and stored safely in SQLite.
                </p>
                <div className="flex items-center gap-2">
                  {selectedFilePath && selectedFilePath.endsWith(".py") && (
                    <button
                      type="button"
                      disabled={isGeneratingTests}
                      onClick={() => onGenerateTests(selectedFilePath)}
                      className="flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      {isGeneratingTests ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      Generate for {selectedFilePath}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isGeneratingTests}
                    onClick={() => onGenerateTests(null)}
                    className="flex items-center gap-1.5 rounded bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {isGeneratingTests ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    Generate All Core Pytests
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-3">
                <div className="flex flex-col gap-1.5 overflow-y-auto pr-1">
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Suites ({generatedTests.length})
                    </span>
                    {selectedFilePath && selectedFilePath.endsWith(".py") && (
                      <button
                        type="button"
                        disabled={isGeneratingTests}
                        onClick={() => onGenerateTests(selectedFilePath)}
                        className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        + {selectedFilePath}
                      </button>
                    )}
                  </div>
                  {generatedTests.map((t) => {
                    const active = activeGeneratedTest?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTestId(t.id)}
                        className={`rounded border px-2.5 py-2 text-left transition ${
                          active
                            ? "border-indigo-500/60 bg-indigo-500/15"
                            : "border-charcoal-700 bg-charcoal-950/60 hover:border-charcoal-600"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11.5px] font-semibold text-slate-100">
                            {t.test_file_name}
                          </span>
                          {t.syntax_valid ? (
                            <span className="flex items-center gap-0.5 text-[10px] text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> AST OK
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] text-rose-300">
                              <XCircle className="h-3 w-3" /> Syntax Err
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10.5px] text-slate-400">
                          <span className="truncate">Target: {t.target_file}</span>
                          <span>{t.test_cases.length} cases</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeGeneratedTest && (
                  <div className="flex flex-col overflow-hidden rounded border border-charcoal-700 bg-charcoal-950 lg:col-span-2">
                    <div className="flex items-center justify-between border-b border-charcoal-800 px-3 py-1.5 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-emerald-300">
                          {activeGeneratedTest.test_file_name}
                        </span>
                        <span className="text-slate-500">
                          model: {activeGeneratedTest.model_used}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyCode(activeGeneratedTest.id, activeGeneratedTest.test_code)
                        }
                        className="flex items-center gap-1 rounded bg-charcoal-800 px-2 py-0.5 text-indigo-300 hover:bg-charcoal-700"
                      >
                        {copiedTestId === activeGeneratedTest.id ? (
                          <>
                            <Check className="h-3 w-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy Pytest
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="flex-1 overflow-auto p-3 font-mono text-[11.5px] leading-5 text-slate-200">
                      {activeGeneratedTest.test_code}
                    </pre>
                  </div>
                )}
              </div>
            )
          ) : !summary || summary.status === "not_analyzed" ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              Run static analysis on the active project to view logs, summary counts, and quality metrics.
            </div>
          ) : activeTab === "logs" ? (
            <div className="space-y-1 font-mono text-[11.5px]">
              {logs.map((entry, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="shrink-0 text-slate-600">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                  <span className="w-16 shrink-0 uppercase text-indigo-400">[{entry.stage}]</span>
                  <span
                    className={
                      entry.level === "error"
                        ? "text-rose-300"
                        : entry.level === "warning"
                          ? "text-amber-300"
                          : "text-slate-300"
                    }
                  >
                    {entry.message}
                  </span>
                </div>
              ))}
            </div>
          ) : activeTab === "summary" ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  By Severity
                </h4>
                <div className="mt-2 space-y-1">
                  {Object.entries(summary.severity_counts).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-xs">
                      <span className="text-slate-300">{k}</span>
                      <span className="font-mono font-semibold text-slate-100">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  By Category
                </h4>
                <div className="mt-2 space-y-1">
                  {Object.entries(summary.category_counts).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-xs">
                      <span className="text-slate-300">{k}</span>
                      <span className="font-mono font-semibold text-slate-100">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  By Analyzer Tool
                </h4>
                <div className="mt-2 space-y-1">
                  {Object.entries(summary.tool_counts).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-xs">
                      <span className="text-slate-300">{k}</span>
                      <span className="font-mono font-semibold text-slate-100">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {measured && (
                <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Measured Metrics (Exact AST Counts)
                  </h4>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
                    <div>
                      <div className="text-slate-500">Python Files</div>
                      <div className="font-mono text-sm font-semibold text-slate-100">
                        {measured.total_python_files}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Code Lines</div>
                      <div className="font-mono text-sm font-semibold text-slate-100">
                        {measured.code_lines}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Functions</div>
                      <div className="font-mono text-sm font-semibold text-slate-100">
                        {measured.total_functions}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Classes</div>
                      <div className="font-mono text-sm font-semibold text-slate-100">
                        {measured.total_classes}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Total LOC: {measured.total_lines} · Blank/Comment: {measured.blank_or_comment_lines} · Syntax Error Files: {measured.syntax_error_files}
                  </p>
                </div>
              )}

              {heuristic && (
                <div className="rounded border border-charcoal-700 bg-charcoal-950/60 p-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                      Heuristic Estimates (Documented Thresholds)
                    </h4>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-5">
                    <div>
                      <div className="text-slate-500">Duplicates</div>
                      <div className="font-mono text-sm font-semibold text-amber-300">
                        {heuristic.duplicate_function_groups_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Complex</div>
                      <div className="font-mono text-sm font-semibold text-amber-300">
                        {heuristic.high_complexity_functions_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Deep Nesting</div>
                      <div className="font-mono text-sm font-semibold text-amber-300">
                        {heuristic.deeply_nested_functions_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Long Funcs</div>
                      <div className="font-mono text-sm font-semibold text-slate-200">
                        {heuristic.long_functions_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Placeholders</div>
                      <div className="font-mono text-sm font-semibold text-slate-200">
                        {heuristic.incomplete_placeholder_functions_count}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Thresholds: complexity &ge; {heuristic.thresholds.high_cyclomatic_complexity}, nesting &ge; {heuristic.thresholds.deep_nesting_depth}, lines &gt; {heuristic.thresholds.long_function_lines}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
