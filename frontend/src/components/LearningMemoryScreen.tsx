import { Database, Info, ThumbsDown, ThumbsUp } from "lucide-react";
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
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-[#BF5428]" />
            <h1 className="text-[20px] font-semibold text-[#2A1A14]">
              Self-Learning Pattern Memory
            </h1>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#756159]">
            TestPilot AI improves subsequent analyses via persistent feedback-based retrieval (
            <code className="font-mono text-[#2A1A14]">
              {learningStats?.retrieval_method ?? "scikit-learn TF-IDF cosine similarity"}
            </code>
            ) over sandbox-verified defect corrections stored in SQLite. Groq model weights are
            never retrained.
          </p>
        </section>

        {/* Stats Row */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-3.5 shadow-card">
            <div className="text-[#756159]">Verified Patterns</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#2A1A14]">
              {learningStats?.total_verified_patterns ?? learningPatterns.length}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-3.5 shadow-card">
            <div className="text-[#756159]">Retrieved Latest Run</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#9A4A2A]">
              {learningStats?.patterns_retrieved_in_latest_analysis ?? 0}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-3.5 shadow-card">
            <div className="text-[#756159]">Pattern Reuses</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#166534]">
              {learningStats?.total_pattern_reuses ?? 0}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-3.5 shadow-card">
            <div className="text-[#756159]">Rejected Corrections</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#B91C1C]">
              {learningStats?.rejected_correction_count ?? 0}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-3.5 shadow-card">
            <div className="text-[#756159]">Cosine Threshold</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#2A1A14]">
              {learningStats?.similarity_threshold ?? 0.12}
            </div>
          </div>
        </section>

        {/* Persisted Patterns List */}
        {learningPatterns.length === 0 ? (
          <div className="flex items-center gap-2 rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-6 text-xs text-[#756159] shadow-card">
            <Info className="h-4 w-4 text-[#BF5428]" />
            No verified bug patterns stored yet. Verify a fix in the sandbox to capture a
            reusable defect pattern.
          </div>
        ) : (
          <section className="space-y-3">
            {learningPatterns.map((pat) => (
              <article
                key={pat.id}
                className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-2 py-0.5 font-semibold text-[#9A4A2A]">
                        {pat.category}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 font-semibold ${
                          pat.verification_status === "Verified for Tested Behaviour"
                            ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                            : "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
                        }`}
                      >
                        {pat.verification_status}
                      </span>
                      <span className="font-mono text-[11px] text-[#756159]">
                        Reused {pat.retrieval_count}x · Baseline failed: {pat.baseline_failed_tests}{" "}
                        → Corrected failed: {pat.corrected_failed_tests}
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold text-[#2A1A14]">{pat.pattern}</h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSubmitFeedback(pat.id, "accepted")}
                      className={`flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[11px] font-semibold ${
                        pat.user_feedback === "accepted"
                          ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                          : "border-[#F0DDD1] bg-[#FFFCF9] text-[#2A1A14] hover:bg-[#FCE8DB]"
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
                          ? "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                          : "border-[#F0DDD1] bg-[#FFFCF9] text-[#2A1A14] hover:bg-[#FCE8DB]"
                      }`}
                    >
                      <ThumbsDown className="h-3 w-3" />
                      Reject
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5">
                    <div className="text-[10.5px] font-semibold uppercase text-[#756159]">
                      Root Cause
                    </div>
                    <p className="mt-1 leading-relaxed text-[#2A1A14]">{pat.root_cause}</p>
                  </div>
                  <div className="rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8] p-2.5 text-[#166534]">
                    <div className="text-[10.5px] font-semibold uppercase">Correction Strategy</div>
                    <p className="mt-1 leading-relaxed">{pat.correction_strategy}</p>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
