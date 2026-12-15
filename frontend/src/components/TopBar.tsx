import { useEffect, useRef, useState } from "react";
import {
  FolderArchive,
  GitBranch,
  Loader2,
  Menu,
  MoreVertical,
  Play,
  Sparkles,
  Upload,
} from "lucide-react";
import type { AIStatusResponse, Project, RunnerStatusResponse } from "../types/api";

interface TopBarProps {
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

export function TopBar({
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const busy =
    isImporting ||
    isAnalyzing ||
    isAiAnalyzing ||
    isGeneratingTests ||
    isRunningTests ||
    isDebugging ||
    isVerifyingFix ||
    isPipelineRunning;

  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);
  const groqReady = Boolean(aiStatus?.connected);
  const allReady = backendStatus === "connected" && groqReady && dockerReady;

  const statusText = isPipelineRunning
    ? "Running Pipeline"
    : isRunningTests
      ? "Docker Tests"
      : isVerifyingFix
        ? "Verifying Fix"
        : isDebugging
          ? "Debugging"
          : isAiAnalyzing
            ? "AI Analysing"
            : isAnalyzing
              ? "Scanning"
              : isGeneratingTests
                ? "Generating Tests"
                : isImporting
                  ? "Importing"
                  : activeProject
                    ? activeProject.status === "analyzed"
                      ? "Analysed"
                      : activeProject.status === "analysis_failed"
                        ? "Scan Failed"
                        : "Imported"
                    : "Ready";

  const SourceIcon =
    activeProject?.source_type === "github"
      ? GitBranch
      : activeProject?.source_type === "zip"
        ? FolderArchive
        : Play;

  return (
    <header className="no-print shrink-0 border-b border-[#E4DED7] bg-[#FFFFFF] text-[#242424]">
      <div className="flex h-14 items-center justify-between gap-2 px-3 md:px-4">
        {/* Left: Hamburger on mobile + Text-only wordmark */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="Open navigation menu"
            className="flex h-11 w-11 items-center justify-center rounded-[6px] text-[#242424] hover:bg-[#F4F1ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A34E2C] md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-[18px] font-semibold tracking-tight text-[#242424] sm:text-[20px]">
            TestPilot AI
          </span>
        </div>

        {/* Desktop/Tablet Center: Project Selector + Actual Status */}
        {projects.length > 0 && (
          <div className="hidden min-w-0 items-center gap-2 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] px-2.5 py-1 md:flex">
            <SourceIcon className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
            <select
              aria-label="Active Project"
              value={activeProject?.id ?? ""}
              onChange={(e) => {
                const match = projects.find((p) => p.id === e.target.value);
                if (match) onSelectProject(match);
              }}
              className="max-w-[180px] truncate bg-transparent pr-1 text-[13px] font-medium text-[#242424] focus:outline-none lg:max-w-[230px]"
            >
              {!activeProject && <option value="">Select project...</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.source_type})
                </option>
              ))}
            </select>
            <span className="h-3.5 w-px bg-[#E4DED7]" />
            <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium text-[#686868]">
              {busy && <Loader2 className="h-3 w-3 animate-spin text-[#A34E2C]" />}
              {statusText}
            </span>
          </div>
        )}

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            title={`Backend: ${backendStatus} | Groq AI: ${groqReady ? "connected" : "unavailable"} | Docker: ${dockerReady ? "ready" : "unavailable"}`}
            className="hidden items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-2.5 py-1 text-[12px] font-medium text-[#686868] xl:flex"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                backendStatus === "checking"
                  ? "bg-[#A66B12]"
                  : allReady
                    ? "bg-[#237A45]"
                    : backendStatus === "unavailable"
                      ? "bg-[#B42318]"
                      : "bg-[#A66B12]"
              }`}
            />
            <span>
              {backendStatus === "checking"
                ? "Checking"
                : backendStatus === "unavailable"
                  ? "API Offline"
                  : allReady
                    ? "Ready"
                    : "Partial"}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenImportModal}
            disabled={busy || backendStatus === "unavailable"}
            className="hidden items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5 text-[13px] font-medium text-[#242424] transition-colors hover:bg-[#F4F1ED] disabled:cursor-not-allowed disabled:opacity-50 md:flex"
          >
            <Upload className="h-3.5 w-3.5 text-[#686868]" />
            Import
          </button>

          {activeProject && (
            <>
              <button
                type="button"
                onClick={onRunStaticAnalysis}
                disabled={busy}
                className="hidden items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 text-[13px] font-medium text-[#242424] transition-colors hover:bg-[#F4F1ED] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
              >
                <Play className="h-3.5 w-3.5 text-[#686868]" />
                Static Scan
              </button>

              <button
                type="button"
                onClick={onRunAiAnalysis}
                disabled={busy || !groqReady}
                className="hidden items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 text-[13px] font-medium text-[#242424] transition-colors hover:bg-[#F4F1ED] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#A34E2C]" />
                AI Analysis
              </button>
            </>
          )}

          {/* Primary contextual action */}
          {activeProject ? (
            <button
              type="button"
              onClick={onRunCompleteAnalysis}
              disabled={busy}
              className="flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0 md:text-[13px]"
            >
              {isPipelineRunning || busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Run Complete Analysis</span>
              <span className="sm:hidden">Analyze</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenImportModal}
              disabled={busy || backendStatus === "unavailable"}
              className="flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50 md:hidden"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
          )}

          {/* Mobile & Tablet Overflow Menu for secondary actions */}
          <div className="relative lg:hidden" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More actions"
              aria-expanded={menuOpen}
              className="flex h-11 w-11 items-center justify-center rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] text-[#242424] hover:bg-[#F4F1ED] md:h-8 md:w-8"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-40 mt-1.5 w-52 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] py-1 shadow-modal text-xs">
                <button
                  type="button"
                  disabled={busy || backendStatus === "unavailable"}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenImportModal();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50 md:hidden"
                >
                  <Upload className="h-3.5 w-3.5 text-[#686868]" />
                  Import Project
                </button>
                {activeProject && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setMenuOpen(false);
                        onRunStaticAnalysis();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50 md:min-h-[36px]"
                    >
                      <Play className="h-3.5 w-3.5 text-[#686868]" />
                      Run Static Scan
                    </button>
                    <button
                      type="button"
                      disabled={busy || !groqReady}
                      onClick={() => {
                        setMenuOpen(false);
                        onRunAiAnalysis();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left font-medium text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50 md:min-h-[36px]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#A34E2C]" />
                      Run AI Analysis
                    </button>
                  </>
                )}
                <div className="mt-1 border-t border-[#E4DED7] px-3 py-2 text-[11px] text-[#686868]">
                  <div>API: {backendStatus}</div>
                  <div>Groq: {groqReady ? "Connected" : "Unavailable"}</div>
                  <div>Docker: {dockerReady ? "Ready" : "Unavailable"}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Secondary Row: Active Project Selector */}
      {projects.length > 0 && (
        <div className="flex items-center justify-between gap-2 border-t border-[#E4DED7] bg-[#FAF8F5] px-3 py-1.5 md:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <SourceIcon className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
            <select
              aria-label="Select Active Project"
              value={activeProject?.id ?? ""}
              onChange={(e) => {
                const match = projects.find((p) => p.id === e.target.value);
                if (match) onSelectProject(match);
              }}
              className="w-full min-w-0 truncate bg-transparent text-xs font-medium text-[#242424] focus:outline-none"
            >
              {!activeProject && <option value="">Select project...</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.source_type})
                </option>
              ))}
            </select>
          </div>
          <span className="shrink-0 text-[11px] font-medium text-[#686868]">
            {busy && <Loader2 className="mr-1 inline h-3 w-3 animate-spin text-[#A34E2C]" />}
            {statusText}
          </span>
        </div>
      )}
    </header>
  );
}
