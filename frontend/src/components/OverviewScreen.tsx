import {
  ArrowRight,
  CheckCircle2,
  Circle,
  FolderArchive,
  GitBranch,
  Play,
  ShieldCheck,
} from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AnalysisSummary,
  Finding,
  FixVerificationResponse,
  GeneratedTest,
  Project,
  ProjectFilesResponse,
  TestRunResponse,
} from "../types/api";
import { SEVERITY_ORDER, SEVERITY_STYLES } from "../utils/severity";

interface OverviewScreenProps {
  projects: Project[];
  activeProject: Project | null;
  filesData: ProjectFilesResponse | null;
  summary: AnalysisSummary | null;
  findings: Finding[];
  aiAnalysis: AIAnalysisRunResponse | null;
  generatedTests: GeneratedTest[];
  activeTestRun: TestRunResponse | null;
  fixVerification: FixVerificationResponse | null;
  isImporting: boolean;
  onLoadDemo: () => void;
  onOpenImportModal: () => void;
  onSelectProject: (project: Project) => void;
  onRunCompleteAnalysis: () => void;
  onNavigateWorkspace: () => void;
  onNavigateTestRunner: () => void;
  onNavigateFixVerification: () => void;
  onNavigateReports: () => void;
}

export function OverviewScreen({
  projects,
  activeProject,
  filesData,
  summary,
  findings,
  aiAnalysis,
  generatedTests,
  activeTestRun,
  fixVerification,
  isImporting,
  onLoadDemo,
  onOpenImportModal,
  onSelectProject,
  onRunCompleteAnalysis,
  onNavigateWorkspace,
  onNavigateTestRunner,
  onNavigateFixVerification,
  onNavigateReports,
}: OverviewScreenProps) {
  const staticDone = summary?.status === "completed";
  const aiDone = aiAnalysis?.status === "completed";
  const hasTestsRun = Boolean(activeTestRun);
  const failedCount = activeTestRun ? activeTestRun.failed + activeTestRun.errors : 0;

  let nextActionLabel = "Run Complete Analysis";
  let nextActionDetail = "Execute parsing, static analysis, AI reasoning, test generation, and Docker execution in sequence.";
  let nextActionHandler = onRunCompleteAnalysis;

  if (!activeProject) {
    nextActionLabel = "Load Demo Project";
    nextActionDetail = "Import a Python repository, ZIP archive, or load Buggy Store to begin inspection.";
    nextActionHandler = onLoadDemo;
  } else if (!staticDone) {
    nextActionLabel = "Run Complete Analysis";
    nextActionDetail = "Static scan has not completed yet. Run the complete pipeline to inspect source metrics and findings.";
    nextActionHandler = onRunCompleteAnalysis;
  } else if (!aiDone) {
    nextActionLabel = "Run Complete Analysis";
    nextActionDetail = "Static analysis is ready; run AI defect reasoning and behaviour test generation next.";
    nextActionHandler = onRunCompleteAnalysis;
  } else if (!hasTestsRun) {
    nextActionLabel = "Run Tests in Docker";
    nextActionDetail = "Open Test Runner to execute developer and AI-generated tests inside the isolated Linux container.";
    nextActionHandler = onNavigateTestRunner;
  } else if (failedCount > 0 && !fixVerification) {
    nextActionLabel = "Debug & Verify Fixes";
    nextActionDetail = `${failedCount} failing test(s) observed in Docker. Generate debug proposals and verify patches in sandbox.`;
    nextActionHandler = onNavigateFixVerification;
  } else {
    nextActionLabel = "View Quality Report";
    nextActionDetail = "All primary workflow stages have persisted records ready for final review and export.";
    nextActionHandler = onNavigateReports;
  }

  const workflowStages = [
    { label: "Project Imported", done: Boolean(activeProject) },
    { label: "Static Analysis & AST Parsing", done: staticDone },
    { label: "AI Defect & Security Reasoning", done: aiDone },
    { label: "Behaviour-Driven Test Generation", done: generatedTests.length > 0 },
    { label: "Docker Sandbox Execution", done: hasTestsRun },
    { label: "Sandbox Fix Verification", done: Boolean(fixVerification) },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-5">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Top Project Summary + Recommended Next Action */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-semibold tracking-tight text-[#242424]">
                {activeProject ? activeProject.name : "Project Overview"}
              </h1>
              {activeProject && (
                <span className="rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] px-2 py-0.5 font-mono text-[11px] uppercase text-[#686868]">
                  {activeProject.source_type} · {activeProject.status}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13.5px] text-[#686868]">{nextActionDetail}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenImportModal}
              disabled={isImporting}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-2 text-[13px] font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#686868]" />
              Import Repo / ZIP
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={isImporting}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-2 text-[13px] font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
            >
              <FolderArchive className="h-3.5 w-3.5 text-[#686868]" />
              Load Demo
            </button>
            <button
              type="button"
              onClick={nextActionHandler}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#8D4023]"
            >
              <Play className="h-3.5 w-3.5" />
              {nextActionLabel}
            </button>
          </div>
        </section>

        {/* Actionable Project Intelligence Grid */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* Codebase Footprint */}
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <div className="text-[12px] font-semibold text-[#686868]">Source &amp; Size</div>
            <div className="mt-2 font-mono text-[20px] font-semibold text-[#242424]">
              {activeProject
                ? `${filesData?.python_files ?? summary?.measured_metrics.total_python_files ?? 0} Python files`
                : "Not loaded"}
            </div>
            <div className="mt-1 text-[12px] text-[#686868]">
              {staticDone && summary
                ? `${summary.measured_metrics.code_lines} code LOC · ${summary.measured_metrics.total_functions} functions · ${summary.measured_metrics.total_classes} classes`
                : activeProject
                  ? `${filesData?.total_files ?? 0} workspace files indexed`
                  : "Import a project to inspect files"}
            </div>
          </div>

          {/* Static Findings by Severity */}
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <div className="flex items-center justify-between text-[12px] font-semibold text-[#686868]">
              <span>Static Analysis</span>
              <button
                type="button"
                onClick={onNavigateWorkspace}
                className="text-[11.5px] font-medium text-[#A34E2C] hover:underline"
              >
                Inspect →
              </button>
            </div>
            <div className="mt-2 font-mono text-[20px] font-semibold text-[#242424]">
              {staticDone ? `${findings.length} findings` : "Not executed"}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {staticDone &&
                SEVERITY_ORDER.map((sev) => {
                  const count = summary?.severity_counts[sev] ?? 0;
                  if (count === 0) return null;
                  return (
                    <span
                      key={sev}
                      className={`rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${SEVERITY_STYLES[sev].badge}`}
                    >
                      {sev}: {count}
                    </span>
                  );
                })}
            </div>
          </div>

          {/* AI Findings (Displayed Separately) */}
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <div className="text-[12px] font-semibold text-[#686868]">AI Analysis (Separate)</div>
            <div className="mt-2 font-mono text-[20px] font-semibold text-[#242424]">
              {aiDone && aiAnalysis ? `${aiAnalysis.findings.length} findings` : "Not executed"}
            </div>
            <div className="mt-1 text-[12px] text-[#686868]">
              {aiDone && aiAnalysis
                ? `Model: ${aiAnalysis.model_used ?? "Groq"} · ${aiAnalysis.prompt_tokens + aiAnalysis.completion_tokens} tokens`
                : "Requires explicit source-sharing consent"}
            </div>
          </div>

          {/* Test Run & Coverage + Sandbox Verification */}
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
            <div className="text-[12px] font-semibold text-[#686868]">
              Docker Tests &amp; Verification
            </div>
            <div className="mt-2 font-mono text-[20px] font-semibold text-[#242424]">
              {activeTestRun
                ? `${activeTestRun.passed}/${activeTestRun.total_tests} passed`
                : "Not executed"}
            </div>
            <div className="mt-1 text-[12px] text-[#686868]">
              {activeTestRun
                ? `Baseline coverage: ${
                    activeTestRun.coverage_percentage !== null
                      ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                      : "Unavailable"
                  }`
                : "Execute inside isolated Docker runner"}
            </div>
            {fixVerification && (
              <div className="mt-1.5 flex items-center gap-1 text-[11.5px] font-medium text-[#237A45]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {fixVerification.verification_status}
              </div>
            )}
          </div>
        </section>

        {/* Bottom Grid: Workflow Progress + Recent Activity / Projects */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Workflow Progress */}
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card lg:col-span-5">
            <h2 className="border-b border-[#E4DED7] pb-2.5 text-[16px] font-semibold text-[#242424]">
              Analysis Workflow Progress
            </h2>
            <ul className="mt-3 space-y-2.5 text-[13px]">
              {workflowStages.map((st) => (
                <li key={st.label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#242424]">
                    {st.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#237A45]" />
                    ) : (
                      <Circle className="h-4 w-4 text-[#E4DED7]" />
                    )}
                    {st.label}
                  </span>
                  <span
                    className={`text-[11.5px] font-medium ${
                      st.done ? "text-[#237A45]" : "text-[#686868]"
                    }`}
                  >
                    {st.done ? "Completed" : "Pending"}
                  </span>
                </li>
              ))}
            </ul>

            {summary && summary.logs.length > 0 && (
              <div className="mt-4 border-t border-[#E4DED7] pt-3">
                <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#686868]">
                  Recent Analysis Activity
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1 font-mono text-[11px] text-[#686868]">
                  {summary.logs.slice(-4).map((log, idx) => (
                    <div key={idx} className="truncate">
                      [{log.stage}] {log.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Stored Projects */}
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E4DED7] pb-2.5">
              <h2 className="text-[16px] font-semibold text-[#242424]">Imported Projects</h2>
              <span className="text-[12px] text-[#686868]">
                {projects.length} stored in SQLite
              </span>
            </div>

            {projects.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#686868]">
                No projects imported yet. Load <strong>Buggy Store</strong> or import a repository.
              </div>
            ) : (
              <div className="mt-2 divide-y divide-[#E4DED7]">
                {projects.slice(0, 7).map((proj) => {
                  const selected = activeProject?.id === proj.id;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => onSelectProject(proj)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2.5 text-left transition-colors ${
                        selected ? "bg-[#F4F1ED]" : "hover:bg-[#FAF8F5]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-semibold text-[#242424]">
                            {proj.name}
                          </span>
                          <span className="rounded border border-[#E4DED7] bg-[#FAF8F5] px-1.5 py-0.5 font-mono text-[10.5px] uppercase text-[#686868]">
                            {proj.source_type}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#686868]">
                          {new Date(proj.created_at).toLocaleString()} · {proj.status}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#A34E2C]" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
