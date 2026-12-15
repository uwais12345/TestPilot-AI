import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  FolderArchive,
  Play,
  Search,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type {
  AIAnalysisRunResponse,
  AnalysisSummary,
  Finding,
  FixVerificationResponse,
  GeneratedTest,
  LearningStats,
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
  learningStats: LearningStats | null;
  isLoadingWorkspace: boolean;
  isImporting: boolean;
  backendUnavailable: boolean;
  onLoadDemo: () => void;
  onOpenImportModal: () => void;
  onSelectProject: (project: Project) => void;
  onRunCompleteAnalysis: () => void;
  onNavigateWorkspace: () => void;
  onNavigateTestRunner: () => void;
  onNavigateFixVerification: () => void;
  onNavigateLearning: () => void;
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
  learningStats,
  isLoadingWorkspace,
  isImporting,
  backendUnavailable,
  onLoadDemo,
  onOpenImportModal,
  onSelectProject,
  onRunCompleteAnalysis,
  onNavigateWorkspace,
  onNavigateTestRunner,
  onNavigateFixVerification,
  onNavigateLearning,
  onNavigateReports,
}: OverviewScreenProps) {
  const [projectSearch, setProjectSearch] = useState("");
  const [activityExpanded, setActivityExpanded] = useState(false);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.source_type.toLowerCase().includes(q)
    );
  }, [projects, projectSearch]);

  // Focused onboarding state when no project is currently selected
  if (!activeProject) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-5">
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5 shadow-card sm:p-6">
            <h1 className="text-[22px] font-semibold tracking-tight text-[#242424]">
              Inspect a Python Codebase
            </h1>
            <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-[#686868]">
              Import a ZIP archive, clone a public GitHub repository, or load the built-in{" "}
              <strong className="font-semibold text-[#242424]">Buggy Store</strong> project to run
              static analysis, AI reasoning, and isolated Docker test verification.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isImporting || backendUnavailable}
                onClick={onLoadDemo}
                className="flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#8D4023] disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Load Demo Project
              </button>
              <button
                type="button"
                disabled={isImporting || backendUnavailable}
                onClick={onOpenImportModal}
                className="flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-4 py-2 text-[13px] font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
              >
                <Upload className="h-4 w-4 text-[#686868]" />
                Import Project
              </button>
              <button
                type="button"
                onClick={onNavigateLearning}
                className="flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-4 py-2 text-[13px] font-medium text-[#242424] hover:bg-[#F4F1ED]"
              >
                Learning Memory ({learningStats?.total_verified_patterns ?? 0})
              </button>
            </div>
          </section>

          {projects.length > 0 && (
            <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DED7] pb-3">
                <h2 className="text-[16px] font-semibold text-[#242424]">
                  Existing Projects ({projects.length})
                </h2>
                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#686868]" />
                  <input
                    type="text"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder="Filter projects..."
                    aria-label="Filter projects"
                    className="w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] py-1.5 pl-8 pr-7 text-xs text-[#242424] focus:border-[#A34E2C] focus:outline-none"
                  />
                  {projectSearch && (
                    <button
                      type="button"
                      onClick={() => setProjectSearch("")}
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#686868] hover:text-[#242424]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-[#E4DED7]">
                {filteredProjects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => onSelectProject(proj)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[6px] px-2.5 py-2.5 text-left hover:bg-[#FAF8F5]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-[#242424]">
                          {proj.name}
                        </span>
                        <span className="rounded border border-[#E4DED7] bg-[#FAF8F5] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#686868]">
                          {proj.source_type}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#686868]">
                        {new Date(proj.created_at).toLocaleString()} · {proj.status}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#A34E2C]" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  const staticDone = summary?.status === "completed";
  const aiDone = aiAnalysis?.status === "completed";
  const hasTestsRun = Boolean(activeTestRun);
  const failedCount = activeTestRun ? activeTestRun.failed + activeTestRun.errors : 0;

  let nextActionLabel = "Run Complete Analysis";
  let nextActionDetail =
    "Static analysis has not completed yet. Run the analysis pipeline to parse symbols, scan defects, and build reports.";
  let nextActionHandler = onRunCompleteAnalysis;

  if (staticDone && !aiDone) {
    nextActionLabel = "Run AI Analysis";
    nextActionDetail =
      "Static scan is complete. Proceed with AI reasoning and behaviour-driven test generation.";
    nextActionHandler = onRunCompleteAnalysis;
  } else if (staticDone && aiDone && !hasTestsRun) {
    nextActionLabel = "Run Tests in Docker";
    nextActionDetail =
      "Generated tests and developer tests are ready for isolated Docker execution.";
    nextActionHandler = onNavigateTestRunner;
  } else if (hasTestsRun && failedCount > 0 && !fixVerification) {
    nextActionLabel = "Debug & Verify Fix";
    nextActionDetail = `${failedCount} failing test(s) observed in Docker. Generate debug fixes and verify safely in sandbox.`;
    nextActionHandler = onNavigateFixVerification;
  } else if (fixVerification || hasTestsRun) {
    nextActionLabel = "View Quality Report";
    nextActionDetail =
      "Analysis, test execution, and verification evidence are ready for review and export.";
    nextActionHandler = onNavigateReports;
  }

  const workflowStages = [
    { label: "Project Imported", done: true },
    { label: "Static Analysis & AST Parsing", done: staticDone },
    { label: "AI Defect & Security Reasoning", done: aiDone },
    { label: "Behaviour-Driven Test Generation", done: generatedTests.length > 0 },
    { label: "Docker Sandbox Execution", done: hasTestsRun },
    { label: "Sandbox Fix Verification", done: Boolean(fixVerification) },
  ];
  const nextStage = workflowStages.find((s) => !s.done)?.label ?? "All Stages Executed";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Contextual Next Action Card */}
        <section className="flex flex-col justify-between gap-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[20px] font-semibold tracking-tight text-[#242424] sm:text-[22px]">
                {activeProject.name}
              </h1>
              <span className="rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] px-2 py-0.5 font-mono text-[11px] uppercase text-[#686868]">
                {activeProject.source_type} · {activeProject.status}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#686868]">{nextActionDetail}</p>
            <p className="mt-1.5 text-[11.5px] font-medium text-[#A34E2C]">
              Next incomplete stage: {nextStage}
            </p>
          </div>

          <button
            type="button"
            onClick={nextActionHandler}
            disabled={isLoadingWorkspace}
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#8D4023] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {nextActionLabel}
          </button>
        </section>

        {/* Loading Skeleton during project switch */}
        {isLoadingWorkspace ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4"
              />
            ))}
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
              <div className="text-[12px] font-semibold text-[#686868]">Source Footprint</div>
              <div className="mt-1.5 font-mono text-[18px] font-semibold text-[#242424]">
                {filesData?.python_files ?? summary?.measured_metrics.total_python_files ?? 0} Python
                files
              </div>
              <div className="mt-1 text-[12px] text-[#686868]">
                {staticDone && summary
                  ? `${summary.measured_metrics.code_lines} code LOC · ${summary.measured_metrics.total_functions} functions`
                  : `${filesData?.total_files ?? 0} total files indexed`}
              </div>
            </div>

            <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#686868]">
                <span>Static Findings</span>
                <button
                  type="button"
                  onClick={onNavigateWorkspace}
                  className="text-[11.5px] font-medium text-[#A34E2C] hover:underline"
                >
                  Open Code →
                </button>
              </div>
              <div className="mt-1.5 font-mono text-[18px] font-semibold text-[#242424]">
                {staticDone ? `${findings.length} detected` : "Not analysed"}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {staticDone &&
                  SEVERITY_ORDER.map((sev) => {
                    const count = summary?.severity_counts[sev] ?? 0;
                    if (count === 0) return null;
                    return (
                      <span
                        key={sev}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${SEVERITY_STYLES[sev].badge}`}
                      >
                        {sev}: {count}
                      </span>
                    );
                  })}
              </div>
            </div>

            <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
              <div className="text-[12px] font-semibold text-[#686868]">AI Findings (Separate)</div>
              <div className="mt-1.5 font-mono text-[18px] font-semibold text-[#242424]">
                {aiDone && aiAnalysis ? `${aiAnalysis.findings.length} detected` : "Not analysed"}
              </div>
              <div className="mt-1 text-[12px] text-[#686868]">
                {aiDone && aiAnalysis
                  ? `${aiAnalysis.model_used} · ${aiAnalysis.prompt_tokens + aiAnalysis.completion_tokens} tok`
                  : "Requires source-sharing consent"}
              </div>
            </div>

            <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
              <div className="text-[12px] font-semibold text-[#686868]">Docker &amp; Sandbox</div>
              <div className="mt-1.5 font-mono text-[18px] font-semibold text-[#242424]">
                {activeTestRun
                  ? `${activeTestRun.passed}/${activeTestRun.total_tests} passed`
                  : "Not executed"}
              </div>
              <div className="mt-1 text-[12px] text-[#686868]">
                {activeTestRun
                  ? `Coverage: ${
                      activeTestRun.coverage_percentage !== null
                        ? `${activeTestRun.coverage_percentage.toFixed(1)}%`
                        : "Unavailable"
                    }`
                  : "Permission-gated sandbox"}
              </div>
              {fixVerification && (
                <div className="mt-1 flex items-center gap-1 text-[11.5px] font-medium text-[#237A45]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {fixVerification.verification_status}
                </div>
              )}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Dynamic Workflow Progress + Collapsible Activity */}
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card lg:col-span-5">
            <h2 className="border-b border-[#E4DED7] pb-2 text-[15px] font-semibold text-[#242424]">
              Workflow Progress
            </h2>
            <ul className="mt-3 space-y-2 text-[13px]">
              {workflowStages.map((st) => (
                <li key={st.label} className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-[#242424]">
                    {st.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#237A45]" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-[#E4DED7]" />
                    )}
                    <span className="truncate">{st.label}</span>
                  </span>
                  <span
                    className={`shrink-0 text-[11px] font-medium ${
                      st.done ? "text-[#237A45]" : "text-[#686868]"
                    }`}
                  >
                    {st.done ? "Done" : "Pending"}
                  </span>
                </li>
              ))}
            </ul>

            {summary && summary.logs.length > 0 && (
              <div className="mt-4 border-t border-[#E4DED7] pt-3">
                <button
                  type="button"
                  onClick={() => setActivityExpanded((v) => !v)}
                  className="flex w-full items-center justify-between text-left text-[12px] font-semibold text-[#242424] hover:text-[#A34E2C]"
                >
                  <span>Recent Analysis Activity ({summary.logs.length})</span>
                  {activityExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
                {activityExpanded && (
                  <div className="mt-2 max-h-36 overflow-y-auto space-y-1 rounded border border-[#E4DED7] bg-[#FAF8F5] p-2 font-mono text-[11px] text-[#686868]">
                    {summary.logs.slice(-8).map((log, idx) => (
                      <div key={idx} className="break-words">
                        [{log.stage}] {log.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Searchable, Scrollable Imported Projects List */}
          <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DED7] pb-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold text-[#242424]">
                  Projects ({projects.length})
                </h2>
                <button
                  type="button"
                  disabled={isImporting || backendUnavailable}
                  onClick={onLoadDemo}
                  className="flex items-center gap-1 rounded border border-[#E4DED7] bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
                >
                  <FolderArchive className="h-3 w-3 text-[#A34E2C]" />
                  + New Demo Copy
                </button>
              </div>
              <div className="relative w-full sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#686868]" />
                <input
                  type="text"
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Search projects..."
                  aria-label="Search imported projects"
                  className="w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] py-1 pl-7 pr-6 text-xs text-[#242424] focus:border-[#A34E2C] focus:outline-none"
                />
                {projectSearch && (
                  <button
                    type="button"
                    onClick={() => setProjectSearch("")}
                    aria-label="Clear project search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#686868] hover:text-[#242424]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-[#E4DED7]">
              {filteredProjects.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#686868]">
                  No projects match "{projectSearch}".
                </p>
              ) : (
                filteredProjects.map((proj) => {
                  const selected = activeProject.id === proj.id;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => onSelectProject(proj)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[6px] px-2.5 py-2 text-left transition-colors ${
                        selected ? "bg-[#F4F1ED]" : "hover:bg-[#FAF8F5]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13px] font-semibold text-[#242424]">
                            {proj.name}
                          </span>
                          <span className="rounded border border-[#E4DED7] bg-[#FAF8F5] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#686868]">
                            {proj.source_type}
                          </span>
                          {selected && (
                            <span className="rounded bg-[#A34E2C] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#686868]">
                          {new Date(proj.created_at).toLocaleString()} · {proj.status}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#A34E2C]" />
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
