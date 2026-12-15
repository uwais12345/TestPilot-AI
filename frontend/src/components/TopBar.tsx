import { FolderArchive, GitBranch, Loader2, Play, Sparkles, Upload } from "lucide-react";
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
  onSelectProject,
  onOpenImportModal,
  onRunCompleteAnalysis,
  onRunStaticAnalysis,
  onRunAiAnalysis,
}: TopBarProps) {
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
      ? "Running Docker Tests"
      : isVerifyingFix
        ? "Verifying Fix"
        : isDebugging
          ? "Debugging"
          : isAiAnalyzing
            ? "AI Analysing"
            : isAnalyzing
              ? "Static Scanning"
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
                    : "No Project";

  const SourceIcon =
    activeProject?.source_type === "github"
      ? GitBranch
      : activeProject?.source_type === "zip"
        ? FolderArchive
        : Play;

  return (
    <header className="no-print flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E4DED7] bg-[#FFFFFF] px-4 text-[#242424]">
      {/* Left: Minimal text-only wordmark */}
      <div className="flex shrink-0 items-center">
        <span className="text-[20px] font-semibold tracking-tight text-[#242424]">
          TestPilot AI
        </span>
      </div>

      {/* Center: Compact Project Selector + Actual Status */}
      <div className="hidden min-w-0 items-center gap-2 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] px-2.5 py-1 md:flex">
        <SourceIcon className="h-3.5 w-3.5 shrink-0 text-[#686868]" />
        <select
          aria-label="Active Project"
          value={activeProject?.id ?? ""}
          onChange={(e) => {
            const match = projects.find((p) => p.id === e.target.value);
            if (match) onSelectProject(match);
          }}
          className="max-w-[220px] truncate bg-transparent pr-1 text-[13px] font-medium text-[#242424] focus:outline-none"
        >
          {!activeProject && (
            <option value="">Select a project...</option>
          )}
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

      {/* Right: System indicator, Import, Secondary actions, Primary Complete Analysis */}
      <div className="flex shrink-0 items-center gap-2">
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
                  : "bg-[#A66B12]"
            }`}
          />
          <span>
            {backendStatus === "checking"
              ? "Checking"
              : allReady
                ? "Ready"
                : "Partial"}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenImportModal}
          disabled={busy}
          className="flex items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 text-[13px] font-medium text-[#242424] transition-colors hover:bg-[#F4F1ED] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5 text-[#686868]" />
          <span className="hidden sm:inline">Import Project</span>
          <span className="sm:hidden">Import</span>
        </button>

        {activeProject && (
          <>
            <button
              type="button"
              onClick={onRunStaticAnalysis}
              disabled={busy}
              title="Run static AST, Ruff, and Bandit scan"
              className="hidden items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 text-[13px] font-medium text-[#242424] transition-colors hover:bg-[#F4F1ED] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
            >
              <Play className="h-3.5 w-3.5 text-[#686868]" />
              Static Scan
            </button>

            <button
              type="button"
              onClick={onRunAiAnalysis}
              disabled={busy}
              title="Run Groq AI defect and security reasoning"
              className="hidden items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-2.5 py-1.5 text-[13px] font-medium text-[#242424] transition-colors hover:bg-[#F4F1ED] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#A34E2C]" />
              AI Analysis
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onRunCompleteAnalysis}
          disabled={!activeProject || busy}
          className="flex items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPipelineRunning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          Run Complete Analysis
        </button>
      </div>
    </header>
  );
}
