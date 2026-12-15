import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AIFinding,
  Finding,
  FindingCategory,
  SeverityLevel,
} from "../types/api";
import { SEVERITY_ORDER, SEVERITY_STYLES } from "../utils/severity";

interface IssuesPanelProps {
  issueMode: "static" | "ai";
  onChangeIssueMode: (mode: "static" | "ai") => void;
  findings: Finding[];
  severityCounts: Record<string, number>;
  selectedFinding: Finding | null;
  hasAnalyzed: boolean;
  onSelectFinding: (finding: Finding) => void;
  aiAnalysis: AIAnalysisRunResponse | null;
  selectedAiFinding: AIFinding | null;
  onSelectAiFinding: (finding: AIFinding) => void;
}

const CATEGORIES: Array<"All" | FindingCategory> = [
  "All",
  "Syntax",
  "Security",
  "Static Analysis",
  "Duplication",
  "Maintainability",
];

export function IssuesPanel({
  issueMode,
  onChangeIssueMode,
  findings,
  severityCounts,
  selectedFinding,
  hasAnalyzed,
  onSelectFinding,
  aiAnalysis,
  selectedAiFinding,
  onSelectAiFinding,
}: IssuesPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<"All" | SeverityLevel>("All");
  const [categoryFilter, setCategoryFilter] = useState<"All" | FindingCategory>("All");
  const [copiedPatchId, setCopiedPatchId] = useState<string | null>(null);

  const aiFindings = aiAnalysis?.findings ?? [];

  const filteredStatic = useMemo(() => {
    return findings.filter((f) => {
      if (severityFilter !== "All" && f.severity !== severityFilter) return false;
      if (categoryFilter !== "All" && f.category !== categoryFilter) return false;
      return true;
    });
  }, [findings, severityFilter, categoryFilter]);

  const filteredAi = useMemo(() => {
    return aiFindings.filter((f) => {
      if (severityFilter !== "All" && f.severity !== severityFilter) return false;
      return true;
    });
  }, [aiFindings, severityFilter]);

  const aiSeverityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of aiFindings) {
      counts[f.severity] = (counts[f.severity] ?? 0) + 1;
    }
    return counts;
  }, [aiFindings]);

  const activeCounts = issueMode === "static" ? severityCounts : aiSeverityCounts;
  const totalInMode = issueMode === "static" ? findings.length : aiFindings.length;

  const copyPatch = async (id: string, patch: string) => {
    try {
      await navigator.clipboard.writeText(patch);
      setCopiedPatchId(id);
      setTimeout(() => setCopiedPatchId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-charcoal-700 bg-charcoal-900">
      <div className="border-b border-charcoal-700 px-3 py-2">
        {/* Phase 1 Static vs Phase 2 AI mode tabs */}
        <div className="mb-2 grid grid-cols-2 gap-1 rounded-md bg-charcoal-950 p-0.5">
          <button
            type="button"
            onClick={() => onChangeIssueMode("static")}
            className={`flex items-center justify-center gap-1.5 rounded py-1 text-[11px] font-medium transition ${
              issueMode === "static"
                ? "bg-charcoal-800 text-slate-100 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <ShieldAlert className="h-3 w-3 text-indigo-400" />
            Static ({findings.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeIssueMode("ai")}
            className={`flex items-center justify-center gap-1.5 rounded py-1 text-[11px] font-medium transition ${
              issueMode === "ai"
                ? "bg-indigo-600/25 text-indigo-200 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sparkles className="h-3 w-3 text-indigo-400" />
            AI Findings ({aiFindings.length})
          </button>
        </div>

        {issueMode === "static" && (
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Detected Issues
            </span>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as "All" | FindingCategory)}
              className="rounded border border-charcoal-700 bg-charcoal-850 px-1.5 py-0.5 text-[11px] text-slate-300 focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSeverityFilter("All")}
            className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition ${
              severityFilter === "All"
                ? "bg-indigo-600 text-white"
                : "bg-charcoal-800 text-slate-400 hover:bg-charcoal-700"
            }`}
          >
            All ({totalInMode})
          </button>
          {SEVERITY_ORDER.map((sev) => {
            const count = activeCounts[sev] ?? 0;
            const active = severityFilter === sev;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(active ? "All" : sev)}
                className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-medium transition ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "bg-charcoal-800 text-slate-300 hover:bg-charcoal-700"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${SEVERITY_STYLES[sev].dot}`} />
                {sev} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {issueMode === "ai" && aiAnalysis?.status === "completed" && (
        <div className="border-b border-charcoal-800 bg-indigo-500/5 px-3 py-2 text-[11px]">
          <div className="flex items-center justify-between text-indigo-300">
            <span className="font-mono font-medium">{aiAnalysis.model_used}</span>
            <span className="text-slate-500">
              {aiAnalysis.latency_ms}ms · {aiAnalysis.prompt_tokens + aiAnalysis.completion_tokens} tok
            </span>
          </div>
          {aiAnalysis.summary_text && (
            <p className="mt-1 leading-relaxed text-slate-300">{aiAnalysis.summary_text}</p>
          )}
          {aiAnalysis.retrieved_patterns && aiAnalysis.retrieved_patterns.length > 0 && (
            <div className="mt-2 rounded border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-[10.5px]">
              <span className="font-semibold text-emerald-300">
                Learning Memory Used ({aiAnalysis.retrieved_patterns.length} pattern
                {aiAnalysis.retrieved_patterns.length > 1 ? "s" : ""}):
              </span>
              <ul className="mt-0.5 space-y-0.5 text-emerald-100/90">
                {aiAnalysis.retrieved_patterns.map((rp) => (
                  <li key={rp.id} className="truncate">
                    [{rp.category}] (sim {rp.similarity_score}) {rp.pattern}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto divide-y divide-charcoal-800">
        {issueMode === "static" ? (
          !hasAnalyzed ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <AlertTriangle className="mb-2 h-6 w-6 text-slate-600" />
              <p className="text-xs font-medium text-slate-400">No static scan run yet</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Click <span className="text-indigo-300">Run Analysis</span> to scan the workspace
                with AST, Ruff, Bandit, and the Quality Engine.
              </p>
            </div>
          ) : filteredStatic.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500/70" />
              <p className="text-xs font-medium text-slate-300">No matching findings</p>
            </div>
          ) : (
            filteredStatic.map((finding) => {
              const isSelected = selectedFinding?.id === finding.id;
              const style = SEVERITY_STYLES[finding.severity];
              return (
                <button
                  key={finding.id}
                  type="button"
                  onClick={() => onSelectFinding(finding)}
                  className={`w-full px-3 py-2.5 text-left transition ${
                    isSelected
                      ? "bg-indigo-600/15 border-l-2 border-l-indigo-400"
                      : "hover:bg-charcoal-850"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${style.badge}`}>
                      {finding.severity}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-400">
                      {finding.detected_by} · {finding.rule_id}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-slate-100 line-clamp-2">
                    {finding.title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate font-mono">
                      {finding.file_path}:{finding.line_number}
                    </span>
                    <span className="shrink-0 text-slate-400">{finding.category}</span>
                  </div>
                </button>
              );
            })
          )
        ) : !aiAnalysis || aiAnalysis.status === "not_run" ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <Sparkles className="mb-2 h-6 w-6 text-indigo-400/70" />
            <p className="text-xs font-medium text-slate-300">AI Analysis Not Run Yet</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Click <span className="text-indigo-300">AI Analyze</span> to run Groq reasoning for
              logic bugs, edge cases, validation gaps, and fix patches.
            </p>
          </div>
        ) : filteredAi.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500/70" />
            <p className="text-xs font-medium text-slate-300">No matching AI findings</p>
          </div>
        ) : (
          filteredAi.map((finding) => {
            const isSelected = selectedAiFinding?.id === finding.id;
            const style = SEVERITY_STYLES[finding.severity];
            return (
              <button
                key={finding.id}
                type="button"
                onClick={() => onSelectAiFinding(finding)}
                className={`w-full px-3 py-2.5 text-left transition ${
                  isSelected
                    ? "bg-indigo-600/15 border-l-2 border-l-indigo-400"
                    : "hover:bg-charcoal-850"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${style.badge}`}>
                    {finding.severity}
                  </span>
                  <span className="font-mono text-[10.5px] text-indigo-300">
                    {finding.issue_type} · {finding.confidence}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-slate-100 line-clamp-2">
                  {finding.title}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate font-mono">
                    {finding.file_path}:{finding.line_number}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {issueMode === "static" && selectedFinding && (
        <div className="max-h-64 shrink-0 overflow-y-auto border-t border-charcoal-700 bg-charcoal-950/90 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              <Info className="h-3.5 w-3.5" />
              Defect Details
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {selectedFinding.file_path}:{selectedFinding.line_number}
              {selectedFinding.end_line && selectedFinding.end_line !== selectedFinding.line_number
                ? `-${selectedFinding.end_line}`
                : ""}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-slate-100">{selectedFinding.title}</p>
          <div className="mt-2 space-y-2 text-[11.5px] leading-relaxed">
            <div>
              <span className="font-semibold text-slate-400">Explanation: </span>
              <span className="text-slate-300">{selectedFinding.description}</span>
            </div>
            <div className="rounded border border-indigo-500/25 bg-indigo-500/10 p-2">
              <span className="font-semibold text-indigo-300">Recommended Fix: </span>
              <span className="text-slate-200">{selectedFinding.recommendation}</span>
            </div>
          </div>
        </div>
      )}

      {issueMode === "ai" && selectedAiFinding && (
        <div className="max-h-72 shrink-0 overflow-y-auto border-t border-charcoal-700 bg-charcoal-950/90 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              AI Root Cause &amp; Fix
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {selectedAiFinding.file_path}:{selectedAiFinding.line_number}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-slate-100">{selectedAiFinding.title}</p>
          <div className="mt-2 space-y-2 text-[11.5px] leading-relaxed">
            <div>
              <span className="font-semibold text-slate-400">Root Cause: </span>
              <span className="text-slate-300">{selectedAiFinding.root_cause}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-400">Impact: </span>
              <span className="text-slate-300">{selectedAiFinding.impact}</span>
            </div>
            <div className="rounded border border-indigo-500/25 bg-indigo-500/10 p-2">
              <span className="font-semibold text-indigo-300">Fix Suggestion: </span>
              <span className="text-slate-200">{selectedAiFinding.fix_suggestion}</span>
            </div>
            {selectedAiFinding.suggested_patch && (
              <div className="rounded border border-charcoal-700 bg-charcoal-900 p-2">
                <div className="mb-1 flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>Suggested Patch (Read-Only)</span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyPatch(selectedAiFinding.id, selectedAiFinding.suggested_patch || "")
                    }
                    className="flex items-center gap-1 text-indigo-300 hover:text-indigo-200"
                  >
                    {copiedPatchId === selectedAiFinding.id ? (
                      <>
                        <Check className="h-3 w-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto font-mono text-[11px] text-emerald-300">
                  {selectedAiFinding.suggested_patch}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
