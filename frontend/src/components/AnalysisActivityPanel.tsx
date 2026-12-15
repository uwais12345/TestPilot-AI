import { Activity, AlertTriangle, CheckCircle2, Circle, Clock, Loader2, XCircle } from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AnalysisSummary,
  ConsolidatedQualityReport,
  DebugAnalysisResponse,
  FixVerificationResponse,
  GeneratedTest,
  LearningPattern,
  Project,
  TestRunResponse,
} from "../types/api";
import { EmptyState, PageContainer, SectionCard } from "./layout";

interface AnalysisActivityPanelProps {
  project: Project | null;
  summary: AnalysisSummary | null;
  aiAnalysis: AIAnalysisRunResponse | null;
  generatedTests: GeneratedTest[];
  activeTestRun: TestRunResponse | null;
  debugAnalysis: DebugAnalysisResponse | null;
  fixVerification: FixVerificationResponse | null;
  learningPatterns: LearningPattern[];
  qualityReport: ConsolidatedQualityReport | null;
  isAnalyzing: boolean;
  isAiAnalyzing: boolean;
  isGeneratingTests: boolean;
  isRunningTests: boolean;
  isDebugging: boolean;
  isVerifyingFix: boolean;
}

type StepState = "Not started" | "Running" | "Completed" | "Failed" | "Blocked";

interface TimelineStep {
  title: string;
  detail: string;
  state: StepState;
  timestamp: string | null;
}

const STATE_BADGE: Record<StepState, string> = {
  Completed: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  Running: "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]",
  Failed: "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]",
  Blocked: "border-[#FED7AA] bg-[#FFF7ED] text-[#B54708]",
  "Not started": "border-[#E6E2DC] bg-[#FAF9F7] text-[#5C5852]",
};

