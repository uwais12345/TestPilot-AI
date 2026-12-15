import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FlaskConical,
  GitCompare,
  PanelRightClose,
  PanelRightOpen,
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
  isGeneratingTests: boolean;
  onGenerateTestsForFile: (filePath: string) => void;
  onViewDiffInVerifier: () => void;
  onVerifyFixInVerifier: () => void;
  width?: number;
  fullWidth?: boolean;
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
  isGeneratingTests,
  onGenerateTestsForFile,
  onViewDiffInVerifier,
  onVerifyFixInVerifier,
  width = 340,
  fullWidth = false,
}: IssuesPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<"inspector" | "all">("inspector");
  const [severityFilter, setSeverityFilter] = useState<"All" | SeverityLevel>("All");
  const [categoryFilter, setCategoryFilter] = useState<"All" | FindingCategory>("All");
  const [copiedPatchId, setCopiedPatchId] = useState<string | null>(null);
  const [expandedAllIds, setExpandedAllIds] = useState<Set<string>>(new Set());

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

  const toggleExpandAll = (id: string) => {
    setExpandedAllIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (collapsed && !fullWidth) {
    return (
      <aside className="flex h-full w-10 shrink-0 flex-col items-center border-l border-[#EAE6DF] bg-[#FFFFFF] py-3">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand AI Inspector"
          aria-label="Expand AI Inspector"
          className="rounded p-1.5 text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715]"
        >
          <PanelRightOpen className="h-4 w-4" />
        </button>
        <span className="mt-4 [writing-mode:vertical-rl] text-[11px] font-semibold tracking-wider text-[#5C5852]">
          INSPECTOR ({findings.length + aiFindings.length})
        </span>
      </aside>
    );
  }

  return (
    <aside
      style={fullWidth ? undefined : { width: `${width}px` }}
      className={`flex h-full shrink-0 flex-col bg-[#FFFFFF] ${
        fullWidth ? "w-full min-w-0" : "border-l border-[#EAE6DF]"
      }`}
    >
      <div className="border-b border-[#EAE6DF] bg-[#FAF9F7] px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#F4F2EE] p-0.5">
            <button
              type="button"
              onClick={() => setInspectorTab("inspector")}
              className={`rounded-[5px] py-1 text-[11px] font-semibold transition-colors ${
                inspectorTab === "inspector"
                  ? "bg-[#B84A24] text-white"
                  : "text-[#5C5852] hover:text-[#181715]"
              }`}
            >
              Inspector
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("all")}
              className={`rounded-[5px] py-1 text-[11px] font-semibold transition-colors ${
                inspectorTab === "all"
                  ? "bg-[#B84A24] text-white"
                  : "text-[#5C5852] hover:text-[#181715]"
              }`}
            >
              All ({findings.length + aiFindings.length})
            </button>
          </div>
          {!fullWidth && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Collapse Inspector"
              aria-label="Collapse Inspector"
              className="rounded p-1 text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715]"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] p-0.5">
          <button
            type="button"
            onClick={() => onChangeIssueMode("ai")}
            className={`rounded-[4px] py-1 text-[11px] font-medium transition-colors ${
              issueMode === "ai"
                ? "bg-[#F4F2EE] font-semibold text-[#B84A24]"
                : "text-[#5C5852] hover:text-[#181715]"
            }`}
          >
            AI Hypotheses ({aiFindings.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeIssueMode("static")}
            className={`rounded-[4px] py-1 text-[11px] font-medium transition-colors ${
              issueMode === "static"
                ? "bg-[#F4F2EE] font-semibold text-[#B84A24]"
                : "text-[#5C5852] hover:text-[#181715]"
            }`}
          >
            Static Findings ({findings.length})
          </button>
        </div>

        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSeverityFilter("All")}
            className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-medium ${
              severityFilter === "All"
                ? "border-[#B84A24] bg-[#B84A24] text-white"
                : "border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] hover:bg-[#F4F2EE]"
            }`}
          >
            All ({totalInMode})
          </button>
          {SEVERITY_ORDER.map((sev) => {
            const count = activeCounts[sev] ?? 0;
            const style = SEVERITY_STYLES[sev];
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                  severityFilter === sev
                    ? `${style.badge} ring-1 ring-[#B84A24]`
                    : count > 0
                      ? style.badge
                      : "border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852]"
                }`}
              >
                {sev} ({count})
              </button>
            );
          })}
        </div>

        {issueMode === "static" && (
          <div className="mt-1.5">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as "All" | FindingCategory)}
              aria-label="Filter static findings by category"
              className="w-full rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-2 py-1 text-[11px] text-[#181715] focus:border-[#B84A24] focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  Category: {cat}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {inspectorTab === "inspector" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="max-h-52 overflow-y-auto border-b border-[#EAE6DF] divide-y divide-[#EAE6DF]">
            {issueMode === "static" ? (
              !hasAnalyzed ? (
                <div className="p-4 text-center text-xs text-[#5C5852]">
                  Run <strong>Static Scan</strong> or <strong>Complete Analysis</strong> to inspect
                  AST, Ruff, Bandit, and maintainability findings.
                </div>
              ) : filteredStatic.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#5C5852]">
                  <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-[#15803D]" />
                  No static findings match this filter.
                </div>
              ) : (
                filteredStatic.map((f) => {
                  const selected = selectedFinding?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSelectFinding(f)}
                      className={`block w-full px-3 py-2 text-left transition-colors ${
                        selected ? "bg-[#F4F2EE]" : "hover:bg-[#FAF9F7]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            SEVERITY_STYLES[f.severity].badge
                          }`}
                        >
                          {f.severity}
                        </span>
                        <span className="font-mono text-[10px] text-[#5C5852]">
                          {f.detected_by} · {f.rule_id}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px] font-medium text-[#181715]">
                        {f.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#5C5852]">
                        {f.file_path}:{f.line_number}
                      </p>
                    </button>
                  );
                })
              )
            ) : !aiAnalysis ? (
              <div className="p-4 text-center text-xs text-[#5C5852]">
                Run <strong>AI Analysis</strong> to surface logic defects and security reasoning.
              </div>
            ) : filteredAi.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#5C5852]">
                No AI findings match this severity filter.
              </div>
            ) : (
              filteredAi.map((f) => {
                const selected = selectedAiFinding?.id === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectAiFinding(f)}
                    className={`block w-full px-3 py-2 text-left transition-colors ${
                      selected ? "bg-[#F4F2EE]" : "hover:bg-[#FAF9F7]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          SEVERITY_STYLES[f.severity].badge
                        }`}
                      >
                        {f.severity}
                      </span>
                      <span className="rounded border border-[#EAE6DF] bg-[#FAF9F7] px-1.5 py-0.5 text-[10px] font-medium text-[#5C5852]">
                        {f.issue_type}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] font-medium text-[#181715]">
                      {f.title}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#5C5852]">
                      {f.file_path}:{f.line_number} · {f.confidence} confidence
                    </p>
                  </button>
                );
              })
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {issueMode === "ai" && selectedAiFinding ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        SEVERITY_STYLES[selectedAiFinding.severity].badge
                      }`}
                    >
                      {selectedAiFinding.severity}
                    </span>
                    <span className="rounded border border-[#EAE6DF] bg-[#FAF9F7] px-1.5 py-0.5 text-[10px] font-medium text-[#181715]">
                      {selectedAiFinding.issue_type}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        selectedAiFinding.linked_finding_id
                          ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#FDE68A] bg-[#FFFBEB] text-[#B54708]"
                      }`}
                    >
                      {selectedAiFinding.linked_finding_id
                        ? "Linked to Static Defect"
                        : "AI Hypothesis (Unverified)"}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#181715]">
                    {selectedAiFinding.title}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#5C5852]">
                    {selectedAiFinding.file_path}:{selectedAiFinding.line_number}
                    {selectedAiFinding.end_line &&
                    selectedAiFinding.end_line !== selectedAiFinding.line_number
                      ? `–${selectedAiFinding.end_line}`
                      : ""}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C5852]">
                    Root Cause Explanation
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#181715]">
                    {selectedAiFinding.root_cause}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C5852]">
                    Supporting Evidence &amp; Impact
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#181715]">
                    {selectedAiFinding.impact}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] p-2.5 text-[#15803D]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider">
                      Suggested Correction (Advisory)
                    </span>
                    {selectedAiFinding.suggested_patch && (
                      <button
                        type="button"
                        onClick={() =>
                          void copyPatch(selectedAiFinding.id, selectedAiFinding.suggested_patch || "")
                        }
                        className="flex items-center gap-1 rounded border border-[#BBF7D0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#15803D] hover:bg-[#FAF9F7]"
                      >
                        {copiedPatchId === selectedAiFinding.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed">
                    {selectedAiFinding.fix_suggestion}
                  </p>
                  {selectedAiFinding.suggested_patch && (
                    <pre className="mt-2 max-h-40 overflow-x-auto overflow-y-auto rounded border border-[#BBF7D0] bg-[#FFFFFF] p-2 font-mono text-[11px] leading-relaxed text-[#181715]">
                      {selectedAiFinding.suggested_patch}
                    </pre>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={onViewDiffInVerifier}
                    className="flex items-center justify-center gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-2 py-1.5 text-[11px] font-medium text-[#181715] hover:bg-[#F4F2EE]"
                  >
                    <GitCompare className="h-3 w-3 text-[#B84A24]" />
                    View Diff
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingTests}
                    onClick={() => onGenerateTestsForFile(selectedAiFinding.file_path)}
                    className="flex items-center justify-center gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-2 py-1.5 text-[11px] font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3 w-3 text-[#B84A24]" />
                    Gen Tests
                  </button>
                  <button
                    type="button"
                    onClick={onVerifyFixInVerifier}
                    className="flex items-center justify-center gap-1 rounded-[6px] bg-[#B84A24] px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-[#9C3C1B]"
                  >
                    <ClipboardCheck className="h-3 w-3" />
                    Verify Fix
                  </button>
                </div>
              </>
            ) : issueMode === "static" && selectedFinding ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        SEVERITY_STYLES[selectedFinding.severity].badge
                      }`}
                    >
                      {selectedFinding.severity}
                    </span>
                    <span className="rounded border border-[#EAE6DF] bg-[#FAF9F7] px-1.5 py-0.5 text-[10px] font-medium text-[#181715]">
                      Confirmed ({selectedFinding.detected_by})
                    </span>
                    <span className="font-mono text-[10px] text-[#5C5852]">
                      {selectedFinding.rule_id}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#181715]">
                    {selectedFinding.title}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#5C5852]">
                    {selectedFinding.file_path}:{selectedFinding.line_number}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C5852]">
                    Defect Description
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#181715]">
                    {selectedFinding.description}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] p-2.5 text-[#15803D]">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider">
                    Recommended Correction
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed">
                    {selectedFinding.recommendation}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={isGeneratingTests}
                    onClick={() => onGenerateTestsForFile(selectedFinding.file_path)}
                    className="flex items-center justify-center gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-2 py-1.5 text-[11px] font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3 w-3 text-[#B84A24]" />
                    Generate Tests
                  </button>
                  <button
                    type="button"
                    onClick={onVerifyFixInVerifier}
                    className="flex items-center justify-center gap-1 rounded-[6px] bg-[#B84A24] px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-[#9C3C1B]"
                  >
                    <ClipboardCheck className="h-3 w-3" />
                    Open Verifier
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center text-[#5C5852]">
                <AlertTriangle className="mb-2 h-5 w-5" />
                <p className="text-xs font-medium text-[#181715]">No Finding Selected</p>
                <p className="mt-1 text-[11px]">
                  Select any issue above to inspect its explanation and recommended correction.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-[#EAE6DF]">
          {issueMode === "static"
            ? filteredStatic.map((f) => {
                const expanded = expandedAllIds.has(f.id);
                return (
                  <div key={f.id} className="px-3 py-2.5 text-left">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          SEVERITY_STYLES[f.severity].badge
                        }`}
                      >
                        {f.severity}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleExpandAll(f.id)}
                        className="flex items-center gap-0.5 text-[10.5px] font-medium text-[#5C5852] hover:text-[#181715]"
                      >
                        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        {expanded ? "Hide" : "Details"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectFinding(f);
                        setInspectorTab("inspector");
                      }}
                      className="mt-1 block w-full text-left hover:text-[#B84A24]"
                    >
                      <p className="text-xs font-semibold text-[#181715]">{f.title}</p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-[#5C5852]">
                        {f.file_path}:{f.line_number} · {f.detected_by}
                      </p>
                    </button>
                    {expanded && (
                      <p className="mt-1.5 rounded border border-[#EAE6DF] bg-[#FAF9F7] p-2 text-[11px] text-[#181715]">
                        {f.description}
                      </p>
                    )}
                  </div>
                );
              })
            : filteredAi.map((f) => {
                const expanded = expandedAllIds.has(f.id);
                return (
                  <div key={f.id} className="px-3 py-2.5 text-left">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          SEVERITY_STYLES[f.severity].badge
                        }`}
                      >
                        {f.severity}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleExpandAll(f.id)}
                        className="flex items-center gap-0.5 text-[10.5px] font-medium text-[#5C5852] hover:text-[#181715]"
                      >
                        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        {expanded ? "Hide" : "Details"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectAiFinding(f);
                        setInspectorTab("inspector");
                      }}
                      className="mt-1 block w-full text-left hover:text-[#B84A24]"
                    >
                      <p className="text-xs font-semibold text-[#181715]">{f.title}</p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-[#5C5852]">
                        {f.file_path}:{f.line_number} · {f.issue_type}
                      </p>
                    </button>
                    {expanded && (
                      <p className="mt-1.5 rounded border border-[#EAE6DF] bg-[#FAF9F7] p-2 text-[11px] text-[#181715]">
                        {f.root_cause}
                      </p>
                    )}
                  </div>
                );
              })}
        </div>
      )}
    </aside>
  );
}
