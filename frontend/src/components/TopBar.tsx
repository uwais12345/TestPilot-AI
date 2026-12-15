import { useEffect, useRef, useState } from "react";
import {
  BrainCircuit,
  ChevronDown,
  FolderGit2,
  FolderArchive,
  Loader2,
  Menu,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { AIStatusResponse, Project, RunnerStatusResponse } from "../types/api";
import type { NavSection } from "./Sidebar";

interface TopBarProps {
  activeSection: NavSection;
  projects: Project[];
  activeProject: Project | null;
  backendStatus: "checking" | "connected" | "unavailable";
  aiStatus: AIStatusResponse | null;
  runnerStatus: RunnerStatusResponse | null;
  isImporting: boolean;
  isAnalyzing: boolean;
  isAiAnalyzing: boolean;
  isGeneratingTests: boolean;
  isRunningTests: boolean;
  isDebugging: boolean;
  isVerifyingFix: boolean;
  isPipelineRunning: boolean;
  onToggleMobileNav: () => void;
  onSelectProject: (project: Project) => void;
  onOpenImportModal: () => void;
  onRunCompleteAnalysis: () => void;
  onRunStaticAnalysis: () => void;
  onRunAiAnalysis: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: "Overview",
  workspace: "Code Workspace",
  ai_analysis: "AI Analysis",
  test_runner: "Test Runner",
  fix_verification: "Fix Verification",
  learning_memory: "Learning Memory",
  quality_reports: "Quality Reports",
};

function SourceBadge({ type }: { type: string }) {
  if (type === "github") return <FolderGit2 className="h-3.5 w-3.5 text-[#5C5852]" />;
  if (type === "zip") return <FolderArchive className="h-3.5 w-3.5 text-[#5C5852]" />;
  return <Wrench className="h-3.5 w-3.5 text-[#B84A24]" />;
}

export function TopBar({
  activeSection,
  projects,
  activeProject,
  backendStatus,
  aiStatus,
  runnerStatus,
  isImporting,
  isAnalyzing,
  isAiAnalyzing,
  isGeneratingTests,
  isRunningTests,
  isDebugging,
  isVerifyingFix,
  isPipelineRunning,
  onToggleMobileNav,
  onSelectProject,
  onOpenImportModal,
  onRunCompleteAnalysis,
  onRunStaticAnalysis,
  onRunAiAnalysis,
}: TopBarProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState("");
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const anyBusy =
    isImporting ||
    isAnalyzing ||
    isAiAnalyzing ||
    isGeneratingTests ||
    isRunningTests ||
    isDebugging ||
    isVerifyingFix ||
    isPipelineRunning;

  const busyLabel = isPipelineRunning
    ? "Running pipeline"
    : isImporting
      ? "Importing"
      : isAnalyzing
        ? "Scanning"
        : isAiAnalyzing
          ? "AI reasoning"
          : isGeneratingTests
            ? "Generating tests"
            : isRunningTests
              ? "Docker running"
              : isDebugging
                ? "Debugging"
                : isVerifyingFix
                  ? "Verifying fix"
                  : null;

  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);
  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);
  const apiReady = backendStatus === "connected";

  const filteredProjects = projects.filter((p) => {
    const q = projectFilter.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.source_type.toLowerCase().includes(q);
  });

  return (
    <header className="no-print relative z-30 shrink-0 border-b border-[#E6E2DC] bg-[#FFFFFF]">
      <div className="flex h-[52px] items-center justify-between gap-2 px-3 sm:px-4">
        {/* Left: Navigation Drawer + Wordmark + Breadcrumb Project Switcher */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5 overflow-hidden">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="Toggle navigation drawer"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-[6px] text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715] md:hidden"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <span className="shrink-0 text-[14px] sm:text-[15px] font-semibold tracking-tight text-[#181715]">
            TestPilot<span className="ml-1 text-[#B84A24]">AI</span>
          </span>

          <span className="hidden text-[#D6D1C9] sm:inline" aria-hidden="true">
            /
          </span>

          {/* Linear/Vercel-inspired Project Switcher */}
          <div className="relative min-w-0 flex-1 sm:flex-initial" ref={switcherRef}>
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-expanded={switcherOpen}
              aria-label="Switch active project"
              className="flex min-h-[34px] w-full max-w-full sm:max-w-[230px] items-center gap-1.5 rounded-[6px] border border-transparent px-1.5 sm:px-2 py-1 text-left text-[12.5px] sm:text-[13px] font-medium text-[#181715] transition-colors hover:border-[#E6E2DC] hover:bg-[#FAF9F7]"
            >
              {activeProject ? (
                <>
                  <SourceBadge type={activeProject.source_type} />
                  <span className="truncate">{activeProject.name}</span>
                </>
              ) : (
                <span className="truncate text-[#5C5852]">Select project</span>
              )}
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#857F77]" />
            </button>

            {switcherOpen && (
              <div className="absolute left-0 top-full z-50 mt-1.5 w-72 max-w-[calc(100vw-24px)] rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] shadow-popover">
                <div className="border-b border-[#EFECE7] p-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#857F77]" />
                    <input
                      type="search"
                      value={projectFilter}
                      onChange={(e) => setProjectFilter(e.target.value)}
                      placeholder="Find project..."
                      autoFocus
                      className="h-8 w-full rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] pl-8 pr-2.5 text-xs text-[#181715] placeholder:text-[#857F77] focus:border-[#B84A24] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto p-1">
                  {filteredProjects.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[#857F77]">
                      No matching projects
                    </div>
                  ) : (
                    filteredProjects.map((p) => {
                      const isCurrent = p.id === activeProject?.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onSelectProject(p);
                            setSwitcherOpen(false);
                            setProjectFilter("");
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-xs transition-colors ${
                            isCurrent
                              ? "bg-[#FDF3EF] font-medium text-[#181715]"
                              : "text-[#181715] hover:bg-[#F4F2EE]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <SourceBadge type={p.source_type} />
                            <span className="truncate">{p.name}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] text-[#857F77]">
                            {p.status === "analyzed" ? `${p.static_findings_count ?? 0} static` : p.status}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="border-t border-[#EFECE7] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSwitcherOpen(false);
                      onOpenImportModal();
                    }}
                    className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-xs font-medium text-[#B84A24] hover:bg-[#FDF3EF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Import repository or archive
                  </button>
                </div>
              </div>
            )}
          </div>

          <span className="hidden text-[#D6D1C9] lg:inline" aria-hidden="true">
            /
          </span>
          <span className="hidden text-[13px] text-[#5C5852] lg:inline">
            {SECTION_LABELS[activeSection]}
          </span>
        </div>

        {/* Right: Telemetry, Busy State, Secondary & Primary Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {busyLabel && (
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#FEDF89] bg-[#FFFAEB] px-2.5 py-0.5 text-[11px] font-medium text-[#B54708]">
              <Loader2 className="h-3 w-3 animate-spin" />
              {busyLabel}
            </span>
          )}

          {/* Compact System Health Readout */}
          <div
            className="hidden xl:flex items-center gap-2.5 rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-2.5 py-1 text-[11px] text-[#5C5852]"
            title={`API: ${backendStatus} · Groq: ${aiReady ? "ready" : "unavailable"} · Docker: ${dockerReady ? "ready" : "unavailable"}`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${apiReady ? "bg-[#15803D]" : "bg-[#B42318]"}`} />
              API
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${aiReady ? "bg-[#15803D]" : "bg-[#B54708]"}`} />
              Groq
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${dockerReady ? "bg-[#15803D]" : "bg-[#B54708]"}`} />
              Docker
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenImportModal}
            disabled={isImporting}
            className="hidden sm:inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] transition-colors hover:bg-[#FAF9F7] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 text-[#5C5852]" />
            Import
          </button>

          {activeProject ? (
            <>
              <button
                type="button"
                onClick={onRunCompleteAnalysis}
                disabled={anyBusy}
                className="inline-flex min-h-[38px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-3 sm:px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {anyBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                <span className="hidden sm:inline">Run Pipeline</span>
                <span className="sm:hidden">Run</span>
              </button>

              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setActionsMenuOpen((v) => !v)}
                  aria-label="Run individual analysis engines"
                  aria-expanded={actionsMenuOpen}
                  className="flex min-h-[38px] min-w-[36px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] transition-colors hover:bg-[#FAF9F7] hover:text-[#181715]"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                {actionsMenuOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] p-1 shadow-popover">
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => {
                        setActionsMenuOpen(false);
                        onRunStaticAnalysis();
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-xs text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#B84A24]" />
                      Run Static Scan (AST/Ruff/Bandit)
                    </button>
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => {
                        setActionsMenuOpen(false);
                        onRunAiAnalysis();
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-xs text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
                    >
                      <BrainCircuit className="h-3.5 w-3.5 text-[#B84A24]" />
                      Run Groq AI Analysis
                    </button>
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => {
                        setActionsMenuOpen(false);
                        onOpenImportModal();
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-xs text-[#181715] hover:bg-[#F4F2EE] sm:hidden"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#5C5852]" />
                      Import Project
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenImportModal}
              disabled={isImporting}
              className="inline-flex min-h-[38px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9C3C1B] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Import Project
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
