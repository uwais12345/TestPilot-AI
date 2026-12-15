import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  FolderArchive,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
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
import {
  ActionToolbar,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  ResponsiveGrid,
  SectionCard,
} from "./layout";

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
  isLoadingWorkspace: boolean;
  isImporting: boolean;
  backendUnavailable: boolean;
  onLoadDemo: (options?: { forceNew?: boolean }) => Promise<unknown>;
  onUploadZip: (file: File) => Promise<boolean>;
  onImportGitHub: (url: string) => Promise<boolean>;
  onRenameProject: (projectId: string, name: string) => Promise<boolean>;
  onDeleteProject: (projectId: string) => Promise<boolean>;
  onOpenImportModal: () => void;
  onSelectProject: (project: Project) => void;
  onNavigateWorkspace: () => void;
  onNavigateTestRunner: () => void;
  onNavigateFixVerification: () => void;
  onNavigateReports: () => void;
}

type SortKey = "newest" | "oldest" | "name" | "findings" | "status";
type SourceFilter = "all" | "github" | "zip" | "demo";
type OnboardTab = "github" | "zip" | "demo";

const MAX_ZIP_BYTES = 10 * 1024 * 1024;
const GITHUB_HTTPS_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/;

function SourceIcon({ type, className = "h-3.5 w-3.5" }: { type: string; className?: string }) {
  if (type === "github") return <FolderGit2 className={`${className} text-[#5C5852]`} />;
  if (type === "zip") return <FolderArchive className={`${className} text-[#5C5852]`} />;
  return <Wrench className={`${className} text-[#B84A24]`} />;
}

