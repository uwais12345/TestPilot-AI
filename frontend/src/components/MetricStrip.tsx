import type {
  AIAnalysisRunResponse,
  AnalysisSummary,
  Finding,
  FixVerificationResponse,
  LearningStats,
  TestRunResponse,
} from "../types/api";
import { MetricCard, ResponsiveGrid } from "./layout";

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
  const highAi =
    aiAnalysis?.findings.filter((f) => f.severity === "High" || f.severity === "Critical").length ??
    0;

  const hasRun = Boolean(activeTestRun);
  const newlyPassing = fixVerification?.newly_passing_tests.length ?? 0;
  const covDelta = fixVerification?.coverage_delta;

  return (
    <div className="no-print shrink-0 border-b border-[#E6E2DC] bg-[#FFFFFF]">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <ResponsiveGrid cols={5} divided>
          <MetricCard
            label="Static Findings"
            value={staticDone ? findings.length : "Not analysed"}
            supporting={
              staticDone && criticalStatic > 0 ? (
                <span className="text-[#B42318]">{criticalStatic} critical</span>
              ) : undefined
            }
            className="px-0 py-2 sm:px-3 sm:first:pl-0"
          />
          <MetricCard
            label="AI Findings"
            value={aiDone ? aiCount : "Not analysed"}
            supporting={
              aiDone && highAi > 0 ? (
                <span className="text-[#B54708]">{highAi} high/crit</span>
              ) : undefined
            }
            className="px-2 py-2 sm:px-3"
          />
          <MetricCard
            label="Docker Tests"
            value={
              hasRun && activeTestRun
                ? `${activeTestRun.passed}/${activeTestRun.total_tests}`
                : "Not run"
            }
            supporting={
              fixVerification && newlyPassing > 0 ? (
                <span className="text-[#15803D]">+{newlyPassing} fixed</span>
              ) : undefined
            }
            className="px-0 py-2 sm:px-3"
          />
          <MetricCard
            label="Line Coverage"
            value={
              hasRun && activeTestRun && activeTestRun.coverage_percentage !== null
                ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                : "Unavailable"
            }
            supporting={
              typeof covDelta === "number" && covDelta !== 0 ? (
                <span className={`font-mono ${covDelta > 0 ? "text-[#15803D]" : "text-[#B42318]"}`}>
                  {covDelta > 0 ? `+${covDelta.toFixed(1)}` : covDelta.toFixed(1)} pp
                </span>
              ) : undefined
            }
            className="px-2 py-2 sm:px-3"
          />
          <MetricCard
            label="Learned Patterns"
            value={learningStats ? learningStats.total_verified_patterns : "Unavailable"}
            supporting={
              learningStats && learningStats.patterns_retrieved_in_latest_analysis > 0 ? (
                <span className="text-[#B84A24]">
                  {learningStats.patterns_retrieved_in_latest_analysis} retrieved
                </span>
              ) : undefined
            }
            className="col-span-2 px-0 py-2 sm:col-span-1 sm:px-3 sm:last:pr-0"
          />
        </ResponsiveGrid>
      </div>
    </div>
  );
}
