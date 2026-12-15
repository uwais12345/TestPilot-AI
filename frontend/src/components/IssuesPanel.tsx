import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FlaskConical,
  GitCompare,
  PanelRightClose,
  PanelRightOpen,
  ShieldAlert,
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
}: IssuesPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<"inspector" | "all">("inspector");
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

  if (collapsed) {
    return (
      <aside className="flex h-full w-10 shrink-0 flex-col items-center border-l border-[#F0DDD1] bg-[#FFF8F3] py-3">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand AI Inspector"
          aria-label="Expand AI Inspector"
          className="rounded p-1.5 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
        >
          <PanelRightOpen className="h-4 w-4" />
        </button>
        <span className="mt-4 [writing-mode:vertical-rl] text-[11px] font-semibold tracking-wider text-[#756159]">
          INSPECTOR ({findings.length + aiFindings.length})
        </span>
      </aside>
    );
  }

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-[#F0DDD1] bg-[#FFF8F3]">
      {/* Top Tabs: AI Inspector vs All Findings */}
      <div className="border-b border-[#F0DDD1] px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-[6px] bg-[#FFF1E8] p-0.5 border border-[#F0DDD1]">
            <button
              type="button"
              onClick={() => setInspectorTab("inspector")}
              className={`rounded-[5px] py-1 text-[11px] font-semibold transition-colors ${
                inspectorTab === "inspector"
                  ? "bg-[#BF5428] text-white"
                  : "text-[#756159] hover:text-[#2A1A14]"
              }`}
            >
              AI Inspector
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("all")}
              className={`rounded-[5px] py-1 text-[11px] font-semibold transition-colors ${
                inspectorTab === "all"
                  ? "bg-[#BF5428] text-white"
                  : "text-[#756159] hover:text-[#2A1A14]"
              }`}
            >
              All Findings ({findings.length + aiFindings.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse Inspector"
            aria-label="Collapse Inspector"
            className="rounded p-1 text-[#8A7870] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-mode switcher: AI vs Static */}
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-0.5">
          <button
            type="button"
            onClick={() => onChangeIssueMode("ai")}
            className={`flex items-center justify-center gap-1 rounded-[4px] py-1 text-[11px] font-medium transition-colors ${
              issueMode === "ai"
                ? "bg-[#FBE2D0] font-semibold text-[#9A4A2A]"
                : "text-[#756159] hover:text-[#2A1A14]"
            }`}
          >
            <BrainCircuit className="h-3 w-3" />
            AI Findings ({aiFindings.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeIssueMode("static")}
            className={`flex items-center justify-center gap-1 rounded-[4px] py-1 text-[11px] font-medium transition-colors ${
              issueMode === "static"
                ? "bg-[#FBE2D0] font-semibold text-[#9A4A2A]"
                : "text-[#756159] hover:text-[#2A1A14]"
            }`}
          >
            <ShieldAlert className="h-3 w-3" />
            Static ({findings.length})
          </button>
        </div>

        {/* Severity Filter Pills */}
        <div className="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSeverityFilter("All")}
            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
              severityFilter === "All"
                ? "border-[#BF5428] bg-[#BF5428] text-white"
                : "border-[#F0DDD1] bg-[#FFFCF9] text-[#756159] hover:bg-[#FCE8DB]"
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
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  severityFilter === sev
                    ? `${style.badge} ring-1 ring-[#BF5428]`
                    : count > 0
                      ? style.badge
                      : "border-[#F0DDD1] bg-[#FFFCF9] text-[#8A7870]"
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
              className="w-full rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-1 text-[11px] text-[#2A1A14] focus:border-[#BF5428] focus:outline-none"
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

      {/* Mode 1: AI Inspector Focus (Selected Finding Detail + Quick Actions) OR Mode 2: All Findings List */}
      {inspectorTab === "inspector" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Compact Findings Selector Strip */}
          <div className="max-h-52 overflow-y-auto border-b border-[#F0DDD1] divide-y divide-[#F0DDD1]">
            {issueMode === "static" ? (
              !hasAnalyzed ? (
                <div className="p-4 text-center text-xs text-[#756159]">
                  Run <strong className="font-semibold text-[#2A1A14]">Static Scan</strong> to detect
                  AST, Ruff, Bandit, and maintainability findings.
                </div>
              ) : filteredStatic.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#756159]">
                  <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-[#166534]" />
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
                        selected ? "bg-[#FBE2D0]" : "hover:bg-[#FCE8DB]"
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
                        <span className="font-mono text-[10px] text-[#756159]">
                          {f.detected_by} · {f.rule_id}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px] font-medium text-[#2A1A14]">
                        {f.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#756159]">
                        {f.file_path}:{f.line_number}
                      </p>
                    </button>
                  );
                })
              )
            ) : !aiAnalysis ? (
              <div className="p-4 text-center text-xs text-[#756159]">
                <BrainCircuit className="mx-auto mb-1.5 h-5 w-5 text-[#BF5428]" />
                Click <strong className="font-semibold text-[#2A1A14]">Run AI Analysis</strong> to
                detect logic defects and security weaknesses.
              </div>
            ) : filteredAi.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#756159]">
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
                      selected ? "bg-[#FBE2D0]" : "hover:bg-[#FCE8DB]"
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
                      <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-medium text-[#9A4A2A]">
                        {f.issue_type}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] font-medium text-[#2A1A14]">
                      {f.title}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#756159]">
                      {f.file_path}:{f.line_number} · {f.confidence} confidence
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Finding Inspector Detail */}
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
                    <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A4A2A]">
                      {selectedAiFinding.issue_type}
                    </span>
                    <span className="rounded border border-[#FEF3C7] bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                      Unverified AI Suggestion
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#2A1A14]">
                    {selectedAiFinding.title}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#756159]">
                    {selectedAiFinding.file_path} · Line {selectedAiFinding.line_number}
                    {selectedAiFinding.end_line &&
                    selectedAiFinding.end_line !== selectedAiFinding.line_number
                      ? `–${selectedAiFinding.end_line}`
                      : ""}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                    Root Cause Explanation
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#2A1A14]">
                    {selectedAiFinding.root_cause}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                    Supporting Evidence &amp; Impact
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#2A1A14]">
                    {selectedAiFinding.impact}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8] p-2.5 text-[#166534]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider">
                      Suggested Correction
                    </span>
                    {selectedAiFinding.suggested_patch && (
                      <button
                        type="button"
                        onClick={() =>
                          void copyPatch(selectedAiFinding.id, selectedAiFinding.suggested_patch || "")
                        }
                        className="flex items-center gap-1 rounded border border-[#C7DEC7] bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-[#166534] hover:bg-white"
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
                    <pre className="mt-2 max-h-40 overflow-x-auto overflow-y-auto rounded border border-[#C7DEC7] bg-[#FFFCF9] p-2 font-mono text-[11px] leading-relaxed text-[#2A1A14]">
                      {selectedAiFinding.suggested_patch}
                    </pre>
                  )}
                </div>

                {/* Actions */}
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={onViewDiffInVerifier}
                    className="flex items-center justify-center gap-1 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-1.5 text-[11px] font-medium text-[#2A1A14] hover:bg-[#FCE8DB]"
                  >
                    <GitCompare className="h-3 w-3 text-[#BF5428]" />
                    View Diff
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingTests}
                    onClick={() => onGenerateTestsForFile(selectedAiFinding.file_path)}
                    className="flex items-center justify-center gap-1 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-1.5 text-[11px] font-medium text-[#2A1A14] hover:bg-[#FCE8DB] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3 w-3 text-[#BF5428]" />
                    Gen Tests
                  </button>
                  <button
                    type="button"
                    onClick={onVerifyFixInVerifier}
                    className="flex items-center justify-center gap-1 rounded-[6px] bg-[#BF5428] px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-[#A94420]"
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
                    <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A4A2A]">
                      {selectedFinding.category}
                    </span>
                    <span className="font-mono text-[10px] text-[#756159]">
                      {selectedFinding.detected_by} · {selectedFinding.rule_id}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#2A1A14]">
                    {selectedFinding.title}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#756159]">
                    {selectedFinding.file_path} · Line {selectedFinding.line_number}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                    Defect Description
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#2A1A14]">
                    {selectedFinding.description}
                  </p>
                </div>

                <div className="rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8] p-2.5 text-[#166534]">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider">
                    Suggested Correction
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
                    className="flex items-center justify-center gap-1 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-1.5 text-[11px] font-medium text-[#2A1A14] hover:bg-[#FCE8DB] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3 w-3 text-[#BF5428]" />
                    Generate Tests
                  </button>
                  <button
                    type="button"
                    onClick={onVerifyFixInVerifier}
                    className="flex items-center justify-center gap-1 rounded-[6px] bg-[#BF5428] px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-[#A94420]"
                  >
                    <ClipboardCheck className="h-3 w-3" />
                    Open Verifier
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center text-[#756159]">
                <AlertTriangle className="mb-2 h-5 w-5 text-[#8A7870]" />
                <p className="text-xs font-medium text-[#2A1A14]">No Finding Selected</p>
                <p className="mt-1 text-[11px]">
                  Select any issue above to view root cause, evidence, and suggested correction.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Full Scrollable List View ("All Findings") */
        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-[#F0DDD1]">
          {issueMode === "static"
            ? filteredStatic.map((f) => {
                const selected = selectedFinding?.id === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onSelectFinding(f);
                      setInspectorTab("inspector");
                    }}
                    className={`block w-full px-3 py-2.5 text-left transition-colors ${
                      selected ? "bg-[#FBE2D0]" : "hover:bg-[#FCE8DB]"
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
                      <span className="font-mono text-[10px] text-[#756159]">
                        {f.detected_by} · {f.rule_id}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#2A1A14]">{f.title}</p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#756159]">
                      {f.file_path}:{f.line_number}
                    </p>
                  </button>
                );
              })
            : filteredAi.map((f) => {
                const selected = selectedAiFinding?.id === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onSelectAiFinding(f);
                      setInspectorTab("inspector");
                    }}
                    className={`block w-full px-3 py-2.5 text-left transition-colors ${
                      selected ? "bg-[#FBE2D0]" : "hover:bg-[#FCE8DB]"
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
                      <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-medium text-[#9A4A2A]">
                        {f.issue_type}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#2A1A14]">{f.title}</p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#756159]">
                      {f.file_path}:{f.line_number}
                    </p>
                  </button>
                );
              })}
        </div>
      )}
    </aside>
  );
}