function StatusPill({ status }: { status: string }) {
  const norm = status.toLowerCase();
  const style =
    norm === "analyzed"
      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
      : norm === "analysis_failed"
        ? "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
        : "border-[#E6E2DC] bg-[#FAF9F7] text-[#5C5852]";
  const label =
    norm === "analyzed" ? "Analyzed" : norm === "analysis_failed" ? "Scan failed" : "Imported";
  return (
    <span className={`inline-flex items-center rounded-[5px] border px-1.5 py-0.5 text-[10.5px] font-medium ${style}`}>
      {label}
    </span>
  );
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
  isLoadingWorkspace,
  isImporting,
  backendUnavailable,
  onLoadDemo,
  onUploadZip,
  onImportGitHub,
  onRenameProject,
  onDeleteProject,
  onOpenImportModal,
  onSelectProject,
  onNavigateWorkspace,
  onNavigateTestRunner,
  onNavigateFixVerification,
  onNavigateReports,
}: OverviewScreenProps) {
  const [onboardTab, setOnboardTab] = useState<OnboardTab>("github");
  const [onboardExpanded, setOnboardExpanded] = useState(projects.length === 0);
  const [repoUrl, setRepoUrl] = useState("");
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);

  const [projectSearch, setProjectSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null);
  const [confirmNewDemoModal, setConfirmNewDemoModal] = useState(false);
  const [isMutatingProject, setIsMutatingProject] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [showAllProjects, setShowAllProjects] = useState(false);

  const existingDemos = useMemo(
    () => projects.filter((p) => p.source_type === "demo"),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (sourceFilter !== "all" && p.source_type !== sourceFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.source_type.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q) ||
        (p.source_url ?? "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "newest") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortBy === "oldest") return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "findings") {
        const totalB = (b.static_findings_count ?? 0) + (b.ai_findings_count ?? 0);
        const totalA = (a.static_findings_count ?? 0) + (a.ai_findings_count ?? 0);
        return totalB - totalA;
      }
      return a.status.localeCompare(b.status);
    });
  }, [projects, projectSearch, sourceFilter, sortBy]);

  const staticDone = summary?.status === "completed";
  const aiDone = aiAnalysis?.status === "completed";
  const testsGenerated = generatedTests.length > 0;
  const testsExecuted = Boolean(activeTestRun);
  const fixVerified = Boolean(fixVerification);

  const stageSummaryText = useMemo(() => {
    if (!activeProject) return "Import or load a project below to begin.";
    if (!staticDone) return "Static code & security scan pending.";
    if (!aiDone) return "Groq AI reasoning pending.";
    if (!testsGenerated) return "Automated Pytest generation pending.";
    if (!testsExecuted) return "Isolated Docker test execution pending.";
    if ((activeTestRun?.failed ?? 0) + (activeTestRun?.errors ?? 0) > 0 && !fixVerified) {
      return `${activeTestRun?.failed ?? 0} failing test(s) ready for sandbox fix verification.`;
    }
    return "All inspection and verification stages complete.";
  }, [activeProject, activeTestRun, aiDone, fixVerified, staticDone, testsExecuted, testsGenerated]);

  const stageAction = useMemo(() => {
    if (!activeProject) return null;
    if (!testsExecuted) {
      return { label: "Open Test Runner", onClick: onNavigateTestRunner };
    }
    if ((activeTestRun?.failed ?? 0) + (activeTestRun?.errors ?? 0) > 0 && !fixVerified) {
      return { label: "Review Fix Verification", onClick: onNavigateFixVerification };
    }
    return { label: "View Quality Report", onClick: onNavigateReports };
  }, [activeProject, activeTestRun, fixVerified, onNavigateFixVerification, onNavigateReports, onNavigateTestRunner, testsExecuted]);

  const handleGitHubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = repoUrl.trim();
    if (!GITHUB_HTTPS_PATTERN.test(trimmed)) {
      setOnboardError("Use a valid public HTTPS URL (https://github.com/owner/repo).");
      return;
    }
    setOnboardError(null);
    const ok = await onImportGitHub(trimmed);
    if (ok) {
      setRepoUrl("");
      onNavigateWorkspace();
    }
  };

  const handleZipSelect = (file: File | null) => {
    setOnboardError(null);
    if (!file) {
      setZipFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setOnboardError("Only .zip archives containing Python projects are accepted.");
      setZipFile(null);
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setOnboardError("Archive exceeds the 10 MB size limit.");
      setZipFile(null);
      return;
    }
    setZipFile(file);
  };

  const handleZipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zipFile || isImporting) return;
    setOnboardError(null);
    const ok = await onUploadZip(zipFile);
    if (ok) {
      setZipFile(null);
      onNavigateWorkspace();
    }
  };

  const handleDemoLaunch = async (forceNew = false) => {
    setOnboardError(null);
    const proj = await onLoadDemo({ forceNew });
    if (proj) {
      onNavigateWorkspace();
    }
  };

  const submitRename = async (projectId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) return;
    setIsMutatingProject(true);
    const ok = await onRenameProject(projectId, trimmed);
    setIsMutatingProject(false);
    if (ok) {
      setRenamingId(null);
      setRenameDraft("");
    }
  };

  const executeDelete = async () => {
    if (!confirmDeleteProject) return;
    setIsMutatingProject(true);
    const ok = await onDeleteProject(confirmDeleteProject.id);
    setIsMutatingProject(false);
    if (ok) {
      setConfirmDeleteProject(null);
    }
  };

  const locDisplay =
    staticDone && summary?.measured_metrics
      ? `${summary.measured_metrics.code_lines} code lines`
      : "LOC unavailable (pending scan)";

  return (
    <>
      <PageContainer
        header={
          <PageHeader
            title={activeProject ? activeProject.name : "Python Quality Engineering Workspace"}
            badge={activeProject ? <StatusPill status={activeProject.status} /> : undefined}
            description={
              activeProject
                ? `${filesData ? `${filesData.python_files} Python files` : "Workspace active"} · ${locDisplay} · Isolated read-only analysis`
                : "Import a public GitHub repository, upload a ZIP archive, or inspect the Buggy Store reference project."
            }
            actions={
              activeProject ? (
                <button
                  type="button"
                  onClick={onNavigateWorkspace}
                  className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Open Code Workspace
                </button>
              ) : !onboardExpanded ? (
                <button
                  type="button"
                  disabled={backendUnavailable || isImporting}
                  onClick={() => setOnboardExpanded(true)}
                  className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Analysis Session
                </button>
              ) : undefined
            }
          />
        }
      >
        {/* Active Project Workflow Progress (metrics live strictly in global MetricStrip) */}
        {activeProject &&
          (isLoadingWorkspace ? (
            <LoadingState variant="cards" />
          ) : (
            <SectionCard
              variant="open"
              title={
                <span className="text-[13px] font-medium text-[#5C5852]">
                  Workflow status: <strong className="text-[#181715]">{stageSummaryText}</strong>
                </span>
              }
              headerRight={
                <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                  {[
                    { label: "Static", done: staticDone },
                    { label: "AI", done: aiDone },
                    { label: "Tests", done: testsGenerated },
                    { label: "Docker", done: testsExecuted },
                    { label: "Verified", done: fixVerified },
                  ].map((st) => (
                    <span
                      key={st.label}
                      className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 font-medium ${
                        st.done
                          ? "bg-[#F0FDF4] text-[#15803D]"
                          : "bg-[#F4F2EE] text-[#68635C]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          st.done ? "bg-[#15803D]" : "bg-[#D6D1C9]"
                        }`}
                      />
                      {st.label}
                    </span>
                  ))}
                  {stageAction && (
                    <button
                      type="button"
                      onClick={stageAction.onClick}
                      className="ml-1 inline-flex min-h-[40px] sm:min-h-[30px] items-center gap-1 rounded-[5px] px-2 py-0.5 text-[12px] font-medium text-[#B84A24] hover:bg-[#FDF3EF]"
                    >
                      {stageAction.label}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              }
            >
              <div>
                <button
                  type="button"
                  onClick={() => setActivityOpen((v) => !v)}
                  className="flex min-h-[40px] sm:min-h-[32px] items-center gap-1.5 text-[12px] font-medium text-[#5C5852] hover:text-[#181715]"
                >
                  {activityOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  Recent Project Checkpoints
                </button>
                {activityOpen && (
                  <div className="mt-2 grid grid-cols-1 gap-2 pt-2 text-[12px] text-[#5C5852] sm:grid-cols-3">
                    <div>
                      <span className="font-medium text-[#181715]">Static Engine:</span>{" "}
                      {staticDone
                        ? `Completed (${findings.length} findings)`
                        : summary?.status === "failed"
                          ? "Failed"
                          : "Pending"}
                    </div>
                    <div>
                      <span className="font-medium text-[#181715]">Groq AI:</span>{" "}
                      {aiDone
                        ? `${aiAnalysis?.model_used} (${aiAnalysis?.findings.length ?? 0} findings)`
                        : "Pending"}
                    </div>
                    <div>
                      <span className="font-medium text-[#181715]">Sandbox Verification:</span>{" "}
                      {fixVerification ? fixVerification.verification_status : "Not verified"}
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>
          ))}

        {/* Integrated Source Onboarding Section */}
        <SectionCard
          variant="open"
          title="New Analysis Session"
          description="Imported repositories and archives stay read-only inside isolated workspaces."
          headerRight={
            projects.length > 0 ? (
              <button
                type="button"
                onClick={() => setOnboardExpanded((v) => !v)}
                className="inline-flex min-h-[40px] sm:min-h-[36px] items-center gap-1 rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3 py-1 text-[12px] font-medium text-[#5C5852] hover:text-[#181715]"
              >
                {onboardExpanded ? "Hide import options" : "Import repository / ZIP"}
                {onboardExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            ) : undefined
          }
        >
          {(onboardExpanded || projects.length === 0) && (
            <div className="space-y-4">
              <div className="inline-flex w-full sm:w-auto rounded-[7px] bg-[#EFECE7] p-1 gap-1">
                {(
                  [
                    { id: "github", label: "GitHub Repository", icon: FolderGit2 },
                    { id: "zip", label: "ZIP Upload", icon: FolderArchive },
                    { id: "demo", label: "Demo Project", icon: Play },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = onboardTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setOnboardTab(t.id);
                        setOnboardError(null);
                      }}
                      className={`flex flex-1 sm:flex-initial min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#FFFFFF] text-[#181715]"
                          : "text-[#5C5852] hover:text-[#181715]"
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? "text-[#B84A24]" : ""}`} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {onboardError && <ErrorState message={onboardError} />}

              {onboardTab === "github" && (
                <form onSubmit={handleGitHubSubmit} className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="url"
                      value={repoUrl}
                      disabled={isImporting || backendUnavailable}
                      onChange={(e) => {
                        setRepoUrl(e.target.value);
                        if (onboardError) setOnboardError(null);
                      }}
                      placeholder="https://github.com/owner/repository"
                      aria-label="Public GitHub HTTPS repository URL"
                      className="min-h-[44px] sm:min-h-[40px] flex-1 rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-3 font-mono text-xs text-[#181715] placeholder:text-[#68635C] focus:border-[#B84A24] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!repoUrl.trim() || isImporting || backendUnavailable}
                      className="inline-flex min-h-[44px] sm:min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:opacity-50"
                    >
                      {isImporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderGit2 className="h-3.5 w-3.5" />
                      )}
                      Clone Repository
                    </button>
                  </div>
                  <p className="flex items-center gap-1.5 text-[11px] text-[#68635C]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                    Restricted to public <code className="font-mono text-[#5C5852]">https://github.com/</code> URLs with git hooks, filters, and submodules disabled.
                  </p>
                </form>
              )}

              {onboardTab === "zip" && (
                <form onSubmit={handleZipSubmit} className="space-y-3">
                  <label
                    htmlFor="overview-zip-input"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleZipSelect(e.dataTransfer.files?.[0] ?? null);
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed px-4 py-6 text-center transition-colors ${
                      dragActive
                        ? "border-[#B84A24] bg-[#FDF3EF]"
                        : "border-[#D6D1C9] bg-[#FAF9F7] hover:border-[#B84A24]/60"
                    }`}
                  >
                    <Upload className="h-5 w-5 text-[#B84A24]" />
                    <span className="mt-2 text-xs font-medium text-[#181715]">
                      {zipFile ? zipFile.name : "Drop a Python .zip archive here or click to browse"}
                    </span>
                    <span className="mt-1 text-[11px] text-[#68635C]">
                      {zipFile
                        ? `${(zipFile.size / 1024).toFixed(1)} KB selected`
                        : "Supports .py, requirements.txt, pyproject.toml · Max 10 MB · Traversal & symlinks blocked"}
                    </span>
                    <input
                      id="overview-zip-input"
                      type="file"
                      accept=".zip,application/zip"
                      disabled={isImporting || backendUnavailable}
                      onChange={(e) => handleZipSelect(e.target.files?.[0] ?? null)}
                      className="sr-only"
                    />
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!zipFile || isImporting || backendUnavailable}
                      className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-2 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                    >
                      {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Upload &amp; Inspect ZIP
                    </button>
                  </div>
                </form>
              )}

              {onboardTab === "demo" && (
                <div className="flex flex-col gap-4 rounded-[8px] border border-[#EFECE7] bg-[#FAF9F7] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#181715]">
                      Buggy Store — Built-in Defective Python Application
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[#5C5852]">
                      Pre-seeded e-commerce project with unused imports, undefined variables, incorrect discount math, edge-case exceptions, duplicated logic, hardcoded dummy credentials, and failing baseline tests.
                    </p>
                    {existingDemos.length > 0 && (
                      <p className="mt-1.5 text-[11px] font-medium text-[#B84A24]">
                        {existingDemos.length} existing demo session{existingDemos.length > 1 ? "s" : ""} found — opening existing avoids accidental duplicates.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isImporting || backendUnavailable}
                      onClick={() => void handleDemoLaunch(false)}
                      className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-2 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                    >
                      {isImporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      {existingDemos.length > 0 ? "Open Existing Demo" : "Load Demo Project"}
                    </button>
                    {existingDemos.length > 0 && (
                      <button
                        type="button"
                        disabled={isImporting || backendUnavailable}
                        onClick={() => setConfirmNewDemoModal(true)}
                        className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#5C5852]" />
                        New Session
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </SectionCard>

        {/* Projects List / Grid Explorer */}
        {projects.length === 0 ? (
          <EmptyState
            icon={FolderPlus}
            title="No projects imported yet"
            description="Choose GitHub Repository, ZIP Upload, or Demo Project above to start inspecting Python code, static security rules, and automated tests."
            action={{
              label: "Open Demo Project",
              icon: Play,
              disabled: backendUnavailable || isImporting,
              onClick: () => void handleDemoLaunch(false),
            }}
            secondaryAction={{
              label: "Import Modal",
              disabled: backendUnavailable || isImporting,
              onClick: onOpenImportModal,
            }}
          />
        ) : (
          <SectionCard
            title={
              <span className="flex items-center gap-2">
                Projects
                <span className="rounded-full bg-[#F4F2EE] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5C5852]">
                  {filteredProjects.length}
                </span>
              </span>
            }
            flush
          >
            <div className="border-b border-[#EFECE7] px-4 py-2.5">
              <ActionToolbar
                embedded
                searchValue={projectSearch}
                onSearchChange={setProjectSearch}
                searchPlaceholder="Filter projects by name, source, or status..."
                searchAriaLabel="Filter projects"
                rightSlot={
                  <>
                    <select
                      value={sourceFilter}
                      onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
                      aria-label="Filter by source type"
                      className="min-h-[38px] sm:min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-2.5 text-xs text-[#181715] focus:border-[#B84A24] focus:outline-none"
                    >
                      <option value="all">All sources</option>
                      <option value="github">GitHub</option>
                      <option value="zip">ZIP</option>
                      <option value="demo">Demo</option>
                    </select>

                    <div className="inline-flex items-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-2">
                      <ArrowUpDown className="h-3 w-3 text-[#68635C]" />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortKey)}
                        aria-label="Sort projects"
                        className="min-h-[36px] sm:min-h-[34px] bg-transparent pl-1.5 pr-1 text-xs text-[#181715] focus:outline-none"
                      >
                        <option value="newest">Newest</option>
                        <option value="oldest">Oldest</option>
                        <option value="name">Name (A–Z)</option>
                        <option value="findings">Most findings</option>
                        <option value="status">Status</option>
                      </select>
                    </div>

                    <div className="inline-flex rounded-[6px] border border-[#E6E2DC] bg-[#F4F2EE] p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewMode("list")}
                        aria-label="List view"
                        aria-pressed={viewMode === "list"}
                        className={`flex min-h-[40px] min-w-[40px] sm:min-h-[30px] sm:min-w-[30px] items-center justify-center rounded-[5px] ${
                          viewMode === "list"
                            ? "bg-[#FFFFFF] text-[#181715]"
                            : "text-[#68635C] hover:text-[#181715]"
                        }`}
                      >
                        <List className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("grid")}
                        aria-label="Grid view"
                        aria-pressed={viewMode === "grid"}
                        className={`flex min-h-[40px] min-w-[40px] sm:min-h-[30px] sm:min-w-[30px] items-center justify-center rounded-[5px] ${
                          viewMode === "grid"
                            ? "bg-[#FFFFFF] text-[#181715]"
                            : "text-[#68635C] hover:text-[#181715]"
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                }
              />
            </div>

            {filteredProjects.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-[#68635C]">
                No projects match your active search or source filter.
              </div>
            ) : viewMode === "list" ? (
              <div className="divide-y divide-[#EFECE7]">
                {(showAllProjects || projectSearch.trim() || sourceFilter !== "all"
                  ? filteredProjects
                  : filteredProjects.slice(0, 10)
                ).map((proj) => {
                  const isSelected = activeProject?.id === proj.id;
                  const isRenaming = renamingId === proj.id;
                  return (
                    <div
                      key={proj.id}
                      className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                        isSelected ? "bg-[#FDF3EF]/60" : "hover:bg-[#FAF9F7]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={renameDraft}
                              maxLength={120}
                              autoFocus
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void submitRename(proj.id);
                                if (e.key === "Escape") setRenamingId(null);
                              }}
                              aria-label="New project name"
                              className="min-h-[38px] w-full sm:w-64 rounded-[6px] border border-[#B84A24] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#181715] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isMutatingProject || !renameDraft.trim()}
                              onClick={() => void submitRename(proj.id)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] bg-[#B84A24] px-3 text-[11px] font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              className="inline-flex min-h-[38px] items-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 text-[11px] text-[#5C5852] hover:bg-[#F4F2EE]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-2">
                              <SourceIcon type={proj.source_type} />
                              <button
                                type="button"
                                onClick={() => onSelectProject(proj)}
                                className="inline-flex min-h-[40px] sm:min-h-0 items-center truncate text-left text-[13px] font-semibold text-[#181715] hover:text-[#B84A24]"
                              >
                                {proj.name}
                              </button>
                              <StatusPill status={proj.status} />
                              {isSelected && (
                                <span className="rounded-[5px] border border-[#F4D0C2] bg-[#FDF3EF] px-1.5 py-0.5 text-[10px] font-medium text-[#B84A24]">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#68635C]">
                              <span className="font-mono uppercase">{proj.source_type}</span>
                              <span>{new Date(proj.created_at).toLocaleString()}</span>
                              {proj.status === "analyzed" && (
                                <span className="font-mono text-[#5C5852]">
                                  {proj.static_findings_count ?? 0} static ·{" "}
                                  {proj.ai_findings_count ?? 0} AI
                                </span>
                              )}
                              {proj.latest_test_total !== null && proj.latest_test_total !== undefined && (
                                <span className="font-mono text-[#5C5852]">
                                  Tests {proj.latest_test_passed ?? 0}/{proj.latest_test_total}
                                  {proj.latest_coverage_percentage !== null &&
                                  proj.latest_coverage_percentage !== undefined
                                    ? ` · ${proj.latest_coverage_percentage.toFixed(1)}% cov`
                                    : ""}
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>

                      {!isRenaming && (
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectProject(proj)}
                            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1 text-[11.5px] font-medium text-[#181715] hover:border-[#B84A24] hover:text-[#B84A24]"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(proj.id);
                              setRenameDraft(proj.name);
                            }}
                            aria-label={`Rename ${proj.name}`}
                            className="flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProject(proj)}
                            aria-label={`Delete ${proj.name}`}
                            className="flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] hover:border-[#FECDCA] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4">
                <ResponsiveGrid cols={3}>
                  {(showAllProjects || projectSearch.trim() || sourceFilter !== "all"
                    ? filteredProjects
                    : filteredProjects.slice(0, 12)
                  ).map((proj) => {
                    const isSelected = activeProject?.id === proj.id;
                    return (
                      <article
                        key={proj.id}
                        className={`flex h-full flex-col justify-between rounded-[8px] border p-3.5 transition-colors ${
                          isSelected
                            ? "border-[#B84A24] bg-[#FDF3EF]/40"
                            : "border-[#E6E2DC] bg-[#FAF9F7]/50 hover:bg-[#FFFFFF]"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <SourceIcon type={proj.source_type} />
                              <button
                                type="button"
                                onClick={() => onSelectProject(proj)}
                                className="inline-flex min-h-[40px] sm:min-h-0 items-center truncate text-left text-[13px] font-semibold text-[#181715] hover:text-[#B84A24]"
                              >
                                {proj.name}
                              </button>
                            </div>
                            <StatusPill status={proj.status} />
                          </div>
                          <div className="mt-2 space-y-1 text-[11px] text-[#5C5852]">
                            <div className="font-mono text-[#68635C]">
                              {new Date(proj.created_at).toLocaleDateString()} · {proj.source_type}
                            </div>
                            <div className="font-mono">
                              {proj.status === "analyzed"
                                ? `${proj.static_findings_count ?? 0} static · ${proj.ai_findings_count ?? 0} AI findings`
                                : "Static & AI scan pending"}
                            </div>
                            {proj.latest_test_total !== null && proj.latest_test_total !== undefined && (
                              <div className="font-mono">
                                Tests {proj.latest_test_passed ?? 0}/{proj.latest_test_total}
                                {proj.latest_coverage_percentage !== null &&
                                proj.latest_coverage_percentage !== undefined
                                  ? ` · ${proj.latest_coverage_percentage.toFixed(1)}% cov`
                                  : ""}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-[#EFECE7] pt-2.5">
                          <button
                            type="button"
                            onClick={() => onSelectProject(proj)}
                            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#B84A24] hover:underline"
                          >
                            Open Workspace
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setViewMode("list");
                                setRenamingId(proj.id);
                                setRenameDraft(proj.name);
                              }}
                              aria-label={`Rename ${proj.name}`}
                              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-[#5C5852] hover:bg-[#F4F2EE]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProject(proj)}
                              aria-label={`Delete ${proj.name}`}
                              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-[#5C5852] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </ResponsiveGrid>
              </div>
            )}
            {filteredProjects.length > (viewMode === "list" ? 10 : 12) &&
              !projectSearch.trim() &&
              sourceFilter === "all" && (
                <div className="flex items-center justify-between border-t border-[#EFECE7] px-4 py-2.5 text-xs">
                  <span className="text-[#68635C]">
                    Showing{" "}
                    {showAllProjects
                      ? filteredProjects.length
                      : Math.min(filteredProjects.length, viewMode === "list" ? 10 : 12)}{" "}
                    of {filteredProjects.length} projects
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllProjects((v) => !v)}
                    className="inline-flex min-h-[40px] sm:min-h-[30px] items-center rounded-[5px] px-2.5 py-1 font-medium text-[#B84A24] hover:bg-[#FDF3EF]"
                  >
                    {showAllProjects ? "Show fewer" : `Show all ${filteredProjects.length} projects`}
                  </button>
                </div>
              )}
          </SectionCard>
        )}
      </PageContainer>

      {confirmDeleteProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
        >
          <div className="w-full max-w-md rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] p-5 shadow-modal">
            <h3 id="delete-project-title" className="text-sm font-semibold text-[#181715]">
              Delete project session?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5852]">
              This permanently removes <strong>{confirmDeleteProject.name}</strong>, all persisted SQLite findings, AI runs, test executions, and its isolated workspace directory. Verified patterns in global Learning Memory are preserved.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={isMutatingProject}
                onClick={() => setConfirmDeleteProject(null)}
                className="min-h-[40px] sm:min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutatingProject}
                onClick={() => void executeDelete()}
                className="inline-flex min-h-[40px] sm:min-h-[36px] items-center gap-1.5 rounded-[6px] bg-[#B42318] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#911C13] disabled:opacity-50"
              >
                {isMutatingProject && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete Project
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmNewDemoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-demo-title"
        >
          <div className="w-full max-w-md rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] p-5 shadow-modal">
            <h3 id="new-demo-title" className="text-sm font-semibold text-[#181715]">
              Create independent Buggy Store session?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5852]">
              An existing Buggy Store demo workspace already exists. Opening it prevents duplicate sessions, while creating a new independent session clones a fresh isolated copy.
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmNewDemoModal(false)}
                className="min-h-[40px] sm:min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmNewDemoModal(false);
                  void handleDemoLaunch(false);
                }}
                className="min-h-[40px] sm:min-h-[36px] rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE]"
              >
                Open Existing Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmNewDemoModal(false);
                  void handleDemoLaunch(true);
                }}
                className="min-h-[40px] sm:min-h-[36px] rounded-[6px] bg-[#B84A24] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#9C3C1B]"
              >
                Create Fresh Session
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
