import { useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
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
      <div className="flex flex-1 items-center justify-center bg-[#FFF1E8] p-8 text-sm text-[#756159]">
        Import or load a project to run Groq AI defect reasoning.
      </div>
    );
  }

  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
          <div>
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-[#BF5428]" />
              <h1 className="text-[20px] font-semibold text-[#2A1A14]">AI Analysis</h1>
            </div>
            <p className="mt-1 text-xs text-[#756159]">
              Model:{" "}
              <code className="font-mono font-semibold text-[#9A4A2A]">
                {aiAnalysis?.model_used ?? aiStatus?.primary_model ?? "openai/gpt-oss-120b"}
              </code>
              {aiAnalysis?.fallback_used && (
                <span className="ml-2 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                  Fallback used
                </span>
              )}
              {aiAnalysis && (
                <span className="ml-3">
                  Latency: <strong className="text-[#2A1A14]">{aiAnalysis.latency_ms} ms</strong> ·
                  Tokens:{" "}
                  <strong className="text-[#2A1A14]">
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
            className="flex items-center gap-2 rounded-[6px] bg-[#BF5428] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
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
          <div className="flex items-start gap-2 rounded-[8px] border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-xs text-[#B91C1C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">Groq Provider Error</div>
              <p className="mt-0.5">{aiStatus.error}</p>
            </div>
          </div>
        )}

        {/* Retrieved Learning Context */}
        {aiAnalysis?.retrieved_patterns && aiAnalysis.retrieved_patterns.length > 0 && (
          <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9A4A2A]">
              <Database className="h-3.5 w-3.5" />
              Retrieved Advisory Memory Used in Prompt ({aiAnalysis.retrieved_patterns.length})
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-3">
              {aiAnalysis.retrieved_patterns.map((pat) => (
                <div
                  key={pat.id}
                  className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#2A1A14]">{pat.category}</span>
                    <span className="font-mono text-[11px] font-semibold text-[#166534]">
                      sim {pat.similarity_score.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11.5px] text-[#756159]">{pat.pattern}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* AI Summary */}
        {aiAnalysis ? (
          <>
            <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
              <h2 className="text-[15px] font-semibold text-[#2A1A14]">
                Executive AI Reasoning Summary
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#2A1A14]">
                {aiAnalysis.summary_text || "No narrative summary returned."}
              </p>
            </section>

            {/* AI Findings */}
            <section className="space-y-3">
              <h2 className="text-[15px] font-semibold text-[#2A1A14]">
                Detected Logic &amp; Security Findings ({aiAnalysis.findings.length})
              </h2>
              {aiAnalysis.findings.map((finding) => {
                const patchOpen = expandedPatches.has(finding.id);
                return (
                  <article
                    key={finding.id}
                    className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card"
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
                          <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-2 py-0.5 text-[11px] font-medium text-[#9A4A2A]">
                            {finding.issue_type}
                          </span>
                          <span className="text-[11px] text-[#756159]">
                            {finding.confidence} confidence
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-[15px] font-semibold text-[#2A1A14]">
                          {finding.title}
                        </h3>
                        <p className="mt-0.5 font-mono text-xs text-[#756159]">
                          {finding.file_path}:{finding.line_number}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectFindingInCode(finding)}
                        className="flex items-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 text-xs font-semibold text-[#2A1A14] hover:bg-[#FCE8DB]"
                      >
                        <Code2 className="h-3.5 w-3.5 text-[#BF5428]" />
                        Inspect in Editor
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                      <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                          Root Cause
                        </div>
                        <p className="mt-1 leading-relaxed text-[#2A1A14]">{finding.root_cause}</p>
                      </div>
                      <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                          Impact &amp; Evidence
                        </div>
                        <p className="mt-1 leading-relaxed text-[#2A1A14]">{finding.impact}</p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8] p-3 text-xs text-[#166534]">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider">
                          Suggested Correction (Unverified Suggestion)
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
                            {patchOpen ? "Hide Code Artifact" : "View Code Artifact"}
                          </button>
                        )}
                      </div>
                      <p className="mt-1 leading-relaxed">{finding.fix_suggestion}</p>
                      {patchOpen && finding.suggested_patch && (
                        <pre className="mt-2 overflow-x-auto rounded border border-[#C7DEC7] bg-[#FFFCF9] p-2.5 font-mono text-[11.5px] text-[#2A1A14]">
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
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-8 text-center text-xs text-[#756159] shadow-card">
            No AI analysis results persisted for <strong>{project.name}</strong> yet. Click{" "}
            <strong>Run AI Analysis</strong> to analyze source files with Groq.
          </div>
        )}
      </div>
    </div>
  );
}
