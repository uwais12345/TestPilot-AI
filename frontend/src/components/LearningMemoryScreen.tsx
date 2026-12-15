import { useMemo, useState } from "react";
import { Filter, Info, Search, ThumbsDown, ThumbsUp, X } from "lucide-react";
import type { LearningPattern, LearningStats } from "../types/api";

interface LearningMemoryScreenProps {
  learningPatterns: LearningPattern[];
  learningStats: LearningStats | null;
  onSubmitFeedback: (patternId: string, feedback: "accepted" | "rejected") => void;
}

type StatusFilter = "All" | "Sandbox Verified" | "Developer Accepted" | "Partially Verified" | "Rejected";

export function LearningMemoryScreen({
  learningPatterns,
  learningStats,
  onSubmitFeedback,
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
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card">
          <h1 className="text-[20px] sm:text-[22px] font-semibold text-[#242424]">Learning Memory</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#686868]">
            When a bug fix passes isolated sandbox testing without causing regressions, TestPilot AI saves a summary of the defect and correction strategy in SQLite. During future scans, it compares new code against stored patterns using{" "}
            <code className="font-mono text-[#242424]">
              {learningStats?.retrieval_method ?? "TF-IDF cosine similarity"}
            </code>{" "}
            to surface relevant hints.
          </p>
          <p className="mt-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 text-[11.5px] leading-relaxed text-[#242424]">
            <strong>Model Note:</strong> Underlying Groq LLM model weights are never retrained or fine-tuned. Learning works strictly via local retrieval-augmented memory; rejected and regressive corrections are excluded from retrieval.
          </p>
          {learningStats?.threshold_justification && (
            <p className="mt-2 text-[11.5px] text-[#686868]">
              <strong>Threshold Rationale:</strong> {learningStats.threshold_justification}
            </p>
          )}
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card">
            <div className="text-[#686868]">Verified Patterns</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#242424]">
              {learningStats?.total_verified_patterns ?? learningPatterns.length}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card">
            <div className="text-[#686868]">Retrieved Latest Run</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#A34E2C]">
              {learningStats?.patterns_retrieved_in_latest_analysis ?? 0}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card">
            <div className="text-[#686868]">Pattern Reuses</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#237A45]">
              {learningStats?.total_pattern_reuses ?? 0}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card">
            <div className="text-[#686868]">Rejected Corrections</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#B42318]">
              {learningStats?.rejected_correction_count ?? 0}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card">
            <div className="text-[#686868]">Cosine Threshold</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#242424]">
              {learningStats?.similarity_threshold ?? 0.12}
            </div>
          </div>
        </section>

        {learningPatterns.length > 0 && (
          <section className="flex flex-col gap-2.5 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3 sm:flex-row sm:items-center sm:justify-between shadow-card">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#686868]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patterns, root causes, or strategies..."
                aria-label="Search stored learning patterns"
                className="min-h-[40px] w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] pl-8 pr-8 py-1.5 text-xs text-[#242424] placeholder:text-[#686868] focus:border-[#A34E2C] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear pattern search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#686868] hover:text-[#242424]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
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
                  className={`min-h-[36px] sm:min-h-[30px] rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    statusFilter === st
                      ? "border-[#A34E2C] bg-[#A34E2C] text-white"
                      : "border-[#E4DED7] bg-[#FAF8F5] text-[#242424] hover:bg-[#F4F1ED]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </section>
        )}

        {learningPatterns.length === 0 ? (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-6 text-xs text-[#686868] shadow-card">
            <Info className="h-5 w-5 shrink-0 text-[#A34E2C]" />
            <div>
              <div className="font-semibold text-[#242424]">No verified bug patterns stored yet</div>
              <p className="mt-0.5 leading-relaxed">
                Run the Fix Verification sandbox on a proposed code correction. Non-regressive verified fixes are automatically indexed here for future similarity retrieval.
              </p>
            </div>
          </div>
        ) : filteredPatterns.length === 0 ? (
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-6 text-center text-xs text-[#686868] shadow-card">
            No learning patterns match the active search or status filter.
          </div>
        ) : (
          <section className="space-y-3">
            {filteredPatterns.map((pat) => (
              <article
                key={pat.id}
                className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-[#E4DED7] bg-[#FAF8F5] px-2 py-0.5 font-semibold text-[#242424]">
                        {pat.category}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 font-semibold ${
                          pat.verification_status === "Verified for Tested Behaviour"
                            ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                            : "border-[#FDE68A] bg-[#FFFBEB] text-[#A66B12]"
                        }`}
                      >
                        {pat.verification_status === "Verified for Tested Behaviour"
                          ? "Sandbox Verified (Full)"
                          : pat.verification_status}
                      </span>
                      {pat.user_feedback && (
                        <span
                          className={`rounded border px-2 py-0.5 font-semibold ${
                            pat.user_feedback === "accepted"
                              ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                              : "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                          }`}
                        >
                          {pat.user_feedback === "accepted" ? "Developer Accepted" : "Rejected"}
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-[#686868]">
                        Reused {pat.retrieval_count}x · Failed: {pat.baseline_failed_tests} →{" "}
                        {pat.corrected_failed_tests}
                      </span>
                    </div>
                    <h2 className="mt-2 break-words text-sm font-semibold text-[#242424]">{pat.pattern}</h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback(pat.id, "accepted")}
                      aria-pressed={pat.user_feedback === "accepted"}
                      className={`flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                        pat.user_feedback === "accepted"
                          ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#242424] hover:bg-[#F4F1ED]"
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback(pat.id, "rejected")}
                      aria-pressed={pat.user_feedback === "rejected"}
                      className={`flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                        pat.user_feedback === "rejected"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#242424] hover:bg-[#F4F1ED]"
                      }`}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                    <div className="text-[10.5px] font-semibold uppercase text-[#686868]">
                      Root Cause
                    </div>
                    <p className="mt-1 leading-relaxed text-[#242424]">{pat.root_cause}</p>
                  </div>
                  <div className="rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-3 text-[#237A45]">
                    <div className="text-[10.5px] font-semibold uppercase">Correction Strategy</div>
                    <p className="mt-1 leading-relaxed">{pat.correction_strategy}</p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#686868]">
                  <span className="break-all font-mono">Fingerprint: {pat.fingerprint}</span>
                  <span>
                    Updated: {new Date(pat.updated_at).toLocaleString()}
                    {pat.user_feedback ? ` (Feedback: ${pat.user_feedback})` : ""}
                  </span>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