export function AnalysisActivityPanel({
  project,
  summary,
  aiAnalysis,
  generatedTests,
  activeTestRun,
  debugAnalysis,
  fixVerification,
  learningPatterns,
  qualityReport,
  isAnalyzing,
  isAiAnalyzing,
  isGeneratingTests,
  isRunningTests,
  isDebugging,
  isVerifyingFix,
}: AnalysisActivityPanelProps) {
  if (!project) {
    return (
      <PageContainer>
        <EmptyState
          icon={Activity}
          title="No active project"
          description="Import or select a project to inspect its persisted SQLite checkpoint timeline."
        />
      </PageContainer>
    );
  }

  const steps: TimelineStep[] = [
    {
      title: "Project imported",
      detail: `${project.name} (${project.source_type}) isolated on workspace disk`,
      state: "Completed",
      timestamp: project.created_at,
    },
    {
      title: "Source parsed",
      detail: summary
        ? `${summary.measured_metrics.total_python_files} Python files parsed (${summary.measured_metrics.total_functions} functions, ${summary.measured_metrics.total_classes} classes)`
        : "Waiting for AST parsing",
      state: isAnalyzing ? "Running" : summary ? "Completed" : "Not started",
      timestamp: summary?.started_at ?? null,
    },
    {
      title: "Static analysis completed",
      detail: summary
        ? `${Object.values(summary.tool_counts).reduce((a, b) => a + b, 0)} findings recorded`
        : "AST, Ruff, and Bandit scan not yet run",
      state: isAnalyzing
        ? "Running"
        : summary?.status === "completed"
          ? "Completed"
          : summary?.status === "failed"
            ? "Failed"
            : "Not started",
      timestamp: summary?.completed_at ?? null,
    },
    {
      title: "AI analysis completed",
      detail: aiAnalysis
        ? `${aiAnalysis.findings.length} findings via ${aiAnalysis.model_used ?? "Groq"} (${aiAnalysis.latency_ms} ms)`
        : "Groq source-sharing consent and scan not yet run",
      state: isAiAnalyzing
        ? "Running"
        : aiAnalysis
          ? aiAnalysis.status === "failed"
            ? "Failed"
            : "Completed"
          : "Not started",
      timestamp: aiAnalysis?.completed_at ?? aiAnalysis?.created_at ?? null,
    },
    {
      title: "Tests generated",
      detail:
        generatedTests.length > 0
          ? `${generatedTests.length} Pytest suite(s) AST syntax checked`
          : "No AI-generated Pytest suites persisted yet",
      state: isGeneratingTests ? "Running" : generatedTests.length > 0 ? "Completed" : "Not started",
      timestamp: generatedTests[0]?.created_at ?? null,
    },
    {
      title: "Docker execution completed",
      detail: activeTestRun
        ? `${activeTestRun.passed}/${activeTestRun.total_tests} passed, coverage ${
            activeTestRun.coverage_percentage !== null
              ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
              : "N/A"
          }`
        : "Explicit execution permission required",
      state: isRunningTests
        ? "Running"
        : activeTestRun
          ? activeTestRun.status === "error"
            ? "Failed"
            : "Completed"
          : "Not started",
      timestamp: activeTestRun?.completed_at ?? activeTestRun?.started_at ?? null,
    },
    {
      title: "Failure debugging completed",
      detail: debugAnalysis
        ? `${debugAnalysis.proposals.length} AI debugging proposal(s) generated`
        : "Run AI Debug Failure on a failed test run",
      state: isDebugging ? "Running" : debugAnalysis ? "Completed" : "Not started",
      timestamp: debugAnalysis?.created_at ?? null,
    },
    {
      title: "Correction verification completed",
      detail: fixVerification
        ? `${fixVerification.verification_status} (${fixVerification.newly_passing_tests.length} newly passing, ${fixVerification.regressed_tests.length} regressions)`
        : "Approve a proposed diff in Fix Verification to verify in sandbox",
      state: isVerifyingFix
        ? "Running"
        : fixVerification
          ? fixVerification.verification_status === "Blocked"
            ? "Blocked"
            : fixVerification.verification_status === "Verification Failed"
              ? "Failed"
              : "Completed"
          : "Not started",
      timestamp: fixVerification?.created_at ?? null,
    },
    {
      title: "Learning pattern stored",
      detail:
        learningPatterns.length > 0
          ? `${learningPatterns.length} verified bug pattern(s) indexed in SQLite TF-IDF memory`
          : "Verified fixes become eligible for self-learning memory",
      state: learningPatterns.length > 0 ? "Completed" : "Not started",
      timestamp: learningPatterns[0]?.created_at ?? null,
    },
    {
      title: "Quality report available",
      detail: qualityReport
        ? "Consolidated SQLite quality report ready for export"
        : "Available once project records exist",
      state: qualityReport ? "Completed" : "Not started",
      timestamp: qualityReport?.report_generated_at ?? null,
    },
  ];

  return (
    <PageContainer>
      <SectionCard
        title="Analysis Activity"
        description={
          <>
            Persisted SQLite checkpoints and timestamps for{" "}
            <strong className="font-medium text-[#181715]">{project.name}</strong>.
          </>
        }
        flush
      >
        <ol className="divide-y divide-[#EFECE7]">
          {steps.map((step, index) => {
            const Icon =
              step.state === "Completed"
                ? CheckCircle2
                : step.state === "Running"
                  ? Loader2
                  : step.state === "Failed"
                    ? XCircle
                    : step.state === "Blocked"
                      ? AlertTriangle
                      : Circle;
            return (
              <li
                key={step.title}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      step.state === "Completed"
                        ? "text-[#15803D]"
                        : step.state === "Running"
                          ? "animate-spin text-[#B84A24]"
                          : step.state === "Failed"
                            ? "text-[#B42318]"
                            : step.state === "Blocked"
                              ? "text-[#B54708]"
                              : "text-[#D6D1C9]"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#857F77]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="text-[13px] font-semibold text-[#181715]">{step.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5C5852]">{step.detail}</p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded border px-2 py-0.5 text-[10.5px] font-medium ${STATE_BADGE[step.state]}`}
                  >
                    {step.state}
                  </span>
                  {step.timestamp && (
                    <span className="flex items-center gap-1 font-mono text-[10px] text-[#857F77]">
                      <Clock className="h-2.5 w-2.5" />
                      {new Date(step.timestamp).toLocaleString()}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </SectionCard>
    </PageContainer>
  );
}
