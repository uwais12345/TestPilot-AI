import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  Loader2,
  Sparkles,
} from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AIFinding,
  AIStatusResponse,
  Project,
} from "../types/api";
import { SEVERITY_STYLES } from "../utils/severity";

interface AIAnalysisScreenProps {
  project: Project | null;
  aiStatus: AIStatusResponse | null;
  aiAnalysis: AIAnalysisRunResponse | null;
  isAiAnalyzing: boolean;
  onRequestAiAnalysis: () => void;
  onInspectFindingInCode: (finding: AIFinding) => void;
}

export function AIAnalysisScreen({
  project,
  aiStatus,
  aiAnalysis,
  isAiAnalyzing,
  onRequestAiAnalysis,
  onInspectFindingInCode,
}: AIAnalysisScreenProps) {
  const [expandedPatches, setExpandedPatches] = useState<Set<string>>(new Set());

  const togglePatch = (id: string) => {
    setExpandedPatches((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#FAF8F5] p-8 text-sm text-[#686868]">
        Import or load a project to run Groq AI defect reasoning.
      </div>
    );
  }

  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card">
          <div>
            <h1 className="text-[22px] font-semibold text-[#242424]">AI Analysis</h1>
            <p className="mt-1 text-xs text-[#686868]">
              Model:{" "}
              <code className="font-mono font-semibold text-[#A34E2C]">
                {aiAnalysis?.model_used ?? aiStatus?.primary_model ?? "openai/gpt-oss-120b"}
              </code>
              {aiAnalysis?.fallback_used && (
                <span className="ml-2 rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#A66B12]">
                  Fallback used
                </span>
              )}
              {aiAnalysis && (
                <span className="ml-3">
                  Latency: <strong className="text-[#242424]">{aiAnalysis.latency_ms} ms</strong> ·
                  Tokens:{" "}
                  <strong className="text-[#242424]">
                    {aiAnalysis.prompt_tokens + aiAnalysis.completion_tokens}
                  </strong>{" "}
                  ({aiAnalysis.prompt_tokens} in / {aiAnalysis.completion_tokens} out)
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={isAiAnalyzing || !aiReady}
            onClick={onRequestAiAnalysis}
            className="flex items-center gap-2 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAiAnalyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Run AI Analysis
          </button>
        </section>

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
              Retrieved Advisory Patterns Used in Prompt ({aiAnalysis.retrieved_patterns.length})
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

        {aiAnalysis ? (
          <>
            <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card">
              <h2 className="text-[16px] font-semibold text-[#242424]">Reasoning Summary</h2>
              <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#242424]">
                {aiAnalysis.summary_text || "No narrative summary returned."}
              </p>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#242424]">
                  AI Hypotheses &amp; Security Findings ({aiAnalysis.findings.length})
                </h2>
                <span className="text-xs text-[#686868]">
                  Displayed separately from deterministic static findings
                </span>
              </div>
              {aiAnalysis.findings.map((finding) => {
                const patchOpen = expandedPatches.has(finding.id);
                return (
                  <article
                    key={finding.id}
                    className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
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
                        <h3 className="mt-1.5 text-[15px] font-semibold text-[#242424]">
                          {finding.title}
                        </h3>
                        <p className="mt-0.5 font-mono text-xs text-[#686868]">
                          {finding.file_path}:{finding.line_number}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectFindingInCode(finding)}
                        className="flex items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED]"
                      >
                        <Code2 className="h-3.5 w-3.5 text-[#A34E2C]" />
                        Inspect in Editor
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                      <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#686868]">
                          Root Cause
                        </div>
                        <p className="mt-1 leading-relaxed text-[#242424]">{finding.root_cause}</p>
                      </div>
                      <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#686868]">
                          Evidence &amp; Impact
                        </div>
                        <p className="mt-1 leading-relaxed text-[#242424]">{finding.impact}</p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-3 text-xs text-[#237A45]">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider">
                          Recommended Correction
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
              })}
            </section>
          </>
        ) : (
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-8 text-center text-xs text-[#686868] shadow-card">
            No AI analysis results persisted for <strong>{project.name}</strong> yet.
          </div>
        )}
      </div>
    </div>
  );
}
