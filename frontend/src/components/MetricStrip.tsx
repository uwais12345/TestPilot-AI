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
  const highAi =
    aiAnalysis?.findings.filter((f) => f.severity === "High" || f.severity === "Critical").length ??
    0;

  const hasRun = Boolean(activeTestRun);
  const newlyPassing = fixVerification?.newly_passing_tests.length ?? 0;
  const covDelta = fixVerification?.coverage_delta;

  return (
    <div className="no-print grid shrink-0 grid-cols-2 gap-2 border-b border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 sm:grid-cols-3 lg:grid-cols-5">
      <div className="min-w-0 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 shadow-card">
        <div className="truncate text-[11px] font-medium text-[#686868]">Static Findings</div>
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
          <span className="font-mono text-[14px] font-semibold text-[#242424] sm:text-[15px]">
            {staticDone ? findings.length : "Not analysed"}
          </span>
          {staticDone && (
            <span className="text-[10.5px] font-medium text-[#B42318]">
              {criticalStatic} critical
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 shadow-card">
        <div className="truncate text-[11px] font-medium text-[#686868]">AI Findings</div>
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
          <span className="font-mono text-[14px] font-semibold text-[#242424] sm:text-[15px]">
            {aiDone ? aiCount : "Not analysed"}
          </span>
          {aiDone && (
            <span className="text-[10.5px] font-medium text-[#A66B12]">
              {highAi} high/crit
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 shadow-card">
        <div className="truncate text-[11px] font-medium text-[#686868]">Tests Passed</div>
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
          <span className="font-mono text-[14px] font-semibold text-[#242424] sm:text-[15px]">
            {hasRun && activeTestRun
              ? `${activeTestRun.passed}/${activeTestRun.total_tests}`
              : "Not run"}
          </span>
          {fixVerification && newlyPassing > 0 && (
            <span className="text-[10.5px] font-medium text-[#237A45]">
              +{newlyPassing} fixed
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 shadow-card">
        <div className="truncate text-[11px] font-medium text-[#686868]">Code Coverage</div>
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
          <span className="font-mono text-[14px] font-semibold text-[#242424] sm:text-[15px]">
            {hasRun && activeTestRun && activeTestRun.coverage_percentage !== null
              ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
              : "Unavailable"}
          </span>
          {typeof covDelta === "number" && (
            <span
              className={`font-mono text-[10.5px] font-medium ${
                covDelta >= 0 ? "text-[#237A45]" : "text-[#B42318]"
              }`}
            >
              {covDelta >= 0 ? `+${covDelta.toFixed(1)}` : covDelta.toFixed(1)} pp
            </span>
          )}
        </div>
      </div>

      <div className="col-span-2 min-w-0 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 shadow-card sm:col-span-1">
        <div className="truncate text-[11px] font-medium text-[#686868]">Learned Patterns</div>
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
          <span className="font-mono text-[14px] font-semibold text-[#242424] sm:text-[15px]">
            {learningStats ? learningStats.total_verified_patterns : 0}
          </span>
          {learningStats && learningStats.total_pattern_reuses > 0 && (
            <span className="text-[10.5px] font-medium text-[#A34E2C]">
              {learningStats.total_pattern_reuses} reuses
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
