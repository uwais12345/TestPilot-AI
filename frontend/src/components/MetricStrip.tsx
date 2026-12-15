import type { ReactNode } from "react";
import type {
  AIAnalysisRunResponse,
  AnalysisSummary,
  Finding,
  FixVerificationResponse,
  LearningStats,
  TestRunResponse,
} from "../types/api";
import { MetricCard } from "./layout";

interface MetricStripProps {
  summary: AnalysisSummary | null;
  findings: Finding[];
  aiAnalysis: AIAnalysisRunResponse | null;
  activeTestRun: TestRunResponse | null;
  fixVerification: FixVerificationResponse | null;
  learningStats: LearningStats | null;
  isAnalyzing?: boolean;
  isAiAnalyzing?: boolean;
  isRunningTests?: boolean;
}

/**
 * Compact 5-column enterprise summary bar fixed across all project-specific modules.
 * Displays an em dash (—) with descriptive status whenever a stage has not run or
 * data is unavailable, never conflating missing measurements with zero defects.
 */
export function MetricStrip({
  summary,
  findings,
  aiAnalysis,
  activeTestRun,
  fixVerification,
  learningStats,
  isAnalyzing = false,
  isAiAnalyzing = false,
  isRunningTests = false,
}: MetricStripProps) {
  // 1. Static Analysis metrics
  const staticDone = summary?.status === "completed";
  const staticRunning = isAnalyzing || summary?.status === "running";
  const staticFailed = summary?.status === "failed";
  const criticalStatic = findings.filter((f) => f.severity === "Critical").length;
  const highStatic = findings.filter((f) => f.severity === "High").length;

  let staticValue: string | number = "—";
  let staticTone: "default" | "accent" | "success" | "danger" = "default";
  let staticSupporting: ReactNode = "Not analysed";

  if (staticRunning) {
    staticSupporting = "Scanning source...";
  } else if (staticFailed) {
    staticTone = "danger";
    staticSupporting = <span className="text-[#B42318]">Analysis failed</span>;
  } else if (staticDone) {
    staticValue = findings.length;
    if (criticalStatic > 0) {
      staticTone = "danger";
      staticSupporting = (
        <span className="text-[#B42318]">
          {criticalStatic} critical{highStatic > 0 ? ` · ${highStatic} high` : ""}
        </span>
      );
    } else if (highStatic > 0) {
      staticTone = "accent";
      staticSupporting = <span className="text-[#B54708]">{highStatic} high severity</span>;
    } else if (findings.length === 0) {
      staticTone = "success";
      staticSupporting = <span className="text-[#15803D]">No static defects</span>;
    } else {
      staticSupporting = `${summary.measured_metrics.total_python_files} files scanned`;
    }
  }

  // 2. AI Analysis metrics
  const aiDone = aiAnalysis?.status === "completed";
  const aiRunning = isAiAnalyzing || aiAnalysis?.status === "running";
  const aiFailed = aiAnalysis?.status === "failed";
  const aiCount = aiAnalysis?.findings.length ?? 0;
  const critAi = aiAnalysis?.findings.filter((f) => f.severity === "Critical").length ?? 0;
  const highAi = aiAnalysis?.findings.filter((f) => f.severity === "High").length ?? 0;

  let aiValue: string | number = "—";
  let aiTone: "default" | "accent" | "success" | "danger" = "default";
  let aiSupporting: ReactNode = "Not analysed";

  if (aiRunning) {
    aiSupporting = "Running AI scan...";
  } else if (aiFailed) {
    aiTone = "danger";
    aiSupporting = <span className="text-[#B42318]">AI scan failed</span>;
  } else if (aiDone) {
    aiValue = aiCount;
    if (critAi > 0) {
      aiTone = "danger";
      aiSupporting = (
        <span className="text-[#B42318]">
          {critAi} critical{highAi > 0 ? ` · ${highAi} high` : ""}
        </span>
      );
    } else if (highAi > 0) {
      aiTone = "accent";
      aiSupporting = <span className="text-[#B54708]">{highAi} high severity</span>;
    } else if (aiCount === 0) {
      aiTone = "success";
      aiSupporting = <span className="text-[#15803D]">No AI findings</span>;
    } else {
      aiSupporting = aiAnalysis?.model_used ?? "AI scan complete";
    }
  }

  // Only pair fixVerification with the active baseline test run it measured against
  const activeVerification =
    fixVerification && (!activeTestRun || fixVerification.baseline_run_id === activeTestRun.id)
      ? fixVerification
      : null;

  const newlyPassing = activeVerification?.newly_passing_tests.length ?? 0;
  const regressedCount = activeVerification?.regressed_tests.length ?? 0;
  const covDelta = activeVerification?.coverage_delta;

  // 3. Docker Tests (baseline vs corrected sandbox comparison)
  let testsValue: string | number = "—";
  let testsTone: "default" | "accent" | "success" | "danger" = "default";
  let testsSupporting: ReactNode = "Not executed";

  if (isRunningTests && !activeTestRun) {
    testsSupporting = "Executing suite...";
  } else if (activeTestRun) {
    if (activeTestRun.total_tests === 0) {
      testsValue = "0/0";
      testsTone = activeTestRun.errors > 0 ? "danger" : "default";
      testsSupporting =
        activeTestRun.errors > 0 ? (
          <span className="text-[#B42318]">Collection error</span>
        ) : (
          "No tests collected"
        );
    } else {
      const failTotal = activeTestRun.failed + activeTestRun.errors;
      testsValue = `${activeTestRun.passed}/${activeTestRun.total_tests}`;

      if (activeVerification) {
        const correctedTotal =
          activeVerification.corrected_passed + activeVerification.corrected_failed;
        if (regressedCount > 0) {
          testsTone = "danger";
          testsSupporting = (
            <span className="text-[#B42318]">
              Baseline · {regressedCount} regression{regressedCount > 1 ? "s" : ""}
            </span>
          );
        } else if (newlyPassing > 0) {
          testsTone = "success";
          testsSupporting = (
            <span className="text-[#15803D]">
              Baseline · Sandbox {activeVerification.corrected_passed}/{correctedTotal} (+
              {newlyPassing})
            </span>
          );
        } else {
          testsTone = failTotal > 0 ? "danger" : "success";
          testsSupporting = "Baseline · Sandbox unchanged";
        }
      } else if (failTotal > 0) {
        testsTone = "danger";
        testsSupporting = <span className="text-[#B42318]">Baseline · {failTotal} failed</span>;
      } else {
        testsTone = "success";
        testsSupporting = <span className="text-[#15803D]">Baseline · All passed</span>;
      }
    }
  }

  // 4. Line Coverage (baseline vs corrected delta)
  let coverageValue: string | number = "—";
  let coverageTone: "default" | "accent" | "success" | "danger" = "default";
  let coverageSupporting: ReactNode = "Not executed";

  if (isRunningTests && !activeTestRun) {
    coverageSupporting = "Measuring coverage...";
  } else if (activeTestRun) {
    if (activeTestRun.coverage_percentage === null) {
      coverageSupporting = "Coverage unavailable";
    } else {
      coverageValue = `${activeTestRun.coverage_percentage.toFixed(1)}%`;
      if (activeVerification && activeVerification.corrected_coverage !== null) {
        if (typeof covDelta === "number" && covDelta !== 0) {
          coverageTone = covDelta > 0 ? "success" : "danger";
          coverageSupporting = (
            <span className={covDelta > 0 ? "text-[#15803D]" : "text-[#B42318]"}>
              Baseline · Sandbox {activeVerification.corrected_coverage.toFixed(1)}% (
              {covDelta > 0 ? `+${covDelta.toFixed(1)}` : covDelta.toFixed(1)} pp)
            </span>
          );
        } else {
          coverageSupporting = `Baseline · Sandbox ${activeVerification.corrected_coverage.toFixed(1)}%`;
        }
      } else if (activeTestRun.coverage_report?.total_statements) {
        coverageSupporting = `Baseline · ${activeTestRun.coverage_report.covered_statements}/${activeTestRun.coverage_report.total_statements} lines`;
      } else {
        coverageSupporting = "Baseline measured";
      }
    }
  }

  // 5. Learned Patterns (global SQLite memory vs project-specific retrieval)
  const projectMatchedCount = aiDone ? (aiAnalysis?.retrieved_patterns?.length ?? 0) : null;
  let learningValue: string | number = "—";
  let learningTone: "default" | "accent" | "success" | "danger" = "default";
  let learningSupporting: ReactNode = "Unavailable";

  if (learningStats) {
    learningValue = learningStats.total_verified_patterns;
    if (projectMatchedCount !== null) {
      if (projectMatchedCount > 0) {
        learningTone = "success";
        learningSupporting = (
          <span className="text-[#15803D]">
            Global · {projectMatchedCount} matched project
          </span>
        );
      } else {
        learningSupporting = "Global · 0 matched project";
      }
    } else {
      learningSupporting = "Global SQLite index";
    }
  }

  return (
    <div
      className="no-print shrink-0 border-b border-[#E6E2DC] bg-[#FFFFFF]"
      role="region"
      aria-label="Project quality metrics summary"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-px border-x border-[#EFECE7] bg-[#EFECE7] sm:grid-cols-3 lg:grid-cols-5">
          <MetricCard
            label="Static Findings"
            value={staticValue}
            tone={staticTone}
            supporting={staticSupporting}
            className="h-full bg-[#FFFFFF] px-3.5 py-2.5 sm:px-4 sm:py-3"
          />
          <MetricCard
            label="AI Findings"
            value={aiValue}
            tone={aiTone}
            supporting={aiSupporting}
            className="h-full bg-[#FFFFFF] px-3.5 py-2.5 sm:px-4 sm:py-3"
          />
          <MetricCard
            label="Docker Tests"
            value={testsValue}
            tone={testsTone}
            supporting={testsSupporting}
            className="h-full bg-[#FFFFFF] px-3.5 py-2.5 sm:px-4 sm:py-3"
          />
          <MetricCard
            label="Line Coverage"
            value={coverageValue}
            tone={coverageTone}
            supporting={coverageSupporting}
            className="h-full bg-[#FFFFFF] px-3.5 py-2.5 sm:px-4 sm:py-3"
          />
          <MetricCard
            label="Learned Patterns"
            value={learningValue}
            tone={learningTone}
            supporting={learningSupporting}
            className="col-span-2 h-full bg-[#FFFFFF] px-3.5 py-2.5 sm:col-span-2 sm:px-4 sm:py-3 lg:col-span-1"
          />
        </div>
      </div>
    </div>
  );
}
