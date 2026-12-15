import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BrainCircuit,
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
  Terminal,
  XCircle,
} from "lucide-react";
import type {
  AnalysisSummary,
  ConsolidatedQualityReport,
  DebugAnalysisResponse,
  FixVerificationResponse,
  GeneratedTest,
  RunnerStatusResponse,
  TestCaseResult,
  TestRunResponse,
} from "../types/api";

interface BottomPanelProps {
  summary: AnalysisSummary | null;
  generatedTests: GeneratedTest[];
  selectedFilePath: string | null;
  isGeneratingTests: boolean;
  hasActiveProject: boolean;
  onGenerateTests: (targetFile?: string | null) => void;
  runnerStatus: RunnerStatusResponse | null;
  testRuns: TestRunResponse[];
  activeTestRun: TestRunResponse | null;
  onSelectTestRun: (run: TestRunResponse) => void;
  onOpenRunTestsModal: () => void;
  debugAnalysis: DebugAnalysisResponse | null;
  isDebugging: boolean;
  onDebugTestRun: (runId: string, consent: boolean) => void;
  fixVerification: FixVerificationResponse | null;
  qualityReport: ConsolidatedQualityReport | null;
  onOpenQualityReports: () => void;
  onOpenFixVerification: () => void;
  onExportReport: (format: "markdown" | "json") => void;
  height?: number;
  fullHeight?: boolean;
}

