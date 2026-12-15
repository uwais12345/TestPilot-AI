import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Container,
  Copy,
  FlaskConical,
  Loader2,
  Play,
  SkipForward,
  XCircle,
} from "lucide-react";
import type {
  AnalysisSummary,
  DebugAnalysisResponse,
  GeneratedTest,
  Project,
  RunnerStatusResponse,
  TestRunResponse,
} from "../types/api";

interface TestRunnerScreenProps {
  project: Project | null;
  summary: AnalysisSummary | null;
  generatedTests: GeneratedTest[];
  runnerStatus: RunnerStatusResponse | null;
  testRuns: TestRunResponse[];
  activeTestRun: TestRunResponse | null;
  isGeneratingTests: boolean;
  isRunningTests: boolean;
  isDebugging: boolean;
  debugAnalysis: DebugAnalysisResponse | null;
  onGenerateTests: (targetFile?: string | null) => void;
  onOpenExecutionModal: () => void;
  onSelectTestRun: (run: TestRunResponse) => void;
  onDebugTestRun: (runId: string, consent: boolean) => void;
  onNavigateFixVerification: () => void;
}

export function TestRunnerScreen({
  project,
  summary,
  generatedTests,
  runnerStatus,
  testRuns,
  activeTestRun,
  isGeneratingTests,
  isRunningTests,
  isDebugging,
  debugAnalysis,
  onGenerateTests,
  onOpenExecutionModal,
  onSelectTestRun,
  onDebugTestRun,
  onNavigateFixVerification,
}: TestRunnerScreenProps) {
  const [expandedTraceIds, setExpandedTraceIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [debugConsent, setDebugConsent] = useState(false);

  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#FFF1E8] p-8 text-sm text-[#756159]">
        Import or load a project to generate and run Pytest suites inside Docker.
      </div>
    );
  }

  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);
  const existingTestFunctions =
    summary?.symbols.filter(
      (s) => s.file_path.startsWith("tests/") || s.file_path.includes("/tests/")
    ) ?? [];
  const failedTests = (activeTestRun?.results ?? []).filter(
    (r) => r.status === "failed" || r.status === "error"
  );

  const toggleTrace = (id: string) => {
    setExpandedTraceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header + Execution Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
          <div>
            <div className="flex items-center gap-2">
              <Container className="h-5 w-5 text-[#BF5428]" />
              <h1 className="text-[20px] font-semibold text-[#2A1A14]">
                Isolated Docker Test Runner
              </h1>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  dockerReady
                    ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                    : "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                }`}
              >
                {dockerReady
                  ? `Docker Ready (${runnerStatus?.runner_image})`
                  : "Docker Unavailable"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#756159]">
              Tests never execute on the host. Execution uses an ephemeral non-root container with{" "}
              <code className="font-mono">--network none</code>, 512 MB RAM, 1 CPU, and read-only
              source mounts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGeneratingTests}
              onClick={() => onGenerateTests(null)}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3.5 py-2 text-xs font-semibold text-[#2A1A14] hover:bg-[#FCE8DB] disabled:opacity-50"
            >
              {isGeneratingTests ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5 text-[#BF5428]" />
              )}
              Generate Pytest Suite
            </button>
            <button
              type="button"
              disabled={!dockerReady || isRunningTests}
              onClick={onOpenExecutionModal}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRunningTests ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Run Selected Tests
            </button>
          </div>
        </section>

        {!dockerReady && runnerStatus?.error && (
          <div className="flex items-start gap-2 rounded-[8px] border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-xs text-[#B91C1C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Docker Runner Unavailable</p>
              <p className="mt-0.5">{runnerStatus.error}</p>
            </div>
          </div>
        )}

        {/* Inventory: Developer Tests vs AI-Generated Tests */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card">
            <h2 className="text-[14px] font-semibold text-[#2A1A14]">
              Existing Developer-Written Tests ({existingTestFunctions.length} symbols)
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#756159]">
              Original repository test symbols parsed via AST without host execution.
            </p>
            <div className="mt-3 max-h-44 overflow-y-auto space-y-1.5">
              {existingTestFunctions.length === 0 ? (
                <p className="text-xs text-[#756159]">
                  Run static analysis to inventory repository test files.
                </p>
              ) : (
                existingTestFunctions.map((fn, i) => (
                  <div
                    key={`${fn.file_path}-${fn.name}-${i}`}
                    className="flex items-center justify-between rounded border border-[#F0DDD1] bg-[#FFFCF9] px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-mono font-medium text-[#2A1A14]">{fn.name}</span>
                    <span className="font-mono text-[11px] text-[#756159]">
                      {fn.file_path}:{fn.line_number}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card">
            <h2 className="text-[14px] font-semibold text-[#2A1A14]">
              AI-Generated Pytest Suites ({generatedTests.length})
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#756159]">
              Stored separately from original source code; verified with AST syntax checks.
            </p>
            <div className="mt-3 max-h-44 overflow-y-auto space-y-2">
              {generatedTests.length === 0 ? (
                <p className="text-xs text-[#756159]">
                  No AI-generated Pytest suites yet. Click Generate Pytest Suite above.
                </p>
              ) : (
                generatedTests.map((suite) => (
                  <div
                    key={suite.id}
                    className="flex items-center justify-between gap-2 rounded border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono font-semibold text-[#2A1A14]">
                          {suite.test_file_name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            suite.syntax_valid
                              ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                              : "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                          }`}
                        >
                          {suite.syntax_valid ? "AST Valid" : "Syntax Error"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#756159]">
                        Target: {suite.target_file} · {suite.test_cases.length} cases · Model:{" "}
                        {suite.model_used}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyCode(suite.id, suite.test_code)}
                      className="flex shrink-0 items-center gap-1 rounded border border-[#F0DDD1] bg-[#FFF8F3] px-2 py-1 text-[11px] font-medium text-[#2A1A14] hover:bg-[#FCE8DB]"
                    >
                      {copiedId === suite.id ? (
                        <Check className="h-3 w-3 text-[#166534]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Executed Run Details */}
        <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0DDD1] pb-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#2A1A14]">
                Executed Test Results &amp; Coverage
              </h2>
              <p className="text-xs text-[#756159]">
                Actual JUnit XML and Coverage.py outputs persisted per Docker execution run.
              </p>
            </div>
            {testRuns.length > 0 && (
              <select
                value={activeTestRun?.id ?? ""}
                onChange={(e) => {
                  const found = testRuns.find((r) => r.id === e.target.value);
                  if (found) onSelectTestRun(found);
                }}
                aria-label="Select executed test run"
                className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 text-xs font-medium text-[#2A1A14]"
              >
                {testRuns.map((r) => (
                  <option key={r.id} value={r.id}>
                    {new Date(r.started_at).toLocaleString()} — {r.passed}/{r.total_tests} passed (
                    {r.coverage_percentage !== null
                      ? `${r.coverage_percentage.toFixed(1)}% cov`
                      : "no cov"}
                    )
                  </option>
                ))}
              </select>
            )}
          </div>

          {!activeTestRun ? (
            <div className="py-8 text-center text-xs text-[#756159]">
              No Docker test execution runs recorded yet for <strong>{project.name}</strong>.
            </div>
          ) : (
            <>
              {/* Metrics Row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 text-xs">
                <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="text-[#756159]">Total</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#2A1A14]">
                    {activeTestRun.total_tests}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8] p-3 text-[#166534]">
                  <div>Passed</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.passed}</div>
                </div>
                <div className="rounded-[6px] border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#B91C1C]">
                  <div>Failed</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.failed}</div>
                </div>
                <div className="rounded-[6px] border border-[#FCD34D] bg-[#FEF3C7] p-3 text-[#92400E]">
                  <div>Skipped</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.skipped}</div>
                </div>
                <div className="rounded-[6px] border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#B91C1C]">
                  <div>Errors</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.errors}</div>
                </div>
                <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="text-[#756159]">Line Coverage</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#9A4A2A]">
                    {activeTestRun.coverage_percentage !== null
                      ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                      : "N/A"}
                  </div>
                </div>
              </div>

              {/* AI Failure Debugging Action Bar */}
              {failedTests.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#F0DDD1] bg-[#FFF1E8] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="h-4 w-4 text-[#BF5428]" />
                    <span className="font-medium text-[#2A1A14]">
                      {failedTests.length} failing test case(s) eligible for Groq root-cause
                      debugging and minimal fix proposals.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[#2A1A14]">
                      <input
                        type="checkbox"
                        checked={debugConsent}
                        onChange={(e) => setDebugConsent(e.target.checked)}
                        className="accent-[#BF5428]"
                      />
                      Consent to send redacted traceback &amp; source to Groq
                    </label>
                    <button
                      type="button"
                      disabled={!debugConsent || isDebugging}
                      onClick={() => onDebugTestRun(activeTestRun.id, debugConsent)}
                      className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-3.5 py-1.5 font-semibold text-white hover:bg-[#A94420] disabled:opacity-50"
                    >
                      {isDebugging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {isDebugging ? "Debugging Batches (Rate-Limit Safe)..." : "AI Debug Failure"}
                    </button>
                    {debugAnalysis && (
                      <button
                        type="button"
                        onClick={onNavigateFixVerification}
                        className="rounded-[6px] border border-[#BF5428] bg-white px-3 py-1.5 font-semibold text-[#BF5428] hover:bg-[#FBE2D0]"
                      >
                        Review Proposals →
                      </button>
                    )}
                  </div>
                  {isDebugging && (
                    <div className="w-full rounded-[6px] border border-[#FCD34D] bg-[#FEF3C7] px-3 py-2 text-[11.5px] text-[#92400E]">
                      Processing failed tests in compact context batches with automatic Retry-After backoff if Groq approaches its 8,000 TPM limit. Previous results remain preserved.
                    </div>
                  )}
                </div>
              )}

              {/* Individual Test Case Results */}
              <div className="divide-y divide-[#F0DDD1] rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9]">
                {activeTestRun.results.map((res) => {
                  const hasTrace = Boolean(res.failure_message || res.traceback);
                  const open = expandedTraceIds.has(res.id);
                  return (
                    <div key={res.id} className="px-3.5 py-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {res.status === "passed" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#166534]" />
                          ) : res.status === "skipped" ? (
                            <SkipForward className="h-4 w-4 shrink-0 text-[#92400E]" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-[#B91C1C]" />
                          )}
                          <span className="truncate font-mono font-semibold text-[#2A1A14]">
                            {res.test_name}
                          </span>
                          <span className="font-mono text-[11px] text-[#756159]">
                            {res.file_path}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[11px] text-[#756159]">
                            {res.duration_ms} ms
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold uppercase ${
                              res.status === "passed"
                                ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                                : res.status === "skipped"
                                  ? "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
                                  : "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                            }`}
                          >
                            {res.status}
                          </span>
                          {hasTrace && (
                            <button
                              type="button"
                              onClick={() => toggleTrace(res.id)}
                              className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#9A4A2A] hover:bg-[#FCE8DB]"
                            >
                              {open ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              Traceback
                            </button>
                          )}
                        </div>
                      </div>

                      {open && hasTrace && (
                        <div className="mt-2 space-y-1.5 rounded border border-[#FCA5A5] bg-[#FEE2E2]/40 p-2.5 font-mono text-[11px] text-[#2A1A14]">
                          {res.failure_message && (
                            <div className="font-semibold text-[#B91C1C]">
                              {res.failure_message}
                            </div>
                          )}
                          {res.traceback && (
                            <pre className="max-h-56 overflow-auto whitespace-pre-wrap text-[10.5px]">
                              {res.traceback}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Per-file Coverage */}
              {activeTestRun.coverage_report?.available && (
                <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#2A1A14]">
                    <Activity className="h-4 w-4 text-[#BF5428]" />
                    Source Code Coverage Breakdown ({activeTestRun.coverage_report.covered_statements}/
                    {activeTestRun.coverage_report.total_statements} statements)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#F0DDD1] text-[#756159]">
                        <tr>
                          <th className="py-1.5 pr-3">File</th>
                          <th className="py-1.5 pr-3">Statements</th>
                          <th className="py-1.5 pr-3">Coverage %</th>
                          <th className="py-1.5">Missing Lines</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0DDD1]">
                        {activeTestRun.coverage_report.files.map((fc) => (
                          <tr key={fc.file_path}>
                            <td className="py-1.5 pr-3 font-mono text-[#2A1A14]">{fc.file_path}</td>
                            <td className="py-1.5 pr-3 font-mono text-[#756159]">
                              {fc.covered_count}/{fc.num_statements}
                            </td>
                            <td className="py-1.5 pr-3 font-mono font-semibold text-[#9A4A2A]">
                              {fc.coverage_percentage !== null
                                ? `${fc.coverage_percentage.toFixed(1)}%`
                                : "N/A"}
                            </td>
                            <td className="py-1.5 font-mono text-[11px] text-[#B91C1C]">
                              {fc.missing_lines.length > 0 ? fc.missing_lines.join(", ") : "None"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
