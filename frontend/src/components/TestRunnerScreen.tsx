import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  FlaskConical,
  Loader2,
  Play,
  Search,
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
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "passed" | "failed" | "skipped" | "error">("all");

  const filteredResults = useMemo(() => {
    const items = activeTestRun?.results ?? [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q && !r.test_name.toLowerCase().includes(q) && !r.file_path.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeTestRun, searchQuery, statusFilter]);

  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#FAF8F5] p-8 text-sm text-[#686868]">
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
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[22px] font-semibold text-[#242424]">Test Runner</h1>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  dockerReady
                    ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                }`}
              >
                {dockerReady ? `Docker Ready (${runnerStatus?.runner_image})` : "Docker Unavailable"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#686868]">
              Isolated ephemeral Linux execution (--network none, 512 MB RAM, 1 CPU, read-only source).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGeneratingTests}
              onClick={() => onGenerateTests(null)}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
            >
              {isGeneratingTests ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5 text-[#A34E2C]" />
              )}
              Generate Pytest Suite
            </button>
            <button
              type="button"
              disabled={!dockerReady || isRunningTests}
              onClick={onOpenExecutionModal}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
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
          <div className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B42318]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Docker Runner Unavailable</p>
              <p className="mt-0.5">{runnerStatus.error}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <h2 className="text-[15px] font-semibold text-[#242424]">
              Existing Developer Tests ({existingTestFunctions.length} symbols)
            </h2>
            <div className="mt-3 max-h-44 overflow-y-auto space-y-1.5">
              {existingTestFunctions.length === 0 ? (
                <p className="text-xs text-[#686868]">
                  Run static analysis to inventory repository test files.
                </p>
              ) : (
                existingTestFunctions.map((fn, i) => (
                  <div
                    key={`${fn.file_path}-${fn.name}-${i}`}
                    className="flex items-center justify-between rounded border border-[#E4DED7] bg-[#FAF8F5] px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-mono font-medium text-[#242424]">{fn.name}</span>
                    <span className="font-mono text-[11px] text-[#686868]">
                      {fn.file_path}:{fn.line_number}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <h2 className="text-[15px] font-semibold text-[#242424]">
              AI-Generated Pytest Suites ({generatedTests.length})
            </h2>
            <div className="mt-3 max-h-44 overflow-y-auto space-y-2">
              {generatedTests.length === 0 ? (
                <p className="text-xs text-[#686868]">
                  No AI-generated Pytest suites yet.
                </p>
              ) : (
                generatedTests.map((suite) => (
                  <div
                    key={suite.id}
                    className="flex items-center justify-between gap-2 rounded border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-mono font-semibold text-[#242424]">
                          {suite.test_file_name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            suite.syntax_valid
                              ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                              : "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                          }`}
                        >
                          {suite.syntax_valid ? "AST Valid" : "Syntax Error"}
                        </span>
                        {suite.test_cases.some((c) => c.needs_review) && (
                          <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#A66B12]">
                            Needs Review
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#686868]">
                        Target: {suite.target_file} · {suite.test_cases.length} cases · Model:{" "}
                        {suite.model_used}
                      </p>
                      {suite.syntax_error && (
                        <p className="mt-0.5 text-[10.5px] text-[#A66B12]">{suite.syntax_error}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyCode(suite.id, suite.test_code)}
                      className="flex shrink-0 items-center gap-1 rounded border border-[#E4DED7] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#242424] hover:bg-[#F4F1ED]"
                    >
                      {copiedId === suite.id ? (
                        <Check className="h-3 w-3 text-[#237A45]" />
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

        <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DED7] pb-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[#242424]">
                Execution Results &amp; Coverage
              </h2>
              <p className="text-xs text-[#686868]">
                Actual JUnit XML and Coverage.py outputs persisted per Docker run.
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
                className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#242424]"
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
            <div className="py-8 text-center text-xs text-[#686868]">
              No Docker test execution runs recorded yet for <strong>{project.name}</strong>.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 text-xs">
                <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="text-[#686868]">Total</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#242424]">
                    {activeTestRun.total_tests}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-3 text-[#237A45]">
                  <div>Passed</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.passed}</div>
                </div>
                <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[#B42318]">
                  <div>Failed</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.failed}</div>
                </div>
                <div className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[#A66B12]">
                  <div>Skipped</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.skipped}</div>
                </div>
                <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[#B42318]">
                  <div>Errors</div>
                  <div className="mt-0.5 font-mono text-lg font-bold">{activeTestRun.errors}</div>
                </div>
                <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="text-[#686868]">Line Coverage</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#A34E2C]">
                    {activeTestRun.coverage_percentage !== null
                      ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                      : "N/A"}
                  </div>
                </div>
              </div>

              {failedTests.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="h-4 w-4 text-[#A34E2C]" />
                    <span className="font-medium text-[#242424]">
                      {failedTests.length} failing test case(s) eligible for Groq root-cause debugging.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[#242424]">
                      <input
                        type="checkbox"
                        checked={debugConsent}
                        onChange={(e) => setDebugConsent(e.target.checked)}
                        className="accent-[#A34E2C]"
                      />
                      Consent to send redacted traceback &amp; source to Groq
                    </label>
                    <button
                      type="button"
                      disabled={!debugConsent || isDebugging}
                      onClick={() => onDebugTestRun(activeTestRun.id, debugConsent)}
                      className="flex items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-3.5 py-1.5 font-semibold text-white hover:bg-[#8D4023] disabled:opacity-50"
                    >
                      {isDebugging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {isDebugging ? "Debugging Batches..." : "AI Debug Failure"}
                    </button>
                    {debugAnalysis && (
                      <button
                        type="button"
                        onClick={onNavigateFixVerification}
                        className="rounded-[6px] border border-[#A34E2C] bg-white px-3 py-1.5 font-semibold text-[#A34E2C] hover:bg-[#FAF8F5]"
                      >
                        Review Proposals →
                      </button>
                    )}
                  </div>
                  {isDebugging && (
                    <div className="w-full rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11.5px] text-[#A66B12]">
                      Processing failed tests in compact context batches with automatic Retry-After backoff under Groq 8,000 TPM limits. Previous results remain preserved.
                    </div>
                  )}
                </div>
              )}

              {/* Test Search + Status Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#686868]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter tests by name or file..."
                    aria-label="Filter test results"
                    className="w-64 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] py-1.5 pl-8 pr-3 text-xs text-[#242424] focus:border-[#A34E2C] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1 text-xs">
                  {(["all", "passed", "failed", "skipped", "error"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-[6px] border px-2.5 py-1 text-[11px] font-semibold capitalize ${
                        statusFilter === st
                          ? "border-[#A34E2C] bg-[#A34E2C] text-white"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#686868] hover:bg-[#F4F1ED]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[#E4DED7] rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5]">
                {filteredResults.map((res) => {
                  const hasTrace = Boolean(res.failure_message || res.traceback);
                  const open = expandedTraceIds.has(res.id);
                  const isAiGen = res.file_path.replace("\\", "/").startsWith("ai_tests/");
                  return (
                    <div key={res.id} className="px-3.5 py-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {res.status === "passed" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#237A45]" />
                          ) : res.status === "skipped" ? (
                            <SkipForward className="h-4 w-4 shrink-0 text-[#A66B12]" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-[#B42318]" />
                          )}
                          <span className="truncate font-mono font-semibold text-[#242424]">
                            {res.test_name}
                          </span>
                          <span className="rounded border border-[#E4DED7] bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-medium text-[#686868]">
                            {isAiGen ? "AI-Generated" : "Developer Test"}
                          </span>
                          <span className="font-mono text-[11px] text-[#686868]">
                            {res.file_path}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[11px] text-[#686868]">
                            {res.duration_ms} ms
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold uppercase ${
                              res.status === "passed"
                                ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                                : res.status === "skipped"
                                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#A66B12]"
                                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                            }`}
                          >
                            {res.status}
                          </span>
                          {hasTrace && (
                            <button
                              type="button"
                              onClick={() => toggleTrace(res.id)}
                              className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#A34E2C] hover:bg-[#F4F1ED]"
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
                        <div className="mt-2 space-y-1.5 rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5 font-mono text-[11px] text-[#242424]">
                          {res.failure_message && (
                            <div className="font-semibold text-[#B42318]">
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

              {activeTestRun.coverage_report?.available && (
                <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#242424]">
                    <Activity className="h-4 w-4 text-[#A34E2C]" />
                    Source Code Coverage ({activeTestRun.coverage_report.covered_statements}/
                    {activeTestRun.coverage_report.total_statements} statements)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E4DED7] text-[#686868]">
                        <tr>
                          <th className="py-1.5 pr-3">File</th>
                          <th className="py-1.5 pr-3">Statements</th>
                          <th className="py-1.5 pr-3">Coverage %</th>
                          <th className="py-1.5">Missing Lines</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4DED7]">
                        {activeTestRun.coverage_report.files.map((fc) => (
                          <tr key={fc.file_path}>
                            <td className="py-1.5 pr-3 font-mono text-[#242424]">{fc.file_path}</td>
                            <td className="py-1.5 pr-3 font-mono text-[#686868]">
                              {fc.covered_count}/{fc.num_statements}
                            </td>
                            <td className="py-1.5 pr-3 font-mono font-semibold text-[#A34E2C]">
                              {fc.coverage_percentage !== null
                                ? `${fc.coverage_percentage.toFixed(1)}%`
                                : "N/A"}
                            </td>
                            <td className="py-1.5 font-mono text-[11px] text-[#B42318]">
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