type BottomTabKey =
  | "execution"
  | "console"
  | "coverage"
  | "tests"
  | "quality"
  | "artifacts";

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
  qualityReport,
  onOpenQualityReports,
  onOpenFixVerification,
  onExportReport,
  height = 240,
  fullHeight = false,
}: BottomPanelProps) {
  const [collapsed, setCollapsed] = useState(
    () => !activeTestRun && testRuns.length === 0
  );
  const [activeTab, setActiveTab] = useState<BottomTabKey>("execution");
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [selectedFailedTest, setSelectedFailedTest] = useState<TestCaseResult | null>(null);
  const [copiedTestId, setCopiedTestId] = useState<string | null>(null);
  const [debugConsent, setDebugConsent] = useState(false);

  // Collapse bottom console by default when no tests have executed for the active project
  useEffect(() => {
    if (!activeTestRun && testRuns.length === 0) {
      setCollapsed(true);
    } else if (activeTestRun) {
      setCollapsed(false);
    }
  }, [activeTestRun, testRuns.length]);

  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);
  const activeTest = generatedTests.find((t) => t.id === selectedTestId) ?? generatedTests[0] ?? null;

  const failedResults = (activeTestRun?.results ?? []).filter(
    (r) => r.status === "failed" || r.status === "error"
  );
  const activeFailure =
    selectedFailedTest && failedResults.some((r) => r.id === selectedFailedTest.id)
      ? selectedFailedTest
      : failedResults[0] ?? null;

  const copyTestCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTestId(id);
      setTimeout(() => setCopiedTestId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const passPct =
    activeTestRun && activeTestRun.total_tests > 0
      ? Math.round((activeTestRun.passed / activeTestRun.total_tests) * 100)
      : 0;

  return (
    <section
      style={fullHeight ? undefined : collapsed ? undefined : { height: `${height}px` }}
      className={`no-print flex shrink-0 flex-col bg-[#FFFFFF] ${
        fullHeight
          ? "min-h-0 flex-1"
          : collapsed
            ? "h-9 border-t border-[#EAE6DF]"
            : "border-t border-[#EAE6DF]"
      }`}
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#EAE6DF] bg-[#FAF9F7] px-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: "execution", label: "Test Execution", icon: Play },
              { id: "console", label: "Console Output", icon: Terminal },
              { id: "coverage", label: "Coverage", icon: Activity },
              {
                id: "tests",
                label: `Generated Tests${generatedTests.length ? ` (${generatedTests.length})` : ""}`,
                icon: FlaskConical,
              },
              { id: "quality", label: "Code Quality", icon: BarChart3 },
              { id: "artifacts", label: "Artifacts", icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setCollapsed(false);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  active
                    ? "bg-[#F4F2EE] font-semibold text-[#B84A24]"
                    : "text-[#5C5852] hover:bg-[#F4F2EE]/60 hover:text-[#181715]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasActiveProject && (
            <button
              type="button"
              disabled={!dockerReady}
              onClick={onOpenRunTestsModal}
              className="flex items-center gap-1 rounded-[5px] bg-[#B84A24] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              Run Tests
            </button>
          )}
          {!fullHeight && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? "Expand bottom console" : "Collapse bottom console"}
              className="rounded p-1 text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715]"
            >
              {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {(!collapsed || fullHeight) && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2.5 text-xs">
          {activeTab === "execution" &&
            (!activeTestRun ? (
              <div className="flex h-full flex-col items-center justify-center rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-4 py-5 text-center">
                <p className="text-xs font-medium text-[#181715]">No tests executed in Docker yet</p>
                <p className="mt-1 max-w-md text-[11px] text-[#5C5852]">
                  Generate Pytest suites for this file or grant permission to execute tests inside an isolated container.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={!hasActiveProject || isGeneratingTests}
                    onClick={() => onGenerateTests(selectedFilePath)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-[#B84A24]" />
                    Generate Pytest
                  </button>
                  <button
                    type="button"
                    disabled={!hasActiveProject || !dockerReady}
                    onClick={onOpenRunTestsModal}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Run in Docker
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="flex flex-col justify-between rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-2.5 lg:col-span-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#68635C]">
                        Execution Summary
                      </span>
                      {testRuns.length > 0 && (
                        <select
                          value={activeTestRun.id}
                          onChange={(e) => {
                            const found = testRuns.find((r) => r.id === e.target.value);
                            if (found) onSelectTestRun(found);
                          }}
                          aria-label="Select test execution run"
                          className="rounded border border-[#E6E2DC] bg-[#FFFFFF] px-1.5 py-0.5 text-[10.5px] text-[#181715]"
                        >
                          {testRuns.map((run) => (
                            <option key={run.id} value={run.id}>
                              {new Date(run.started_at).toLocaleTimeString()} ({run.passed}/
                              {run.total_tests})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <div className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1">
                        <div className="text-[10px] text-[#15803D]">Passed</div>
                        <div className="font-mono text-sm font-bold text-[#15803D]">
                          {activeTestRun.passed}
                        </div>
                      </div>
                      <div className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-2 py-1">
                        <div className="text-[10px] text-[#B42318]">Failed</div>
                        <div className="font-mono text-sm font-bold text-[#B42318]">
                          {activeTestRun.failed}
                        </div>
                      </div>
                      <div className="rounded border border-[#E6E2DC] bg-[#FFFFFF] px-2 py-1">
                        <div className="text-[10px] text-[#5C5852]">Errors</div>
                        <div className="font-mono text-sm font-bold text-[#181715]">
                          {activeTestRun.errors}
                        </div>
                      </div>
                      <div className="rounded border border-[#E6E2DC] bg-[#FFFFFF] px-2 py-1">
                        <div className="text-[10px] text-[#5C5852]">Coverage</div>
                        <div className="font-mono text-sm font-bold text-[#B84A24]">
                          {activeTestRun.coverage_percentage !== null
                            ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                            : "N/A"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-[#EFECE7] pt-1.5 text-[10.5px] text-[#5C5852]">
                    <span>Status: {activeTestRun.status}</span>
                    <span>{activeTestRun.duration_ms} ms</span>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-2.5 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#68635C]">
                      Pass Rate &amp; Fix Comparison
                    </span>
                    {fixVerification && (
                      <button
                        type="button"
                        onClick={onOpenFixVerification}
                        className="text-[10.5px] font-semibold text-[#B84A24] hover:underline"
                      >
                        Open Verifier →
                      </button>
                    )}
                  </div>

                  <div className="my-1.5 space-y-2">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-[#5C5852]">Active Run Pass Rate</span>
                        <span className="font-mono font-semibold text-[#181715]">
                          {activeTestRun.passed}/{activeTestRun.total_tests} ({passPct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE7]">
                        <div
                          className="h-full bg-[#15803D] transition-all"
                          style={{ width: `${passPct}%` }}
                        />
                      </div>
                    </div>

                    {fixVerification ? (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded border border-[#E6E2DC] bg-[#FFFFFF] p-2">
                          <div className="text-[10px] font-semibold uppercase text-[#5C5852]">
                            Before Correction
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-[#181715]">
                            {fixVerification.baseline_passed} passed · {fixVerification.baseline_failed} failed
                          </div>
                        </div>
                        <div className="rounded border border-[#BBF7D0] bg-[#F0FDF4] p-2 text-[#15803D]">
                          <div className="text-[10px] font-semibold uppercase">
                            After ({fixVerification.verification_status})
                          </div>
                          <div className="mt-0.5 font-mono font-semibold">
                            {fixVerification.corrected_passed} passed · {fixVerification.corrected_failed} failed
                          </div>
                          <div className="text-[10px]">
                            +{fixVerification.newly_passing_tests.length} newly passing ·{" "}
                            {fixVerification.regressed_tests.length} regressions
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded border border-[#E6E2DC] bg-[#FFFFFF] p-2 text-[11px] text-[#5C5852]">
                        Run <strong>AI Debug Failure</strong> and test proposed patches in sandbox
                        to view before/after comparisons.
                      </div>
                    )}
                  </div>

                  <div className="text-[10px] text-[#68635C]">
                    Coverage measures executed lines; pass rate measures assertions.
                  </div>
                </div>

                <div className="flex flex-col rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-2.5 lg:col-span-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#68635C]">
                      Failed Tests ({failedResults.length})
                    </span>
                    {failedResults.length > 0 && (
                      <div className="flex items-center gap-2">
                        <label className="flex cursor-pointer items-center gap-1 text-[10px] text-[#5C5852]">
                          <input
                            type="checkbox"
                            checked={debugConsent}
                            onChange={(e) => setDebugConsent(e.target.checked)}
                            className="accent-[#B84A24]"
                          />
                          Share consent
                        </label>
                        <button
                          type="button"
                          disabled={!debugConsent || isDebugging}
                          onClick={() => onDebugTestRun(activeTestRun.id, debugConsent)}
                          className="flex items-center gap-1 rounded bg-[#B84A24] px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                        >
                          {isDebugging ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <BrainCircuit className="h-3 w-3" />
                          )}
                          AI Debug Failure
                        </button>
                      </div>
                    )}
                  </div>

                  {failedResults.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center text-[11px] text-[#5C5852]">
                      <span className="flex items-center gap-1 text-[#15803D]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> No failures in selected run.
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1.5 flex min-h-0 flex-1 gap-2">
                      <div className="w-1/2 overflow-y-auto space-y-1 pr-1">
                        {failedResults.map((res) => {
                          const selected = activeFailure?.id === res.id;
                          return (
                            <button
                              key={res.id}
                              type="button"
                              onClick={() => setSelectedFailedTest(res)}
                              className={`flex w-full items-center gap-1 rounded border px-1.5 py-1 text-left font-mono text-[10.5px] ${
                                selected
                                  ? "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                                  : "border-[#E6E2DC] bg-[#FFFFFF] text-[#181715] hover:bg-[#F4F2EE]"
                              }`}
                            >
                              <XCircle className="h-3 w-3 shrink-0 text-[#B42318]" />
                              <span className="truncate">{res.test_name}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="w-1/2 overflow-y-auto rounded border border-[#E6E2DC] bg-[#FFFFFF] p-1.5 font-mono text-[10.5px] text-[#181715]">
                        {isDebugging && (
                          <div className="mb-1.5 rounded border border-[#FEDF89] bg-[#FFFAEB] px-2 py-1 font-sans text-[10.5px] text-[#B54708]">
                            Debugging in compact batches (auto-retrying with Retry-After backoff under 8,000 TPM limit)...
                          </div>
                        )}
                        {activeFailure?.failure_message || activeFailure?.traceback || "No detail"}
                        {debugAnalysis && debugAnalysis.proposals.length > 0 && (
                          <div className="mt-1.5 border-t border-[#EFECE7] pt-1 font-sans text-[#B84A24]">
                            <Bug className="mr-1 inline h-3 w-3" />
                            {debugAnalysis.proposals.length} proposal(s) ready in Fix Verification.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

          {activeTab === "console" && (
            <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="flex flex-col rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#5C5852]">
                  Docker Container Output
                </div>
                <pre className="min-h-0 flex-1 overflow-auto font-mono text-[11px] leading-relaxed text-[#181715]">
                  {activeTestRun
                    ? [activeTestRun.stdout_excerpt, activeTestRun.stderr_excerpt]
                        .filter(Boolean)
                        .join("\n--- STDERR ---\n") || "Completed with empty output."
                    : "Run tests inside Docker to capture output."}
                </pre>
              </div>
              <div className="flex flex-col rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#5C5852]">
                  Static Analysis Logs
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto space-y-1 font-mono text-[11px]">
                  {summary && summary.logs.length > 0 ? (
                    summary.logs.map((log, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="shrink-0 text-[#5C5852]">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                        <span className="shrink-0 font-semibold text-[#B84A24]">[{log.stage}]</span>
                        <span
                          className={
                            log.level === "error"
                              ? "text-[#B42318]"
                              : log.level === "warning"
                                ? "text-[#B54708]"
                                : "text-[#181715]"
                          }
                        >
                          {log.message}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-[#5C5852]">No static analysis logs recorded yet.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "coverage" && (
            <div className="space-y-2">
              {activeTestRun?.coverage_report?.available ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] px-3 py-2">
                    <span className="font-semibold text-[#181715]">
                      Measured Line Coverage:{" "}
                      <span className="font-mono text-[#B84A24]">
                        {activeTestRun.coverage_report.total_percentage?.toFixed(2)}%
                      </span>
                    </span>
                    <span className="text-[11px] text-[#5C5852]">
                      {activeTestRun.coverage_report.covered_statements} /{" "}
                      {activeTestRun.coverage_report.total_statements} statements
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF]">
                    <table className="w-full text-left text-[11.5px]">
                      <thead className="border-b border-[#EAE6DF] bg-[#FAF9F7] text-[#5C5852]">
                        <tr>
                          <th className="px-3 py-1.5 font-semibold">File</th>
                          <th className="px-3 py-1.5 font-semibold">Covered</th>
                          <th className="px-3 py-1.5 font-semibold">Coverage %</th>
                          <th className="px-3 py-1.5 font-semibold">Missing Lines</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAE6DF]">
                        {activeTestRun.coverage_report.files.map((fc) => (
                          <tr key={fc.file_path}>
                            <td className="px-3 py-1.5 font-mono text-[#181715]">{fc.file_path}</td>
                            <td className="px-3 py-1.5 font-mono text-[#5C5852]">
                              {fc.covered_count}/{fc.num_statements}
                            </td>
                            <td className="px-3 py-1.5 font-mono font-semibold text-[#B84A24]">
                              {fc.coverage_percentage !== null
                                ? `${fc.coverage_percentage.toFixed(1)}%`
                                : "N/A"}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[10.5px] text-[#B42318]">
                              {fc.missing_lines.length > 0 ? fc.missing_lines.join(", ") : "None"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="text-[#5C5852]">
                  Coverage unavailable. Execute tests inside Docker to collect Coverage.py data.
                </p>
              )}
            </div>
          )}

          {activeTab === "tests" && (
            <div className="flex h-full flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {generatedTests.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTestId(t.id)}
                      className={`rounded-[5px] border px-2 py-1 font-mono text-[11px] ${
                        activeTest?.id === t.id
                          ? "border-[#B84A24] bg-[#F4F2EE] font-semibold text-[#B84A24]"
                          : "border-[#EAE6DF] bg-[#FFFFFF] text-[#5C5852] hover:bg-[#FAF9F7]"
                      }`}
                    >
                      {t.test_file_name}
                    </button>
                  ))}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {activeTest && (
                    <button
                      type="button"
                      onClick={() => void copyTestCode(activeTest.id, activeTest.test_code)}
                      className="flex items-center gap-1 rounded-[5px] border border-[#EAE6DF] bg-[#FFFFFF] px-2 py-1 text-[11px] text-[#181715] hover:bg-[#F4F2EE]"
                    >
                      {copiedTestId === activeTest.id ? (
                        <Check className="h-3 w-3 text-[#15803D]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy Test
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!hasActiveProject || isGeneratingTests}
                    onClick={() => onGenerateTests(selectedFilePath)}
                    className="flex items-center gap-1 rounded-[5px] bg-[#B84A24] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                  >
                    {isGeneratingTests ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FlaskConical className="h-3 w-3" />
                    )}
                    {selectedFilePath
                      ? `Generate for ${selectedFilePath.split("/").pop()}`
                      : "Generate Tests"}
                  </button>
                </div>
              </div>

              {activeTest ? (
                <div className="min-h-0 flex-1 overflow-y-auto space-y-2">
                  {activeTest.syntax_error && (
                    <div className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-[11px] text-[#B54708]">
                      {activeTest.syntax_error}
                    </div>
                  )}
                  <pre className="overflow-x-auto rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5 font-mono text-[11px] leading-relaxed text-[#181715]">
                    {activeTest.test_code}
                  </pre>
                </div>
              ) : (
                <p className="text-[#5C5852]">
                  No AI-generated Pytest suites yet.
                </p>
              )}
            </div>
          )}

          {activeTab === "quality" && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {summary && summary.status === "completed" ? (
                <>
                  <div className="rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-2.5">
                    <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#68635C]">
                      Measured AST Metrics
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-xs">
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Py Files</div>
                        <div className="font-bold text-[#181715]">
                          {summary.measured_metrics.total_python_files}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Code LOC</div>
                        <div className="font-bold text-[#181715]">
                          {summary.measured_metrics.code_lines}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Functions</div>
                        <div className="font-bold text-[#181715]">
                          {summary.measured_metrics.total_functions}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Classes</div>
                        <div className="font-bold text-[#181715]">
                          {summary.measured_metrics.total_classes}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5">
                    <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#5C5852]">
                      Heuristic Quality Indicators
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-xs">
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Long Fns</div>
                        <div className="font-bold text-[#B54708]">
                          {summary.heuristic_metrics.long_functions_count}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Deep Nest</div>
                        <div className="font-bold text-[#B54708]">
                          {summary.heuristic_metrics.deeply_nested_functions_count}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#5C5852]">High Cmplx</div>
                        <div className="font-bold text-[#B54708]">
                          {summary.heuristic_metrics.high_complexity_functions_count}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#5C5852]">Duplicates</div>
                        <div className="font-bold text-[#B54708]">
                          {summary.heuristic_metrics.duplicate_function_groups_count}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[#5C5852]">Run static analysis to inspect quality metrics.</p>
              )}
            </div>
          )}

          {activeTab === "artifacts" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-3">
              <div>
                <div className="font-semibold text-[#181715]">
                  Consolidated Software Quality Report Artifacts
                </div>
                <p className="mt-0.5 text-[11px] text-[#5C5852]">
                  {qualityReport
                    ? `Generated ${new Date(qualityReport.report_generated_at).toLocaleString()} for ${qualityReport.project_overview.project_name}.`
                    : "Export Markdown or JSON reports assembled directly from SQLite."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenQualityReports}
                  className="rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3 py-1.5 text-[11.5px] font-semibold text-[#181715] hover:bg-[#F4F2EE]"
                >
                  Open Report View
                </button>
                <button
                  type="button"
                  disabled={!hasActiveProject}
                  onClick={() => onExportReport("markdown")}
                  className="flex items-center gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3 py-1.5 text-[11.5px] font-semibold text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5 text-[#B84A24]" />
                  Markdown
                </button>
                <button
                  type="button"
                  disabled={!hasActiveProject}
                  onClick={() => onExportReport("json")}
                  className="flex items-center gap-1 rounded-[6px] bg-[#B84A24] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
