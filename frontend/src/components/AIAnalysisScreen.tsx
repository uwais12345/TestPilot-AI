import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AIFinding,
  AIFindingIssueType,
  AIStatusResponse,
  Project,
  SeverityLevel,
} from "../types/api";
import { SEVERITY_ORDER, SEVERITY_STYLES } from "../utils/severity";

interface AIAnalysisScreenProps {
  project: Project | null;
  aiStatus: AIStatusResponse | null;
  aiAnalysis: AIAnalysisRunResponse | null;
  isAiAnalyzing: boolean;
  onRequestAiAnalysis: () => void;
  onInspectFindingInCode: (finding: AIFinding) => void;
}

const ISSUE_TYPES: Array<"All" | AIFindingIssueType> = [
  "All",
  "Logic Bug",
  "Security Risk",
  "Edge Case",
  "Validation Gap",
  "Static Defect",
  "Maintainability",
];

export function AIAnalysisScreen({
  project,
  aiStatus,
  aiAnalysis,
  isAiAnalyzing,
  onRequestAiAnalysis,
  onInspectFindingInCode,
}: AIAnalysisScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"All" | SeverityLevel>("All");
  const [typeFilter, setTypeFilter] = useState<"All" | AIFindingIssueType>("All");
  const [expandedPatches, setExpandedPatches] = useState<Set<string>>(new Set());
  const [expandedDetails, setExpandedDetails] = useState<Set<string>>(new Set());

  const findings = aiAnalysis?.findings ?? [];

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return findings.filter((f) => {
      if (severityFilter !== "All" && f.severity !== severityFilter) return false;
      if (typeFilter !== "All" && f.issue_type !== typeFilter) return false;
      if (
        q &&
        !f.title.toLowerCase().includes(q) &&
        !f.file_path.toLowerCase().includes(q) &&
        !f.root_cause.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [findings, searchQuery, severityFilter, typeFilter]);

  const togglePatch = (id: string) => {
    setExpandedPatches((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDetails = (id: string) => {
    setExpandedDetails((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#FAF8F5] p-6 text-center text-sm text-[#686868]">
        Import or load a project from Overview to run Groq AI defect reasoning.
      </div>
    );
  }

  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <section className="flex flex-col justify-between gap-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0">
            <h1 className="text-[20px] font-semibold text-[#242424] sm:text-[22px]">AI Analysis</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#686868]">
              <span>
                Model:{" "}
                <code className="font-mono font-semibold text-[#A34E2C]">
                  {aiAnalysis?.model_used ?? aiStatus?.primary_model ?? "openai/gpt-oss-120b"}
                </code>
              </span>
              {aiAnalysis?.fallback_used && (
                <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#A66B12]">
                  Fallback used
                </span>
              )}
              {aiAnalysis && aiAnalysis.ai_analysis_id && (
                <span>
                  Latency: <strong className="text-[#242424]">{aiAnalysis.latency_ms} ms</strong> ·
                  Tokens:{" "}
                  <strong className="text-[#242424]">
                    {aiAnalysis.prompt_tokens + aiAnalysis.completion_tokens}
                  </strong>
                </span>
              )}
            </p>
            <p className="mt-1 text-[11px] text-[#686868]">
              Requires explicit source-sharing consent; automated redaction masks credentials prior
              to requests.
            </p>
          </div>

          <button
            type="button"
            disabled={isAiAnalyzing || !aiReady}
            onClick={onRequestAiAnalysis}
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAiAnalyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {isAiAnalyzing ? "Analysing with Groq..." : "Run AI Analysis"}
          </button>
        </section>

        {isAiAnalyzing && (
          <div className="space-y-3 rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#A66B12]">
            <div className="flex items-center gap-2 font-semibold">
              <Loader2 className="h-4 w-4 animate-spin" />
              Analysing source files and prioritized security findings with Groq...
            </div>
            <p className="text-[11px]">
              Automatic Retry-After backoff handles 8,000 TPM rate limits cleanly. Previous
              persisted findings remain safe if a request is aborted.
            </p>
            <div className="space-y-2 pt-1">
              <div className="h-16 animate-pulse rounded bg-[#FFFFFF]/70" />
              <div className="h-16 animate-pulse rounded bg-[#FFFFFF]/70" />
            </div>
          </div>
        )}

        {!aiReady && aiStatus?.error && (
          <div className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B42318]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">Groq Provider Unavailable</div>
              <p className="mt-0.5">{aiStatus.error}</p>
            </div>
          </div>
        )}

        {aiAnalysis?.retrieved_patterns && aiAnalysis.retrieved_patterns.length > 0 && (
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#686868]">
              <Database className="h-3.5 w-3.5 text-[#A34E2C]" />
              Retrieved Advisory Patterns ({aiAnalysis.retrieved_patterns.length})
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-3">
              {aiAnalysis.retrieved_patterns.map((pat) => (
                <div
                  key={pat.id}
                  className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#242424]">{pat.category}</span>
                    <span className="font-mono text-[11px] font-semibold text-[#237A45]">
                      sim {pat.similarity_score.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11.5px] text-[#686868]">{pat.pattern}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {aiAnalysis && aiAnalysis.status === "completed" ? (
          <>
            <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:p-5">
              <h2 className="text-[15px] font-semibold text-[#242424]">Reasoning Summary</h2>
              <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#242424]">
                {aiAnalysis.summary_text || "No narrative summary returned."}
              </p>
            </section>

            {/* Search & Filters */}
            <section className="flex flex-col gap-2.5 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#686868]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search findings by title, file, or root cause..."
                  aria-label="Search AI findings"
                  className="w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] py-2 pl-8 pr-8 text-xs text-[#242424] focus:border-[#A34E2C] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear AI findings search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#686868] hover:text-[#242424]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as "All" | SeverityLevel)}
                  aria-label="Filter AI findings by severity"
                  className="min-h-[38px] rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-2.5 py-1 text-xs text-[#242424]"
                >
                  <option value="All">All Severities ({findings.length})</option>
                  {SEVERITY_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "All" | AIFindingIssueType)}
                  aria-label="Filter AI findings by type"
                  className="min-h-[38px] rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-2.5 py-1 text-xs text-[#242424]"
                >
                  {ISSUE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t === "All" ? "All Issue Types" : t}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#242424]">
                  Findings ({filteredFindings.length} of {findings.length})
                </h2>
                <span className="text-xs text-[#686868]">
                  Displayed separately from deterministic static findings
                </span>
              </div>

              {filteredFindings.length === 0 ? (
                <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-6 text-center text-xs text-[#686868]">
                  No AI findings match the selected search or filters.
                </div>
              ) : (
                filteredFindings.map((finding) => {
                  const patchOpen = expandedPatches.has(finding.id);
                  const detailOpen = expandedDetails.has(finding.id);
                  const longExplanation =
                    finding.root_cause.length > 180 || finding.impact.length > 180;

                  return (
                    <article
                      key={finding.id}
                      className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                SEVERITY_STYLES[finding.severity].badge
                              }`}
                            >
                              {finding.severity}
                            </span>
                            <span className="rounded border border-[#E4DED7] bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#242424]">
                              {finding.issue_type}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                                finding.linked_finding_id
                                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                  : "border-[#FDE68A] bg-[#FFFBEB] text-[#A66B12]"
                              }`}
                            >
                              {finding.linked_finding_id
                                ? "Linked to Static Defect"
                                : "AI Hypothesis (Unverified)"}
                            </span>
                            <span className="text-[11px] text-[#686868]">
                              {finding.confidence} confidence
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-[14.5px] font-semibold text-[#242424]">
                            {finding.title}
                          </h3>
                          <p className="mt-0.5 font-mono text-xs text-[#686868]">
                            {finding.file_path}:{finding.line_number}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onInspectFindingInCode(finding)}
                          className="flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED]"
                        >
                          <Code2 className="h-3.5 w-3.5 text-[#A34E2C]" />
                          Inspect in Code
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                        <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#686868]">
                            Root Cause
                          </div>
                          <p
                            className={`mt-1 leading-relaxed text-[#242424] ${
                              longExplanation && !detailOpen ? "line-clamp-3" : ""
                            }`}
                          >
                            {finding.root_cause}
                          </p>
                        </div>
                        <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#686868]">
                            Evidence &amp; Impact
                          </div>
                          <p
                            className={`mt-1 leading-relaxed text-[#242424] ${
                              longExplanation && !detailOpen ? "line-clamp-3" : ""
                            }`}
                          >
                            {finding.impact}
                          </p>
                        </div>
                      </div>

                      {longExplanation && (
                        <button
                          type="button"
                          onClick={() => toggleDetails(finding.id)}
                          className="mt-1.5 text-[11.5px] font-semibold text-[#A34E2C] hover:underline"
                        >
                          {detailOpen ? "Show concise explanation" : "Expand full explanation"}
                        </button>
                      )}

                      <div className="mt-3 rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-3 text-xs text-[#237A45]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10.5px] font-semibold uppercase tracking-wider">
                            Suggested Correction (Advisory)
                          </span>
                          {finding.suggested_patch && (
                            <button
                              type="button"
                              onClick={() => togglePatch(finding.id)}
                              className="flex items-center gap-1 text-[11px] font-semibold hover:underline"
                            >
                              {patchOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              {patchOpen ? "Hide Snippet" : "View Snippet"}
                            </button>
                          )}
                        </div>
                        <p className="mt-1 leading-relaxed">{finding.fix_suggestion}</p>
                        {patchOpen && finding.suggested_patch && (
                          <pre className="mt-2 overflow-x-auto rounded border border-[#C7DEC7] bg-[#FFFFFF] p-2.5 font-mono text-[11.5px] text-[#242424]">
                            {finding.suggested_patch}
                          </pre>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </>
        ) : (
          !isAiAnalyzing && (
            <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-8 text-center text-xs text-[#686868] shadow-card">
              No AI analysis results persisted for <strong>{project.name}</strong> yet. Click{" "}
              <strong>Run AI Analysis</strong> above to inspect logic and security weaknesses.
            </div>
          )
        )}
      </div>
    </div>
  );
}
