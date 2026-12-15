import { useMemo, useState } from "react";
import {
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Database,
  FolderOpen,
  Loader2,
  ShieldCheck,
  Sparkles,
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
import {
  ActionToolbar,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  SectionCard,
} from "./layout";

interface AIAnalysisScreenProps {
  project: Project | null;
  aiStatus: AIStatusResponse | null;
  aiAnalysis: AIAnalysisRunResponse | null;
  isAiAnalyzing: boolean;
  onRequestAiAnalysis: () => void;
  onInspectFindingInCode: (finding: AIFinding) => void;
  onNavigateOverview: () => void;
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
  onNavigateOverview,
}: AIAnalysisScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"All" | SeverityLevel>("All");
  const [typeFilter, setTypeFilter] = useState<"All" | AIFindingIssueType>("All");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [mobileExpandedIds, setMobileExpandedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPatterns, setShowPatterns] = useState(false);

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

  const activeFinding =
    filteredFindings.find((f) => f.id === selectedFindingId) ?? filteredFindings[0] ?? null;

  if (!project) {
    return (
      <PageContainer
        header={
          <PageHeader
            title="AI Defect & Security Reasoning"
            description="Semantic reasoning across redacted Python modules with Groq structured JSON."
          />
        }
      >
        <EmptyState
          icon={BrainCircuit}
          title="No project selected"
          description="Import a Python repository, upload a ZIP archive, or load the Buggy Store demo project to start Groq AI defect analysis."
          action={{
            label: "Go to Overview",
            icon: FolderOpen,
            onClick: onNavigateOverview,
          }}
        />
      </PageContainer>
    );
  }

  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);
  const retrievedPatterns = aiAnalysis?.retrieved_patterns ?? [];
  const tokenTotal = (aiAnalysis?.prompt_tokens ?? 0) + (aiAnalysis?.completion_tokens ?? 0);

  const copyPatch = async (id: string, patch: string) => {
    try {
      await navigator.clipboard.writeText(patch);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const toggleMobileExpand = (id: string) => {
    setMobileExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const notices = (
    <>
      {!aiReady && (
        <ErrorState
          tone="warning"
          message={`Groq AI unavailable: ${aiStatus?.error || "Check GROQ_API_KEY configuration in backend/.env."}`}
        />
      )}
      {isAiAnalyzing && (
        <LoadingState
          variant="cards"
          message="Running structured Groq reasoning across redacted modules (automatic backoff handles 8,000 TPM rate limits)..."
        />
      )}
      {aiAnalysis?.summary_text && (
        <SectionCard flush>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
            <p className="min-w-0 flex-1 leading-relaxed text-[#5C5852]">
              <strong className="font-medium text-[#181715]">Summary:</strong> {aiAnalysis.summary_text}
            </p>
            {retrievedPatterns.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPatterns((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#E6E2DC] bg-[#FAF9F7] px-2.5 py-1 text-[11px] font-medium text-[#181715] hover:bg-[#F4F2EE]"
              >
                <Database className="h-3 w-3 text-[#B84A24]" />
                {retrievedPatterns.length} memory hint{retrievedPatterns.length > 1 ? "s" : ""}
                {showPatterns ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>
            )}
          </div>
          {showPatterns && retrievedPatterns.length > 0 && (
            <div className="border-t border-[#EFECE7] bg-[#FAF9F7] px-4 py-2.5 text-[11.5px]">
              <div className="mb-1.5 font-medium text-[#181715]">
                Advisory TF-IDF Memory Patterns Retrieved (non-authoritative)
              </div>
              <div className="flex flex-wrap gap-2">
                {retrievedPatterns.map((rp) => (
                  <span
                    key={rp.id}
                    className="rounded border border-[#E6E2DC] bg-[#FFFFFF] px-2 py-1 text-[#5C5852]"
                  >
                    <strong className="text-[#181715]">{rp.category}</strong> ·{" "}
                    <span className="font-mono text-[#B84A24]">{rp.similarity_score.toFixed(2)}</span> ·{" "}
                    {rp.pattern}
                  </span>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      )}
    </>
  );

  const header = (
    <PageHeader
      title="AI Defect & Security Reasoning"
      badge={
        aiAnalysis?.model_used ? (
          <span className="rounded-[5px] border border-[#E6E2DC] bg-[#FAF9F7] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5C5852]">
            {aiAnalysis.model_used}
          </span>
        ) : undefined
      }
      meta={
        <>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" />
            Secrets redacted before Groq request · Explicit consent enforced
          </span>
          {aiAnalysis && (
            <span className="font-mono text-[#857F77]">
              {findings.length} findings · {tokenTotal.toLocaleString()} tokens
            </span>
          )}
        </>
      }
      actions={
        <button
          type="button"
          disabled={isAiAnalyzing || !aiReady}
          onClick={onRequestAiAnalysis}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:opacity-50"
        >
          {isAiAnalyzing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {isAiAnalyzing ? "Reasoning..." : aiAnalysis ? "Re-run AI Scan" : "Run AI Analysis"}
        </button>
      }
    />
  );

  if (!aiAnalysis) {
    return (
      <PageContainer header={header} notices={!aiReady ? notices : undefined}>
        {isAiAnalyzing ? (
          <LoadingState
            variant="split"
            message="Running structured Groq reasoning across redacted modules (automatic backoff handles 8,000 TPM rate limits)..."
          />
        ) : (
          <EmptyState
            icon={BrainCircuit}
            title="No AI analysis executed yet"
            description="Static analysis already checks AST structure, Ruff rules, and Bandit security patterns. Run Groq AI reasoning to diagnose multi-line logic bugs, edge cases, and validation gaps."
            action={{
              label: "Consent & Start AI Analysis",
              icon: Sparkles,
              disabled: !aiReady || isAiAnalyzing,
              onClick: onRequestAiAnalysis,
            }}
          />
        )}
      </PageContainer>
    );
  }

  return (
    <PageContainer header={header} notices={!aiReady || isAiAnalyzing ? notices : undefined}>
      {aiAnalysis.summary_text && (
        <div className="border-b border-[#EAE6DF] pb-4 text-[13px]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="min-w-0 flex-1 leading-relaxed text-[#5C5852]">
              <strong className="font-semibold text-[#181715]">Summary:</strong>{" "}
              {aiAnalysis.summary_text}
            </p>
            {retrievedPatterns.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPatterns((v) => !v)}
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-2.5 py-1 text-[11.5px] font-medium text-[#181715] hover:bg-[#F4F2EE]"
              >
                <Database className="h-3.5 w-3.5 text-[#B84A24]" />
                {retrievedPatterns.length} memory hint{retrievedPatterns.length > 1 ? "s" : ""}
                {showPatterns ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
          {showPatterns && retrievedPatterns.length > 0 && (
            <div className="mt-3 pt-2.5 text-[12px]">
              <div className="mb-1.5 font-medium text-[#181715]">
                Advisory TF-IDF Memory Patterns Retrieved (non-authoritative)
              </div>
              <div className="flex flex-wrap gap-2">
                {retrievedPatterns.map((rp) => (
                  <span
                    key={rp.id}
                    className="rounded-[5px] border border-[#EAE6DF] bg-[#FFFFFF] px-2.5 py-1 text-[#5C5852]"
                  >
                    <strong className="text-[#181715]">{rp.category}</strong> ·{" "}
                    <span className="font-mono text-[#B84A24]">
                      {rp.similarity_score.toFixed(2)}
                    </span>{" "}
                    · {rp.pattern}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <ActionToolbar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Filter AI findings by title, file, or root cause..."
        searchAriaLabel="Filter AI findings"
        rightSlot={
          <>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as "All" | SeverityLevel)}
              aria-label="Filter by severity"
              className="min-h-[38px] sm:min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-2.5 text-xs text-[#181715] focus:border-[#B84A24] focus:outline-none"
            >
              <option value="All">All severities ({findings.length})</option>
              {SEVERITY_ORDER.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "All" | AIFindingIssueType)}
              aria-label="Filter by issue type"
              className="min-h-[38px] sm:min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-2.5 text-xs text-[#181715] focus:border-[#B84A24] focus:outline-none"
            >
              {ISSUE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === "All" ? "All types" : t}
                </option>
              ))}
            </select>
          </>
        }
      />

      {filteredFindings.length === 0 ? (
        <EmptyState
          compact
          icon={BrainCircuit}
          title="No AI findings match your filters"
          description="Clear search or severity filters to inspect all findings returned by Groq."
          action={{
            label: "Reset Filters",
            onClick: () => {
              setSearchQuery("");
              setSeverityFilter("All");
              setTypeFilter("All");
            },
          }}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="overflow-hidden rounded-[8px] border border-[#EAE6DF] bg-[#FFFFFF] divide-y divide-[#EFECE7] lg:col-span-5">
            {filteredFindings.map((f) => {
              const isSelected = activeFinding?.id === f.id;
              const mobileOpen = mobileExpandedIds.has(f.id);
              const style = SEVERITY_STYLES[f.severity];
              return (
                <div key={f.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFindingId(f.id);
                      toggleMobileExpand(f.id);
                    }}
                    className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors ${
                      isSelected ? "lg:bg-[#FDF3EF]" : "hover:bg-[#FAF9F7]"
                    }`}
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[12.5px] font-semibold text-[#181715] leading-snug">
                          {f.title}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${style.badge}`}
                        >
                          {f.severity}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#857F77]">
                        <span className="truncate font-mono text-[#5C5852]">
                          {f.file_path}:{f.line_number}
                        </span>
                        <span>·</span>
                        <span>{f.issue_type}</span>
                        <span>·</span>
                        <span className={f.linked_finding_id ? "text-[#15803D]" : "text-[#B54708]"}>
                          {f.linked_finding_id ? "Static Linked" : "AI Hypothesis"}
                        </span>
                      </div>
                    </div>
                  </button>

                  {mobileOpen && (
                    <div className="border-t border-[#EFECE7] bg-[#FAF9F7] px-3.5 py-3 text-xs space-y-2.5 lg:hidden">
                      <div>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                          Root Cause
                        </div>
                        <p className="mt-0.5 leading-relaxed text-[#181715]">{f.root_cause}</p>
                      </div>
                      <div>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                          Suggested Correction
                        </div>
                        <p className="mt-0.5 leading-relaxed text-[#15803D]">{f.fix_suggestion}</p>
                      </div>
                      {f.suggested_patch && (
                        <pre className="overflow-x-auto rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] p-2.5 font-mono text-[11px] text-[#181715]">
                          {f.suggested_patch}
                        </pre>
                      )}
                      <button
                        type="button"
                        onClick={() => onInspectFindingInCode(f)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715]"
                      >
                        <Code2 className="h-3.5 w-3.5 text-[#B84A24]" />
                        Open in Code Workspace
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {activeFinding && (
            <div className="hidden lg:flex lg:col-span-7 lg:sticky lg:top-0 lg:max-h-[calc(100vh-195px)] flex-col overflow-y-auto rounded-[8px] border border-[#EAE6DF] bg-[#FFFFFF]">
              <div className="flex items-start justify-between gap-3 border-b border-[#EFECE7] px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                        SEVERITY_STYLES[activeFinding.severity].badge
                      }`}
                    >
                      {activeFinding.severity}
                    </span>
                    <span className="rounded bg-[#F4F2EE] px-2 py-0.5 text-[10.5px] font-medium text-[#5C5852]">
                      {activeFinding.issue_type}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10.5px] font-medium ${
                        activeFinding.linked_finding_id
                          ? "bg-[#F0FDF4] text-[#15803D]"
                          : "bg-[#FFFAEB] text-[#B54708]"
                      }`}
                    >
                      {activeFinding.linked_finding_id
                        ? "Linked to Static Defect"
                        : "AI Hypothesis (Unverified)"}
                    </span>
                    <span className="font-mono text-[11px] text-[#857F77]">
                      Confidence: {activeFinding.confidence}
                    </span>
                  </div>
                  <h2 className="mt-2.5 text-[16px] font-semibold text-[#181715]">
                    {activeFinding.title}
                  </h2>
                  <div className="mt-0.5 font-mono text-[12px] text-[#B84A24]">
                    {activeFinding.file_path}:{activeFinding.line_number}
                    {activeFinding.end_line && activeFinding.end_line !== activeFinding.line_number
                      ? `–${activeFinding.end_line}`
                      : ""}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectFindingInCode(activeFinding)}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:border-[#B84A24] hover:text-[#B84A24]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Inspect Code
                </button>
              </div>

              <div className="divide-y divide-[#EFECE7] px-5 text-[13px]">
                <div className="py-4">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#857F77]">
                    Root Cause Analysis
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[#181715]">{activeFinding.root_cause}</p>
                </div>

                <div className="py-4">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#857F77]">
                    Observed / Potential Impact
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[#5C5852]">{activeFinding.impact}</p>
                </div>

                <div className="py-4">
                  <div className="border-l-2 border-[#15803D] pl-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#15803D]">
                      Recommended Correction
                    </div>
                    <p className="mt-1 leading-relaxed text-[#181715]">
                      {activeFinding.fix_suggestion}
                    </p>
                  </div>
                </div>

                {activeFinding.suggested_patch && (
                  <div className="py-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#857F77]">
                        Suggested Patch (Read-Only Advisory)
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyPatch(activeFinding.id, activeFinding.suggested_patch!)}
                        className="inline-flex items-center gap-1 rounded-[5px] border border-[#EAE6DF] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#5C5852] hover:bg-[#FAF9F7]"
                      >
                        {copiedId === activeFinding.id ? (
                          <>
                            <Check className="h-3 w-3 text-[#15803D]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy snippet
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="max-h-64 overflow-auto rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-3 font-mono text-[12px] leading-relaxed text-[#181715]">
                      {activeFinding.suggested_patch}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
}
