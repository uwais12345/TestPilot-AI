import { useMemo, useState } from "react";
import { Database, Filter, ThumbsDown, ThumbsUp } from "lucide-react";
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

type StatusFilter = "All" | "Sandbox Verified" | "Developer Accepted" | "Partially Verified" | "Rejected";

export function LearningMemoryScreen({
  learningPatterns,
  learningStats,
  onSubmitFeedback,
  onNavigateAction,
  actionLabel,
}: LearningMemoryScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");

  const filteredPatterns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learningPatterns.filter((pat) => {
      if (statusFilter === "Sandbox Verified" && pat.verification_status !== "Verified for Tested Behaviour") {
        return false;
      }
      if (statusFilter === "Developer Accepted" && pat.user_feedback !== "accepted") {
        return false;
      }
      if (
        statusFilter === "Partially Verified" &&
        pat.verification_status === "Verified for Tested Behaviour"
      ) {
        return false;
      }
      if (statusFilter === "Rejected" && pat.user_feedback !== "rejected") {
        return false;
      }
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
          description={
            <>
              Retrieves non-regressive sandbox-verified fixes via{" "}
              <code className="font-mono text-[#181715]">
                {learningStats?.retrieval_method ?? "TF-IDF cosine similarity"}
              </code>{" "}
              from SQLite to guide future scans. Underlying Groq LLM model weights are never retrained.
            </>
          }
        />
      }
    >
      <SectionCard flush>
        <ResponsiveGrid cols={5} divided>
          <MetricCard
            label="Stored Patterns"
            value={learningStats?.total_verified_patterns ?? learningPatterns.length}
          />
          <MetricCard
            label="Retrieved Latest"
            value={learningStats?.patterns_retrieved_in_latest_analysis ?? 0}
            tone="accent"
          />
          <MetricCard
            label="Total Reuses"
            value={learningStats?.total_pattern_reuses ?? 0}
            tone="success"
          />
          <MetricCard
            label="Rejected Fixes"
            value={learningStats?.rejected_correction_count ?? 0}
            tone="danger"
          />
          <MetricCard
            label="Cosine Threshold"
            value={learningStats?.similarity_threshold ?? 0.12}
            className="col-span-2 sm:col-span-1"
          />
        </ResponsiveGrid>
      </SectionCard>

      {learningStats?.threshold_justification && (
        <div className="rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-4 py-2.5 text-[11.5px] text-[#5C5852]">
          <strong className="font-medium text-[#181715]">Threshold Rationale:</strong>{" "}
          {learningStats.threshold_justification}
        </div>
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
            searchPlaceholder="Search stored patterns, root causes, or fingerprints..."
            searchAriaLabel="Search stored learning patterns"
            rightSlot={
              <div className="flex flex-wrap items-center gap-1">
                <Filter className="mr-1 h-3.5 w-3.5 shrink-0 text-[#857F77]" />
                {(
                  [
                    "All",
                    "Sandbox Verified",
                    "Developer Accepted",
                    "Partially Verified",
                    "Rejected",
                  ] as StatusFilter[]
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[32px] rounded-[5px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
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
                {filteredPatterns.map((pat) => (
                  <article key={pat.id} className="p-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-[#E6E2DC] bg-[#FAF9F7] px-2 py-0.5 font-medium text-[#181715]">
                            {pat.category}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 font-medium ${
                              pat.verification_status === "Verified for Tested Behaviour"
                                ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                                : "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]"
                            }`}
                          >
                            {pat.verification_status === "Verified for Tested Behaviour"
                              ? "Sandbox Verified"
                              : pat.verification_status}
                          </span>
                          {pat.user_feedback && (
                            <span
                              className={`rounded border px-2 py-0.5 font-medium ${
                                pat.user_feedback === "accepted"
                                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                  : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                              }`}
                            >
                              {pat.user_feedback === "accepted" ? "Accepted" : "Rejected"}
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-[#857F77]">
                            Reused {pat.retrieval_count}x · Failed: {pat.baseline_failed_tests} →{" "}
                            {pat.corrected_failed_tests}
                          </span>
                        </div>
                        <h2 className="mt-2 break-words text-[13.5px] font-semibold text-[#181715]">
                          {pat.pattern}
                        </h2>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSubmitFeedback(pat.id, "accepted")}
                          aria-pressed={pat.user_feedback === "accepted"}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-3 py-1 text-[11px] font-medium transition-colors ${
                            pat.user_feedback === "accepted"
                              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                              : "border-[#E6E2DC] bg-[#FFFFFF] text-[#181715] hover:bg-[#FAF9F7]"
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => onSubmitFeedback(pat.id, "rejected")}
                          aria-pressed={pat.user_feedback === "rejected"}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-3 py-1 text-[11px] font-medium transition-colors ${
                            pat.user_feedback === "rejected"
                              ? "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                              : "border-[#E6E2DC] bg-[#FFFFFF] text-[#181715] hover:bg-[#FAF9F7]"
                          }`}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          Reject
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
                        <p className="mt-1 leading-relaxed text-[#181715]">{pat.correction_strategy}</p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#857F77]">
                      <span className="break-all font-mono">Fingerprint: {pat.fingerprint}</span>
                      <span>Updated {new Date(pat.updated_at).toLocaleString()}</span>
                    </div>
                  </article>
                ))}
              </div>
            </SectionCard>
          )}
        </>
      )}
    </PageContainer>
  );
}
