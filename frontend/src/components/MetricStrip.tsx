import { Bug, Code2, Database, FlaskConical, Gauge } from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AnalysisSummary,
  Finding,
  FixVerificationResponse,
  LearningStats,
  TestRunResponse,
} from "../types/api";

interface MetricStripProps {
  summary: AnalysisSummary | null;
  findings: Finding[];
  aiAnalysis: AIAnalysisRunResponse | null;
  activeTestRun: TestRunResponse | null;
  fixVerification: FixVerificationResponse | null;
  learningStats: LearningStats | null;
}

export function MetricStrip({
  summary,
  findings,
  aiAnalysis,
  activeTestRun,
  fixVerification,
  learningStats,
}: MetricStripProps) {
  const staticDone = summary?.status === "completed";
  const criticalStatic = findings.filter((f) => f.severity === "Critical").length;

  const aiDone = aiAnalysis?.status === "completed";
  const aiCount = aiAnalysis?.findings.length ?? 0;
  const highAi = aiAnalysis?.findings.filter((f) => f.severity === "High" || f.severity === "Critical").length ?? 0;

  const hasRun = Boolean(activeTestRun);
  const newlyPassing = fixVerification?.newly_passing_tests.length ?? 0;
  const covDelta = fixVerification?.coverage_delta;

  return (
    <div className="no-print grid shrink-0 grid-cols-2 gap-2.5 border-b border-[#F0DDD1] bg-[#FFF1E8] px-3 py-2 md:grid-cols-5">
      <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] px-3 py-2 shadow-card">
        <div className="flex items-center justify-between text-[11.5px] font-medium text-[#756159]">
          <span>Static Findings</span>
          <Code2 className="h-3.5 w-3.5 text-[#9A4A2A]" />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[16px] font-bold text-[#2A1A14]">
            {staticDone ? findings.length : "Not analysed"}
          </span>
          {staticDone && (
            <span className="text-[11px] font-medium text-[#B91C1C]">
              {criticalStatic} critical
            </span>
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] px-3 py-2 shadow-card">
        <div className="flex items-center justify-between text-[11.5px] font-medium text-[#756159]">
          <span>AI Findings</span>
          <Bug className="h-3.5 w-3.5 text-[#BF5428]" />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[16px] font-bold text-[#2A1A14]">
            {aiDone ? aiCount : "Not analysed"}
          </span>
          {aiDone && (
            <span className="text-[11px] font-medium text-[#B45309]">
              {highAi} high/critical
            </span>
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] px-3 py-2 shadow-card">
        <div className="flex items-center justify-between text-[11.5px] font-medium text-[#756159]">
          <span>Tests Passed</span>
          <FlaskConical className="h-3.5 w-3.5 text-[#166534]" />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[16px] font-bold text-[#2A1A14]">
            {hasRun && activeTestRun
              ? `${activeTestRun.passed}/${activeTestRun.total_tests}`
              : "Not executed"}
          </span>
          {fixVerification && newlyPassing > 0 && (
            <span className="text-[11px] font-medium text-[#166534]">
              +{newlyPassing} fixed
            </span>
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] px-3 py-2 shadow-card">
        <div className="flex items-center justify-between text-[11.5px] font-medium text-[#756159]">
          <span>Code Coverage</span>
          <Gauge className="h-3.5 w-3.5 text-[#1D4ED8]" />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[16px] font-bold text-[#2A1A14]">
            {hasRun && activeTestRun?.coverage_percentage !== null && activeTestRun?.coverage_percentage !== undefined
              ? `${activeTestRun.coverage_percentage}%`
              : hasRun
                ? "Unavailable"
                : "Not executed"}
          </span>
          {covDelta !== null && covDelta !== undefined && (
            <span className="text-[11px] font-medium text-[#166534]">
              {covDelta >= 0 ? `+${covDelta}` : covDelta} pp
            </span>
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] px-3 py-2 shadow-card col-span-2 md:col-span-1">
        <div className="flex items-center justify-between text-[11.5px] font-medium text-[#756159]">
          <span>Learned Patterns</span>
          <Database className="h-3.5 w-3.5 text-[#9A4A2A]" />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[16px] font-bold text-[#2A1A14]">
            {learningStats ? learningStats.total_verified_patterns : 0}
          </span>
          <span className="text-[11px] text-[#756159]">
            {learningStats ? `${learningStats.total_pattern_reuses} reuses` : "verified"}
          </span>
        </div>
      </div>
    </div>
  );
}
