import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Database, Filter, ThumbsDown, ThumbsUp } from "lucide-react";
import type { LearningPattern, LearningStats } from "../types/api";
import {
  ActionToolbar,
  EmptyState,
  MetricCard,
  PageContainer,
  PageHeader,
  ResponsiveGrid,
  SectionCard,
} from "./layout";

interface LearningMemoryScreenProps {
  learningPatterns: LearningPattern[];
  learningStats: LearningStats | null;
  onSubmitFeedback: (patternId: string, feedback: "accepted" | "rejected") => void;
  onNavigateAction: () => void;
  actionLabel: string;
}

type StatusFilter = "All" | "Fully Verified" | "Developer Accepted" | "Partially Verified" | "Rejected";

export function LearningMemoryScreen({
  learningPatterns,
  learningStats,
  onSubmitFeedback,
  onNavigateAction,
  actionLabel,
}: LearningMemoryScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [showGlobalTechDetails, setShowGlobalTechDetails] = useState(false);
  const [expandedPatternTech, setExpandedPatternTech] = useState<Set<string>>(new Set());

  const togglePatternTech = (id: string) => {
    setExpandedPatternTech((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredPatterns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learningPatterns.filter((pat) => {
      const isFull = pat.verification_status === "Verified for Tested Behaviour";
      if (statusFilter === "Fully Verified" && !isFull) return false;
      if (statusFilter === "Developer Accepted" && pat.user_feedback !== "accepted") return false;
      if (statusFilter === "Partially Verified" && isFull) return false;
      if (statusFilter === "Rejected" && pat.user_feedback !== "rejected") return false;
      if (!q) return true;
      return (
        pat.pattern.toLowerCase().includes(q) ||
        pat.category.toLowerCase().includes(q) ||
        pat.root_cause.toLowerCase().includes(q) ||
        pat.correction_strategy.toLowerCase().includes(q) ||
        pat.fingerprint.toLowerCase().includes(q)
      );
    });
  }, [learningPatterns, searchQuery, statusFilter]);

  return (
    <PageContainer
      header={
        <PageHeader
          title="Self-Learning Defect Pattern Memory"
          description="Stores non-regressive sandbox-verified defect patterns in SQLite to surface similar correction hints during future scans. Groq LLM weights are never retrained or fine-tuned."
          actions={
            <button
              type="button"
              onClick={() => setShowGlobalTechDetails((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE]"
            >
              {showGlobalTechDetails ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#5C5852]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#5C5852]" />
              )}
              Technical Details
            </button>
          }
        />
      }
    >
      <SectionCard flush>
        <ResponsiveGrid cols={5} divided>
          <MetricCard
            label="Global Patterns"
            value={learningStats ? learningStats.total_verified_patterns : "—"}
            supporting={learningStats ? "SQLite verified index" : "Unavailable"}
          />
          <MetricCard
            label="Latest Scan Hits"
            value={learningStats ? learningStats.patterns_retrieved_in_latest_analysis : "—"}
            tone="accent"
            supporting={learningStats ? "Matched active analysis" : "Unavailable"}
          />
          <MetricCard
            label="Global Reuses"
            value={learningStats ? learningStats.total_pattern_reuses : "—"}
            tone="success"
            supporting={learningStats ? "Total prompt retrievals" : "Unavailable"}
          />
          <MetricCard
            label="Rejected Fixes"
            value={learningStats ? learningStats.rejected_correction_count : "—"}
            tone="danger"
            supporting={learningStats ? "Excluded from hints" : "Unavailable"}
          />
          <MetricCard
            label="Index Status"
            value={
              learningStats
                ? learningStats.total_verified_patterns > 0
                  ? "Active"
                  : "Empty"
                : "—"
            }
            supporting={learningStats ? "TF-IDF cosine memory" : "Unavailable"}
            className="col-span-2 sm:col-span-1"
          />
        </ResponsiveGrid>
      </SectionCard>

      {showGlobalTechDetails && (
        <SectionCard
          title="Similarity & Retrieval Configuration"
          description="Advisory local retrieval index only — Groq model weights remain static."
        >
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                Retrieval Algorithm
              </span>
              <div className="mt-1 font-mono text-[#181715]">
                {learningStats?.retrieval_method ?? "scikit-learn TF-IDF cosine similarity"}
              </div>
            </div>
            <div>
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                Cosine Similarity Threshold
              </span>
              <div className="mt-1 font-mono text-[#181715]">
                {learningStats?.similarity_threshold ?? 0.12}
              </div>
            </div>
          </div>
          {learningStats?.threshold_justification && (
            <p className="mt-3 border-t border-[#EFECE7] pt-2.5 text-[11.5px] leading-relaxed text-[#5C5852]">
              <strong className="font-medium text-[#181715]">Threshold Rationale:</strong>{" "}
              {learningStats.threshold_justification}
            </p>
          )}
        </SectionCard>
      )}

      {learningPatterns.length === 0 ? (
        <EmptyState
          icon={Database}
          title="No verified patterns stored yet"
          description="Verify a non-regressive fix inside the Docker sandbox to index its normalized bug pattern, root cause, and correction strategy for future TF-IDF retrieval."
          action={{
            label: actionLabel,
            onClick: onNavigateAction,
          }}
        />
      ) : (
        <>
          <ActionToolbar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search stored patterns, root causes, or strategies..."
            searchAriaLabel="Search stored learning patterns"
            rightSlot={
              <div className="flex flex-wrap items-center gap-1">
                <Filter className="mr-1 h-3.5 w-3.5 shrink-0 text-[#857F77]" />
                {(
                  [
                    "All",
                    "Fully Verified",
                    "Developer Accepted",
                    "Partially Verified",
                    "Rejected",
                  ] as StatusFilter[]
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[36px] sm:min-h-[32px] rounded-[5px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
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

          {filteredPatterns.length === 0 ? (
            <EmptyState
              compact
              icon={Database}
              title="No learning patterns match your filters"
              description="Reset the search query or status filter to inspect all stored verified patterns."
              action={{
                label: "Reset Filters",
                onClick: () => {
                  setSearchQuery("");
                  setStatusFilter("All");
                },
              }}
            />
          ) : (
            <SectionCard flush>
              <div className="divide-y divide-[#EFECE7]">
                {filteredPatterns.map((pat) => {
                  const isFull = pat.verification_status === "Verified for Tested Behaviour";
                  const isAccepted = pat.user_feedback === "accepted";
                  const isRejected = pat.user_feedback === "rejected";
                  const techOpen = expandedPatternTech.has(pat.id);

                  return (
                    <article key={pat.id} className="p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-[#E6E2DC] bg-[#FAF9F7] px-2 py-0.5 font-medium text-[#181715]">
                              {pat.category}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 font-medium ${
                                isFull
                                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                                  : "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]"
                              }`}
                            >
                              {isFull
                                ? "Fully Verified (All Suite Passing)"
                                : "Partially Verified (Zero Regressions)"}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 font-medium ${
                                isAccepted
                                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                  : isRejected
                                    ? "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                                    : "border-[#E6E2DC] bg-[#FAF9F7] text-[#5C5852]"
                              }`}
                            >
                              {isAccepted
                                ? "Accepted for Retrieval"
                                : isRejected
                                  ? "Excluded (Rejected)"
                                  : "Pending Developer Feedback"}
                            </span>
                            <span className="font-mono text-[11px] text-[#857F77]">
                              Reused {pat.retrieval_count}x · Failed: {pat.baseline_failed_tests} →{" "}
                              {pat.corrected_failed_tests}
                            </span>
                          </div>
                          <h2 className="mt-2 break-words text-[13.5px] font-semibold text-[#181715]">
                            {pat.pattern}
                          </h2>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isAccepted}
                            onClick={() => onSubmitFeedback(pat.id, "accepted")}
                            aria-pressed={isAccepted}
                            className={`inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] border px-3 py-1 text-[11px] font-medium transition-colors ${
                              isAccepted
                                ? "cursor-default border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                                : "border-[#E6E2DC] bg-[#FFFFFF] text-[#181715] hover:bg-[#FAF9F7]"
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            {isAccepted ? "Accepted" : isRejected ? "Switch to Accept" : "Accept"}
                          </button>
                          <button
                            type="button"
                            disabled={isRejected}
                            onClick={() => onSubmitFeedback(pat.id, "rejected")}
                            aria-pressed={isRejected}
                            className={`inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] border px-3 py-1 text-[11px] font-medium transition-colors ${
                              isRejected
                                ? "cursor-default border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                                : "border-[#E6E2DC] bg-[#FFFFFF] text-[#181715] hover:bg-[#FAF9F7]"
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            {isRejected ? "Rejected" : isAccepted ? "Switch to Reject" : "Reject"}
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-[6px] border border-[#EFECE7] bg-[#FAF9F7] p-3">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                            Root Cause
                          </div>
                          <p className="mt-1 leading-relaxed text-[#181715]">{pat.root_cause}</p>
                        </div>
                        <div className="rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#15803D]">
                            Correction Strategy
                          </div>
                          <p className="mt-1 leading-relaxed text-[#181715]">
                            {pat.correction_strategy}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#857F77]">
                        <button
                          type="button"
                          onClick={() => togglePatternTech(pat.id)}
                          className="inline-flex items-center gap-1 font-medium text-[#5C5852] hover:text-[#181715]"
                        >
                          {techOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          Technical Details
                        </button>
                        <span>Updated {new Date(pat.updated_at).toLocaleString()}</span>
                      </div>

                      {techOpen && (
                        <div className="mt-2 rounded-[6px] border border-[#EFECE7] bg-[#FAF9F7] px-3 py-2 font-mono text-[10.5px] text-[#5C5852] space-y-1">
                          <div className="break-all">Fingerprint: {pat.fingerprint}</div>
                          <div>Verification Record ID: {pat.verification_id ?? "N/A"}</div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </SectionCard>
          )}
        </>
      )}
    </PageContainer>
  );
}
