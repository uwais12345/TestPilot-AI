import { Info, ThumbsDown, ThumbsUp } from "lucide-react";
import type { LearningPattern, LearningStats } from "../types/api";

interface LearningMemoryScreenProps {
  learningPatterns: LearningPattern[];
  learningStats: LearningStats | null;
  onSubmitFeedback: (patternId: string, feedback: "accepted" | "rejected") => void;
}

export function LearningMemoryScreen({
  learningPatterns,
  learningStats,
  onSubmitFeedback,
}: LearningMemoryScreenProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card">
          <h1 className="text-[22px] font-semibold text-[#242424]">Learning Memory</h1>
          <p className="mt-1 text-xs leading-relaxed text-[#686868]">
            Feedback-based retrieval via{" "}
            <code className="font-mono text-[#242424]">
              {learningStats?.retrieval_method ?? "scikit-learn TF-IDF cosine similarity"}
            </code>{" "}
            over sandbox-verified corrections persisted in SQLite. Groq model weights are never
            retrained; rejected and regressive corrections are excluded from retrieval.
          </p>
          {learningStats?.threshold_justification && (
            <p className="mt-1.5 text-[11.5px] text-[#686868]">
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
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-3.5 shadow-card">
            <div className="text-[#686868]">Cosine Threshold</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#242424]">
              {learningStats?.similarity_threshold ?? 0.12}
            </div>
          </div>
        </section>

        {learningPatterns.length === 0 ? (
          <div className="flex items-center gap-2 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-6 text-xs text-[#686868] shadow-card">
            <Info className="h-4 w-4 text-[#A34E2C]" />
            No verified bug patterns stored yet. Verify a non-regressive fix in sandbox to record a
            reusable pattern.
          </div>
        ) : (
          <section className="space-y-3">
            {learningPatterns.map((pat) => (
              <article
                key={pat.id}
                className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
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
                    <h2 className="mt-2 text-sm font-semibold text-[#242424]">{pat.pattern}</h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback(pat.id, "accepted")}
                      className={`flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[11px] font-semibold ${
                        pat.user_feedback === "accepted"
                          ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#242424] hover:bg-[#F4F1ED]"
                      }`}
                    >
                      <ThumbsUp className="h-3 w-3" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback(pat.id, "rejected")}
                      className={`flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[11px] font-semibold ${
                        pat.user_feedback === "rejected"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#242424] hover:bg-[#F4F1ED]"
                      }`}
                    >
                      <ThumbsDown className="h-3 w-3" />
                      Reject
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-2.5">
                    <div className="text-[10.5px] font-semibold uppercase text-[#686868]">
                      Root Cause
                    </div>
                    <p className="mt-1 leading-relaxed text-[#242424]">{pat.root_cause}</p>
                  </div>
                  <div className="rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-2.5 text-[#237A45]">
                    <div className="text-[10.5px] font-semibold uppercase">Correction Strategy</div>
                    <p className="mt-1 leading-relaxed">{pat.correction_strategy}</p>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between text-[10.5px] text-[#686868]">
                  <span>Fingerprint: {pat.fingerprint}</span>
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
