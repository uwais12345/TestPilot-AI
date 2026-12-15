import { useMemo, useState } from "react";
import {
  Activity,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  FlaskConical,
  FolderOpen,
  Info,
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
  TestCaseResult,
  TestRunResponse,
} from "../types/api";
import {
  ActionToolbar,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  PageContainer,
  PageHeader,
  ResponsiveGrid,
  SectionCard,
} from "./layout";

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
  onDebugTestRun: (runId: string, consent: boolean, testResultId?: string | null) => void;
  onNavigateFixVerification: () => void;
  onNavigateOverview: () => void;
}

type RunnerTab = "results" | "coverage" | "suites";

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
  onNavigateOverview,
}: TestRunnerScreenProps) {
  const [activeTab, setActiveTab] = useState<RunnerTab>("results");
  const [expandedTraceIds, setExpandedTraceIds] = useState<Set<string>>(new Set());
  const [selectedSuiteId, setSelectedSuiteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [debugConsent, setDebugConsent] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "passed" | "failed" | "skipped" | "error"
  >("all");

  const generatedFileNames = useMemo(
    () =>
      new Set(
        generatedTests.map((t) => (t.test_file_name.split("/").pop() ?? "").toLowerCase())
      ),
    [generatedTests]
  );

  const generatedCaseNames = useMemo(
    () => new Set(generatedTests.flatMap((t) => t.test_cases.map((c) => c.name))),
    [generatedTests]
  );

  const isAiGeneratedResult = (res: TestCaseResult): boolean => {
    if (res.test_origin === "ai_generated") return true;
    const fp = res.file_path.replace(/\\/g, "/");
    const base = (fp.split("/").pop() ?? "").toLowerCase();
    return (
      fp.startsWith("ai_tests/") ||
      fp.includes("/ai_tests/") ||
      /(?:^|\/)suite_\d+\//.test(fp) ||
      base.endsWith("_ai.py") ||
      fp.includes("generated_tests/") ||
      fp.includes("test_generated_") ||
      generatedFileNames.has(base) ||
      generatedCaseNames.has(res.test_name)
    );
  };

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
      <PageContainer
        header={
          <PageHeader
            title="Automated Tests & Sandbox Execution"
            description="Synthesize contract-aligned Pytest suites and execute them inside isolated Docker containers."
          />
        }
      >
        <EmptyState
          icon={Play}
          title="No project selected"
          description="Import or select a Python project from Overview before generating Pytest suites or executing sandbox tests."
          action={{
            label: "Go to Overview",
            icon: FolderOpen,
            onClick: onNavigateOverview,
          }}
        />
      </PageContainer>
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
  const passRate =
    activeTestRun && activeTestRun.total_tests > 0
      ? Math.round((activeTestRun.passed / activeTestRun.total_tests) * 100)
      : null;

  const activeSuite =
    generatedTests.find((t) => t.id === selectedSuiteId) ?? generatedTests[0] ?? null;

  const toggleTrace = (id: string) => {
    setExpandedTraceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copySuite = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const totalDist = activeTestRun?.total_tests ?? 0;
  const distWidths =
    activeTestRun && totalDist > 0
      ? {
          passed: (activeTestRun.passed / totalDist) * 100,
          failed: (activeTestRun.failed / totalDist) * 100,
          errors: (activeTestRun.errors / totalDist) * 100,
          skipped: (activeTestRun.skipped / totalDist) * 100,
        }
      : null;

  const notices = (
    <>
      {(isGeneratingTests || isRunningTests || isDebugging) && (
        <LoadingState
          variant="cards"
          message={
            isRunningTests
              ? "Executing Pytest and Coverage.py inside isolated Docker container..."
              : isGeneratingTests
                ? "Synthesizing contract-aligned Pytest suites via Groq AI..."
                : "Analyzing test failure tracebacks in compact batches via Groq AI (handles 8,000 TPM rate limits)..."
          }
        />
      )}
      {!dockerReady && (
        <ErrorState
          message={`Docker runner unavailable: ${runnerStatus?.error || "Host execution is permanently blocked for security."}`}
        />
      )}
    </>
  );

  return (
    <PageContainer
      header={
        <PageHeader
          title="Automated Tests & Sandbox Execution"
          badge={
            <span
              className={`rounded-[5px] border px-2 py-0.5 font-mono text-[10.5px] font-medium ${
                dockerReady
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
              }`}
            >
              {dockerReady
                ? `${runnerStatus?.runner_image ?? "testpilot-runner:py312"} · --network none`
                : "Docker Unavailable"}
            </span>
          }
          description={`${existingTestFunctions.length} developer test(s) detected · ${generatedTests.length} AI-generated Pytest module(s) · Ephemeral 512 MB / 1 CPU isolation`}
          actions={
            <>
              <button
                type="button"
                disabled={isGeneratingTests || isRunningTests}
                onClick={() => onGenerateTests(null)}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
              >
                {isGeneratingTests ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FlaskConical className="h-3.5 w-3.5 text-[#B84A24]" />
                )}
                {isGeneratingTests ? "Generating..." : "Generate Pytest"}
              </button>
              <button
                type="button"
                disabled={!dockerReady || isRunningTests}
                onClick={onOpenExecutionModal}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
              >
                {isRunningTests ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                {isRunningTests ? "Executing..." : "Run in Docker"}
              </button>
            </>
          }
        />
      }
      notices={notices}
    >
      {/* Pass Rate & Measured Coverage Strip */}
      <SectionCard
        flush
        footer={
          <div className="flex items-start gap-2 text-[11px] text-[#5C5852]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B84A24]" />
            <span>
              <strong>Coverage vs. Correctness:</strong> Line coverage reports which source lines ran during testing; high coverage does not guarantee assertions verify intended behavior or cover edge-case bugs.
            </span>
          </div>
        }
      >
        <ResponsiveGrid cols={4} divided>
          <MetricCard
            label="Test Pass Rate"
            value={passRate !== null ? `${passRate}%` : "Not executed"}
            supporting={
              activeTestRun ? `${activeTestRun.passed}/${activeTestRun.total_tests} passed` : undefined
            }
          />
          <MetricCard
            label="Failed / Errored"
            value={activeTestRun ? activeTestRun.failed + activeTestRun.errors : "—"}
            tone={
              activeTestRun && activeTestRun.failed + activeTestRun.errors > 0
                ? "danger"
                : "default"
            }
            supporting={
              activeTestRun && activeTestRun.skipped > 0
                ? `${activeTestRun.skipped} skipped`
                : undefined
            }
          />
          <MetricCard
            label="Line Coverage"
            value={
              activeTestRun && activeTestRun.coverage_percentage !== null
                ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                : "Unavailable"
            }
            tone="accent"
            supporting={
              activeTestRun?.coverage_report
                ? `${activeTestRun.coverage_report.covered_statements}/${activeTestRun.coverage_report.total_statements} lines`
                : undefined
            }
          />
          <MetricCard
            label="Execution Time"
            value={activeTestRun ? `${(activeTestRun.duration_ms / 1000).toFixed(2)}s` : "—"}
            supporting={activeTestRun ? `exit ${activeTestRun.exit_code ?? "?"}` : undefined}
          />
        </ResponsiveGrid>
      </SectionCard>

      {/* Compact Pass/Fail Distribution Bar (only when real test results exist) */}
      {activeTestRun && distWidths && (
        <SectionCard>
          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#181715]">
                Execution Outcome Distribution ({activeTestRun.total_tests} tests)
              </span>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                  <span className="h-2 w-2 rounded-full bg-[#15803D]" />
                  Passed: {activeTestRun.passed}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#B42318]">
                  <span className="h-2 w-2 rounded-full bg-[#B42318]" />
                  Failed: {activeTestRun.failed}
                </span>
                {activeTestRun.errors > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[#B54708]">
                    <span className="h-2 w-2 rounded-full bg-[#B54708]" />
                    Errors: {activeTestRun.errors}
                  </span>
                )}
                {activeTestRun.skipped > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[#857F77]">
                    <span className="h-2 w-2 rounded-full bg-[#D6D1C9]" />
                    Skipped: {activeTestRun.skipped}
                  </span>
                )}
              </div>
            </div>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE7]"
              aria-label="Test outcome distribution bar"
            >
              {distWidths.passed > 0 && (
                <div className="h-full bg-[#15803D]" style={{ width: `${distWidths.passed}%` }} />
              )}
              {distWidths.failed > 0 && (
                <div className="h-full bg-[#B42318]" style={{ width: `${distWidths.failed}%` }} />
              )}
              {distWidths.errors > 0 && (
                <div className="h-full bg-[#B54708]" style={{ width: `${distWidths.errors}%` }} />
              )}
              {distWidths.skipped > 0 && (
                <div className="h-full bg-[#C7C1B9]" style={{ width: `${distWidths.skipped}%` }} />
              )}
            </div>
          </div>
        </SectionCard>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2DC]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: "results", label: `Check Results (${activeTestRun?.results.length ?? 0})` },
              {
                id: "coverage",
                label: `Coverage (${activeTestRun?.coverage_report?.files.length ?? 0})`,
              },
              { id: "suites", label: `Generated Suites (${generatedTests.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] shrink-0 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === t.id
                  ? "border-[#B84A24] text-[#181715]"
                  : "border-transparent text-[#5C5852] hover:text-[#181715]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {testRuns.length > 0 && (
          <select
            value={activeTestRun?.id ?? ""}
            onChange={(e) => {
              const found = testRuns.find((r) => r.id === e.target.value);
              if (found) onSelectTestRun(found);
            }}
            aria-label="Select historical test run"
            className="mb-1.5 min-h-[34px] rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-2.5 font-mono text-[11px] text-[#181715]"
          >
            {testRuns.map((run, idx) => (
              <option key={run.id} value={run.id}>
                Run #{testRuns.length - idx} ({run.passed}/{run.total_tests} passed ·{" "}
                {new Date(run.started_at).toLocaleTimeString()})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* TAB 1: CHECK RESULTS */}
      {activeTab === "results" && (
        <div className="space-y-4">
          {!activeTestRun ? (
            <EmptyState
              compact
              icon={Play}
              title="No sandbox test run recorded yet"
              description="Grant explicit Docker execution permission to run developer tests and AI-generated suites inside a network-disabled container."
              action={{
                label: "Run in Docker",
                icon: Play,
                disabled: !dockerReady || isRunningTests,
                onClick: onOpenExecutionModal,
              }}
              secondaryAction={{
                label: generatedTests.length > 0 ? "View Generated Suites" : "Generate Pytest Suites",
                onClick: () =>
                  generatedTests.length > 0 ? setActiveTab("suites") : onGenerateTests(null),
              }}
            />
          ) : (
            <>
              {failedTests.length > 0 && (
                <SectionCard>
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between text-xs">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="font-semibold text-[#181715]">
                        {failedTests.length} failing test case{failedTests.length > 1 ? "s" : ""} ready for AI debugging
                      </div>
                      <label className="flex cursor-pointer items-start gap-2 text-[11.5px] leading-relaxed text-[#5C5852]">
                        <input
                          type="checkbox"
                          checked={debugConsent}
                          onChange={(e) => setDebugConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#B84A24]"
                        />
                        <span>
                          I consent to sending failing test names, tracebacks, and redacted source snippets to Groq AI for root-cause debugging.
                        </span>
                      </label>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {debugAnalysis && debugAnalysis.proposals.length > 0 && (
                        <button
                          type="button"
                          onClick={onNavigateFixVerification}
                          className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-1.5 text-xs font-medium text-[#15803D] hover:bg-[#DCFCE7]"
                        >
                          Review {debugAnalysis.proposals.length} Proposal(s)
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!debugConsent || isDebugging}
                        onClick={() => onDebugTestRun(activeTestRun.id, debugConsent, null)}
                        className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isDebugging ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BrainCircuit className="h-3.5 w-3.5" />
                        )}
                        AI Debug Failures
                      </button>
                    </div>
                  </div>
                </SectionCard>
              )}

              <ActionToolbar
                searchValue={searchQuery}
                onSearchChange={setSearchQuery}
                searchPlaceholder="Search test cases or modules..."
                searchAriaLabel="Search test results"
                rightSlot={
                  <div className="flex flex-wrap gap-1 text-[11px]">
                    {(["all", "failed", "passed", "skipped", "error"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`min-h-[36px] sm:min-h-[32px] rounded-[5px] border px-2.5 py-1 capitalize font-medium ${
                          statusFilter === st
                            ? "border-[#B84A24] bg-[#B84A24] text-white"
                            : "border-[#E6E2DC] bg-[#FAF9F7] text-[#5C5852] hover:text-[#181715]"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                }
              />

              <SectionCard flush>
                {filteredResults.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#857F77]">
                    No test results match your active search or status filter.
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFECE7]">
                    {filteredResults.map((res) => {
                      const isFailed = res.status === "failed" || res.status === "error";
                      const expanded = expandedTraceIds.has(res.id);
                      const isAiGen = isAiGeneratedResult(res);

                      return (
                        <div key={res.id} className="px-4 py-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                (res.failure_message || res.traceback) && toggleTrace(res.id)
                              }
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              {res.status === "passed" ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                              ) : isFailed ? (
                                <XCircle className="h-4 w-4 shrink-0 text-[#B42318]" />
                              ) : (
                                <SkipForward className="h-4 w-4 shrink-0 text-[#857F77]" />
                              )}
                              <div className="min-w-0">
                                <div className="truncate font-mono font-medium text-[#181715]">
                                  {res.test_name}
                                </div>
                                <div className="truncate font-mono text-[11px] text-[#857F77]">
                                  {res.file_path}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                  isAiGen
                                    ? "border-[#F4D0C2] bg-[#FDF3EF] text-[#B84A24]"
                                    : "border-[#E6E2DC] bg-[#FAF9F7] text-[#5C5852]"
                                }`}
                              >
                                {isAiGen ? "AI Generated" : "Developer"}
                              </span>
                              <span className="font-mono text-[11px] text-[#857F77]">
                                {res.duration_ms}ms
                              </span>
                              {(res.failure_message || res.traceback) && (
                                <button
                                  type="button"
                                  onClick={() => toggleTrace(res.id)}
                                  aria-label={expanded ? "Hide failure details" : "Show failure details"}
                                  className="flex min-h-[34px] min-w-[34px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center rounded border border-[#E6E2DC] text-[#5C5852] hover:bg-[#FAF9F7]"
                                >
                                  {expanded ? (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {res.failure_message && !expanded && (
                            <div className="mt-1.5 truncate font-mono text-[11px] text-[#B42318] pl-6">
                              {res.failure_message}
                            </div>
                          )}

                          {expanded && (res.failure_message || res.traceback) && (
                            <div className="mt-2.5 space-y-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2]/70 p-3">
                              {res.failure_message && (
                                <div className="font-mono text-[11px] font-medium text-[#B42318] break-words">
                                  {res.failure_message}
                                </div>
                              )}
                              {res.traceback && (
                                <pre className="max-h-56 overflow-auto rounded border border-[#FECDCA] bg-[#FFFFFF] p-2.5 font-mono text-[11px] text-[#181715]">
                                  {res.traceback}
                                </pre>
                              )}
                              {isFailed && (
                                <button
                                  type="button"
                                  disabled={!debugConsent || isDebugging}
                                  onClick={() =>
                                    onDebugTestRun(activeTestRun.id, debugConsent, res.id)
                                  }
                                  title={
                                    debugConsent
                                      ? "Debug this failing test with Groq"
                                      : "Check consent above to debug with Groq"
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                                >
                                  <BrainCircuit className="h-3.5 w-3.5" />
                                  Debug This Failure
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </SectionCard>
            </>
          )}
        </div>
      )}

      {/* TAB 2: COVERAGE */}
      {activeTab === "coverage" &&
        (!activeTestRun?.coverage_report || activeTestRun.coverage_report.files.length === 0 ? (
          <EmptyState
            compact
            icon={Activity}
            title="Coverage report unavailable"
            description="Run Pytest inside the Docker sandbox to collect real line-by-line Coverage.py measurements (excluding generated tests)."
            action={{
              label: "Run in Docker",
              icon: Play,
              disabled: !dockerReady || isRunningTests,
              onClick: onOpenExecutionModal,
            }}
          />
        ) : (
          <SectionCard flush>
            <div className="divide-y divide-[#EFECE7] md:hidden">
              {activeTestRun.coverage_report.files.map((cf) => {
                const pct = cf.coverage_percentage ?? 0;
                return (
                  <div key={cf.file_path} className="p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono font-semibold text-[#181715]">
                        {cf.file_path}
                      </span>
                      <span className="font-mono font-semibold text-[#B84A24]">
                        {cf.coverage_percentage !== null
                          ? `${cf.coverage_percentage.toFixed(1)}%`
                          : "N/A"}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EFECE7]">
                      <div
                        className="h-full bg-[#B84A24]"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between font-mono text-[11px] text-[#5C5852]">
                      <span>
                        {cf.covered_count}/{cf.num_statements} lines covered
                      </span>
                      <span>
                        Missing: {cf.missing_lines.length > 0 ? cf.missing_lines.join(", ") : "None"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E2DC] bg-[#FAF9F7] text-[11px] font-medium text-[#5C5852]">
                  <tr>
                    <th className="px-4 py-2.5">Source Module</th>
                    <th className="px-4 py-2.5">Covered / Statements</th>
                    <th className="px-4 py-2.5">Coverage</th>
                    <th className="px-4 py-2.5">Missing Lines</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE7]">
                  {activeTestRun.coverage_report.files.map((cf) => {
                    const pct = cf.coverage_percentage ?? 0;
                    return (
                      <tr key={cf.file_path} className="hover:bg-[#FAF9F7]">
                        <td className="px-4 py-2.5 font-mono font-medium text-[#181715]">
                          {cf.file_path}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#5C5852]">
                          {cf.covered_count} / {cf.num_statements}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#EFECE7]">
                              <div
                                className="h-full bg-[#B84A24]"
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                            <span className="font-mono font-semibold text-[#181715]">
                              {cf.coverage_percentage !== null
                                ? `${cf.coverage_percentage.toFixed(1)}%`
                                : "N/A"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#857F77]">
                          {cf.missing_lines.length > 0 ? cf.missing_lines.join(", ") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        ))}

      {/* TAB 3: GENERATED SUITES */}
      {activeTab === "suites" &&
        (generatedTests.length === 0 ? (
          <EmptyState
            compact
            icon={FlaskConical}
            title="No AI-generated Pytest suites yet"
            description="Generate behaviour-based unit tests covering normal flows, boundaries, and invalid input edge cases."
            action={{
              label: "Generate Pytest Suites",
              icon: FlaskConical,
              disabled: isGeneratingTests || isRunningTests,
              onClick: () => onGenerateTests(null),
            }}
          />
        ) : (
          <SectionCard flush>
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="border-b border-[#EFECE7] divide-y divide-[#EFECE7] lg:col-span-4 lg:border-b-0 lg:border-r">
                {generatedTests.map((gt) => {
                  const active = activeSuite?.id === gt.id;
                  return (
                    <button
                      key={gt.id}
                      type="button"
                      onClick={() => setSelectedSuiteId(gt.id)}
                      className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left text-xs transition-colors ${
                        active ? "bg-[#FDF3EF]" : "hover:bg-[#FAF9F7]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono font-semibold text-[#181715]">
                          {gt.test_file_name}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#5C5852]">
                          Target: {gt.target_file} · {gt.test_cases.length} cases
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          gt.syntax_valid
                            ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                            : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                        }`}
                      >
                        {gt.syntax_valid ? "Valid AST" : "Syntax Error"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeSuite && (
                <div className="p-4 lg:col-span-8 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-[#181715]">
                        {activeSuite.test_file_name}
                      </div>
                      <div className="text-[11px] text-[#857F77]">
                        Target: {activeSuite.target_file} · Model: {activeSuite.model_used}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copySuite(activeSuite.id, activeSuite.test_code)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[5px] border border-[#E6E2DC] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#181715] hover:bg-[#FAF9F7]"
                    >
                      {copiedId === activeSuite.id ? (
                        <>
                          <Check className="h-3 w-3 text-[#15803D]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy Pytest
                        </>
                      )}
                    </button>
                  </div>

                  {activeSuite.test_cases.some((tc) => tc.needs_review) && (
                    <div className="rounded-[6px] border border-[#FEDF89] bg-[#FFFAEB] px-3 py-2 text-[11px] text-[#B54708]">
                      <strong>Review Assumptions:</strong> Some generated assertions check ambiguous contract behaviour — verify expected outputs before accepting.
                    </div>
                  )}

                  <pre className="max-h-96 overflow-auto rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-3 font-mono text-[11.5px] leading-relaxed text-[#181715]">
                    {activeSuite.test_code}
                  </pre>
                </div>
              )}
            </div>
          </SectionCard>
        ))}
    </PageContainer>
  );
}
