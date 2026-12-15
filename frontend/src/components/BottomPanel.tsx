import { useState } from "react";
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FlaskConical,
  Loader2,
  Terminal,
  Wand2,
  XCircle,
} from "lucide-react";
import type { AnalysisSummary, GeneratedTest } from "../types/api";

interface BottomPanelProps {
  summary: AnalysisSummary | null;
  generatedTests: GeneratedTest[];
  selectedFilePath: string | null;
  isGeneratingTests: boolean;
  hasActiveProject: boolean;
  onGenerateTests: (targetFile?: string | null) => void;
}

type TabKey = "quality" | "summary" | "logs" | "tests";

export function BottomPanel({
  summary,
  generatedTests,
  selectedFilePath,
  isGeneratingTests,
  hasActiveProject,
  onGenerateTests,
}: BottomPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("quality");
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [copiedTestId, setCopiedTestId] = useState<string | null>(null);

  const logs = summary?.logs ?? [];
  const measured = summary?.measured_metrics;
  const heuristic = summary?.heuristic_metrics;

  const activeGeneratedTest =
    generatedTests.find((t) => t.id === selectedTestId) ?? generatedTests[0] ?? null;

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
        collapsed ? "h-9" : "h-60"
      } flex flex-col`}
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-charcoal-800 px-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab("quality");
              setCollapsed(false);
            }}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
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
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "summary"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Static Analysis Summary
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("logs");
              setCollapsed(false);
            }}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "logs"
                ? "bg-charcoal-800 text-indigo-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Analysis Logs ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("tests");
              setCollapsed(false);
            }}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${
              activeTab === "tests"
                ? "bg-charcoal-800 text-emerald-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Generated Pytests ({generatedTests.length})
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
          {activeTab === "tests" ? (
            !hasActiveProject ? (
              <div className="flex h-full items-center justify-center text-slate-500">
                Import a project to generate AST-validated Pytest suites with Groq AI.
              </div>
            ) : generatedTests.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <p className="text-slate-400">
                  No AI-generated Pytest suites yet. Tests are generated without modifying or
                  executing workspace source files (execution occurs in Phase 3).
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
                          model: {activeGeneratedTest.model_used} · unexecuted (Phase 3)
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
              Run static analysis on the active project to view logs, summary counts, and quality
              metrics.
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
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Measured Metrics (Exact AST Counts)
                    </h4>
                  </div>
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
                    <span className="text-[10.5px] text-slate-500">
                      No fake coverage or quality score
                    </span>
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
