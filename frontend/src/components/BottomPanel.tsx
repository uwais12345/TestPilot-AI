import { useState } from "react";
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
}: BottomPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<BottomTabKey>("execution");
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [selectedFailedTest, setSelectedFailedTest] = useState<TestCaseResult | null>(null);
  const [copiedTestId, setCopiedTestId] = useState<string | null>(null);
  const [debugConsent, setDebugConsent] = useState(false);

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
      className={`no-print flex shrink-0 flex-col border-t border-[#F0DDD1] bg-[#FFF8F3] transition-all ${
        collapsed ? "h-9" : "h-[250px]"
      }`}
    >
      {/* Tab Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#F0DDD1] px-3">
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
                    ? "bg-[#FBE2D0] font-semibold text-[#9A4A2A]"
                    : "text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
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
              className="flex items-center gap-1 rounded-[5px] bg-[#BF5428] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              Run Tests
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand bottom console" : "Collapse bottom console"}
            className="rounded p-1 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
          >
            {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Console Body */}
      {!collapsed && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2.5 text-xs">
          {/* TAB 1: Test Execution (Left / Center / Right 3-column layout) */}
          {activeTab === "execution" && (
            <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Left Section: Counts + Run Selector */}
              <div className="flex flex-col justify-between rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5 lg:col-span-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                      Execution Summary
                    </span>
                    {testRuns.length > 0 && (
                      <select
                        value={activeTestRun?.id ?? ""}
                        onChange={(e) => {
                          const found = testRuns.find((r) => r.id === e.target.value);
                          if (found) onSelectTestRun(found);
                        }}
                        aria-label="Select test execution run"
                        className="rounded border border-[#F0DDD1] bg-[#FFF8F3] px-1.5 py-0.5 text-[10.5px] text-[#2A1A14]"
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

                  {activeTestRun ? (
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <div className="rounded border border-[#C7DEC7] bg-[#E8F4E8] px-2 py-1">
                        <div className="text-[10px] text-[#166534]">Passed</div>
                        <div className="font-mono text-sm font-bold text-[#166534]">
                          {activeTestRun.passed}
                        </div>
                      </div>
                      <div className="rounded border border-[#FCA5A5] bg-[#FEE2E2] px-2 py-1">
                        <div className="text-[10px] text-[#B91C1C]">Failed</div>
                        <div className="font-mono text-sm font-bold text-[#B91C1C]">
                          {activeTestRun.failed}
                        </div>
                      </div>
                      <div className="rounded border border-[#F0DDD1] bg-[#FFF8F3] px-2 py-1">
                        <div className="text-[10px] text-[#756159]">Errors</div>
                        <div className="font-mono text-sm font-bold text-[#2A1A14]">
                          {activeTestRun.errors}
                        </div>
                      </div>
                      <div className="rounded border border-[#F0DDD1] bg-[#FFF8F3] px-2 py-1">
                        <div className="text-[10px] text-[#756159]">Coverage</div>
                        <div className="font-mono text-sm font-bold text-[#9A4A2A]">
                          {activeTestRun.coverage_percentage !== null
                            ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                            : "N/A"}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-[11px] text-[#756159]">
                      No tests executed in Docker yet. Click <strong>Run Tests</strong> to launch
                      a sandboxed run.
                    </p>
                  )}
                </div>

                {activeTestRun && (
                  <div className="mt-2 flex items-center justify-between border-t border-[#F0DDD1] pt-1.5 text-[10.5px] text-[#756159]">
                    <span>Status: {activeTestRun.status}</span>
                    <span>{activeTestRun.duration_ms} ms</span>
                  </div>
                )}
              </div>

              {/* Center Section: Before vs After Fix Comparison + Pass Rate Bar */}
              <div className="flex flex-col justify-between rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                    Pass Rate &amp; Fix Comparison
                  </span>
                  {fixVerification && (
                    <button
                      type="button"
                      onClick={onOpenFixVerification}
                      className="text-[10.5px] font-semibold text-[#BF5428] hover:underline"
                    >
                      Open Verifier →
                    </button>
                  )}
                </div>

                {activeTestRun ? (
                  <div className="my-1.5 space-y-2">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-[#756159]">Active Run Pass Rate</span>
                        <span className="font-mono font-semibold text-[#2A1A14]">
                          {activeTestRun.passed}/{activeTestRun.total_tests} ({passPct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0DDD1]">
                        <div
                          className="h-full bg-[#166534] transition-all"
                          style={{ width: `${passPct}%` }}
                        />
                      </div>
                    </div>

                    {fixVerification ? (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded border border-[#F0DDD1] bg-[#FFF8F3] p-2">
                          <div className="text-[10px] font-semibold uppercase text-[#756159]">
                            Before Correction
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-[#2A1A14]">
                            {fixVerification.baseline_passed} passed · {fixVerification.baseline_failed} failed
                          </div>
                          <div className="text-[10px] text-[#756159]">
                            Cov:{" "}
                            {fixVerification.baseline_coverage !== null
                              ? `${fixVerification.baseline_coverage.toFixed(1)}%`
                              : "N/A"}
                          </div>
                        </div>
                        <div className="rounded border border-[#C7DEC7] bg-[#E8F4E8] p-2 text-[#166534]">
                          <div className="text-[10px] font-semibold uppercase">
                            After Correction ({fixVerification.verification_status})
                          </div>
                          <div className="mt-0.5 font-mono font-semibold">
                            {fixVerification.corrected_passed} passed ·{" "}
                            {fixVerification.corrected_failed} failed
                          </div>
                          <div className="text-[10px]">
                            +{fixVerification.newly_passing_tests.length} newly passing ·{" "}
                            {fixVerification.regressed_tests.length} regressions
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded border border-[#F0DDD1] bg-[#FFF8F3] p-2 text-[11px] text-[#756159]">
                        Run <strong>AI Debug Failure</strong> on failed tests, then verify a proposed
                        patch in Fix Verification to view before/after comparisons here.
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#756159]">
                    Pass rates and sandbox patch comparisons appear after test execution.
                  </p>
                )}

                <div className="text-[10px] text-[#756159]">
                  Coverage and pass rate are measured independently from Coverage JSON and JUnit XML.
                </div>
              </div>

              {/* Right Section: Failed Tests + AI Debug Action */}
              <div className="flex flex-col rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5 lg:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                    Failed Tests ({failedResults.length})
                  </span>
                  {activeTestRun && failedResults.length > 0 && (
                    <div className="flex items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-1 text-[10px] text-[#756159]">
                        <input
                          type="checkbox"
                          checked={debugConsent}
                          onChange={(e) => setDebugConsent(e.target.checked)}
                          className="accent-[#BF5428]"
                        />
                        Share consent
                      </label>
                      <button
                        type="button"
                        disabled={!debugConsent || isDebugging}
                        onClick={() => onDebugTestRun(activeTestRun.id, debugConsent)}
                        className="flex items-center gap-1 rounded bg-[#BF5428] px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-[#A94420] disabled:opacity-50"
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
                  <div className="flex flex-1 items-center justify-center text-[11px] text-[#756159]">
                    {activeTestRun ? (
                      <span className="flex items-center gap-1 text-[#166534]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> No failures in selected run.
                      </span>
                    ) : (
                      "No failures recorded yet."
                    )}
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
                                ? "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                                : "border-[#F0DDD1] bg-[#FFF8F3] text-[#2A1A14] hover:bg-[#FCE8DB]"
                            }`}
                          >
                            <XCircle className="h-3 w-3 shrink-0 text-[#B91C1C]" />
                            <span className="truncate">{res.test_name}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="w-1/2 overflow-y-auto rounded border border-[#F0DDD1] bg-[#FFF8F3] p-1.5 font-mono text-[10.5px] text-[#2A1A14]">
                      {isDebugging && (
                        <div className="mb-1.5 rounded border border-[#FCD34D] bg-[#FEF3C7] px-2 py-1 font-sans text-[10.5px] text-[#92400E]">
                          Debugging in compact batches (auto-retrying with Retry-After backoff if Groq 8,000 TPM limit is reached)...
                        </div>
                      )}
                      {activeFailure?.failure_message || activeFailure?.traceback || "No detail"}
                      {debugAnalysis && debugAnalysis.proposals.length > 0 && (
                        <div className="mt-1.5 border-t border-[#F0DDD1] pt-1 text-[#9A4A2A] font-sans">
                          <Bug className="mr-1 inline h-3 w-3" />
                          {debugAnalysis.proposals.length} AI fix proposal(s) ready in Fix
                          Verification.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Console Output */}
          {activeTab === "console" && (
            <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="flex flex-col rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                  Docker Container Output
                </div>
                <pre className="min-h-0 flex-1 overflow-auto font-mono text-[11px] leading-relaxed text-[#2A1A14]">
                  {activeTestRun
                    ? [activeTestRun.stdout_excerpt, activeTestRun.stderr_excerpt]
                        .filter(Boolean)
                        .join("\n--- STDERR ---\n") || "Container completed with empty output."
                    : "Run tests inside Docker to capture bounded stdout/stderr output."}
                </pre>
              </div>
              <div className="flex flex-col rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                  Static Analysis Logs
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto space-y-1 font-mono text-[11px]">
                  {summary && summary.logs.length > 0 ? (
                    summary.logs.map((log, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="shrink-0 text-[#8A7870]">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                        <span className="shrink-0 font-semibold text-[#9A4A2A]">[{log.stage}]</span>
                        <span
                          className={
                            log.level === "error"
                              ? "text-[#B91C1C]"
                              : log.level === "warning"
                                ? "text-[#B45309]"
                                : "text-[#2A1A14]"
                          }
                        >
                          {log.message}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-[#756159]">No static analysis logs recorded yet.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Coverage */}
          {activeTab === "coverage" && (
            <div className="space-y-2">
              {activeTestRun?.coverage_report?.available ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2">
                    <span className="font-semibold text-[#2A1A14]">
                      Measured Line Coverage:{" "}
                      <span className="font-mono text-[#9A4A2A]">
                        {activeTestRun.coverage_report.total_percentage?.toFixed(2)}%
                      </span>
                    </span>
                    <span className="text-[11px] text-[#756159]">
                      {activeTestRun.coverage_report.covered_statements} /{" "}
                      {activeTestRun.coverage_report.total_statements} statements covered (AI tests
                      excluded from source coverage)
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9]">
                    <table className="w-full text-left text-[11.5px]">
                      <thead className="border-b border-[#F0DDD1] bg-[#FFF1E8] text-[#756159]">
                        <tr>
                          <th className="px-3 py-1.5 font-semibold">File</th>
                          <th className="px-3 py-1.5 font-semibold">Covered</th>
                          <th className="px-3 py-1.5 font-semibold">Coverage %</th>
                          <th className="px-3 py-1.5 font-semibold">Missing Lines</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0DDD1]">
                        {activeTestRun.coverage_report.files.map((fc) => (
                          <tr key={fc.file_path}>
                            <td className="px-3 py-1.5 font-mono text-[#2A1A14]">{fc.file_path}</td>
                            <td className="px-3 py-1.5 font-mono text-[#756159]">
                              {fc.covered_count}/{fc.num_statements}
                            </td>
                            <td className="px-3 py-1.5 font-mono font-semibold text-[#9A4A2A]">
                              {fc.coverage_percentage !== null
                                ? `${fc.coverage_percentage.toFixed(1)}%`
                                : "N/A"}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[10.5px] text-[#B91C1C]">
                              {fc.missing_lines.length > 0 ? fc.missing_lines.join(", ") : "None"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="text-[#756159]">
                  Coverage unavailable. Execute tests inside the Docker sandbox to collect Coverage.py
                  data.
                </p>
              )}
            </div>
          )}

          {/* TAB 4: Generated Tests */}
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
                          ? "border-[#BF5428] bg-[#FBE2D0] font-semibold text-[#9A4A2A]"
                          : "border-[#F0DDD1] bg-[#FFFCF9] text-[#756159] hover:bg-[#FCE8DB]"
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
                      className="flex items-center gap-1 rounded-[5px] border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-1 text-[11px] text-[#2A1A14] hover:bg-[#FCE8DB]"
                    >
                      {copiedTestId === activeTest.id ? (
                        <Check className="h-3 w-3 text-[#166534]" />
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
                    className="flex items-center gap-1 rounded-[5px] bg-[#BF5428] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#A94420] disabled:opacity-50"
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
                <pre className="min-h-0 flex-1 overflow-auto rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5 font-mono text-[11px] leading-relaxed text-[#2A1A14]">
                  {activeTest.test_code}
                </pre>
              ) : (
                <p className="text-[#756159]">
                  No AI-generated Pytest suites yet. Click Generate Tests above or in the Inspector.
                </p>
              )}
            </div>
          )}

          {/* TAB 5: Code Quality */}
          {activeTab === "quality" && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {summary ? (
                <>
                  <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                    <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                      Measured AST Metrics
                    </div>
                    <div className="grid grid-cols-4 gap-2 font-mono text-xs">
                      <div>
                        <div className="text-[10px] text-[#756159]">Py Files</div>
                        <div className="font-bold text-[#2A1A14]">
                          {summary.measured_metrics.total_python_files}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#756159]">Code LOC</div>
                        <div className="font-bold text-[#2A1A14]">
                          {summary.measured_metrics.code_lines}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#756159]">Functions</div>
                        <div className="font-bold text-[#2A1A14]">
                          {summary.measured_metrics.total_functions}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#756159]">Classes</div>
                        <div className="font-bold text-[#2A1A14]">
                          {summary.measured_metrics.total_classes}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                    <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                      Heuristic Quality Indicators
                    </div>
                    <div className="grid grid-cols-4 gap-2 font-mono text-xs">
                      <div>
                        <div className="text-[10px] text-[#756159]">Long Fns</div>
                        <div className="font-bold text-[#B45309]">
                          {summary.heuristic_metrics.long_functions_count}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#756159]">Deep Nest</div>
                        <div className="font-bold text-[#B45309]">
                          {summary.heuristic_metrics.deeply_nested_functions_count}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#756159]">High Cmplx</div>
                        <div className="font-bold text-[#B45309]">
                          {summary.heuristic_metrics.high_complexity_functions_count}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#756159]">Duplicates</div>
                        <div className="font-bold text-[#B45309]">
                          {summary.heuristic_metrics.duplicate_function_groups_count}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[#756159]">Run static analysis to inspect quality metrics.</p>
              )}
            </div>
          )}

          {/* TAB 6: Artifacts */}
          {activeTab === "artifacts" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
              <div>
                <div className="font-semibold text-[#2A1A14]">
                  Consolidated Software Quality Report Artifacts
                </div>
                <p className="mt-0.5 text-[11px] text-[#756159]">
                  {qualityReport
                    ? `Generated at ${new Date(qualityReport.report_generated_at).toLocaleString()} for ${qualityReport.project_overview.project_name}.`
                    : "Open Quality Reports or export Markdown / JSON evidence directly from SQLite records."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenQualityReports}
                  className="rounded-[6px] border border-[#F0DDD1] bg-[#FFF8F3] px-3 py-1.5 text-[11.5px] font-semibold text-[#2A1A14] hover:bg-[#FCE8DB]"
                >
                  Open Quality Report View
                </button>
                <button
                  type="button"
                  disabled={!hasActiveProject}
                  onClick={() => onExportReport("markdown")}
                  className="flex items-center gap-1 rounded-[6px] border border-[#F0DDD1] bg-[#FFF1E8] px-3 py-1.5 text-[11.5px] font-semibold text-[#9A4A2A] hover:bg-[#FBE2D0] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Markdown (.md)
                </button>
                <button
                  type="button"
                  disabled={!hasActiveProject}
                  onClick={() => onExportReport("json")}
                  className="flex items-center gap-1 rounded-[6px] bg-[#BF5428] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#A94420] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON (.json)
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
