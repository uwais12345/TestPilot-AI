import {
  FolderArchive,
  GitBranch,
  Loader2,
  Play,
  ShieldCheck,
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
  onSelectProject: (project: Project) => void;
  onOpenImportModal: () => void;
  onRunAiAnalysis: () => void;
  onRunStaticAnalysis: () => void;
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
  onSelectProject,
  onOpenImportModal,
  onRunAiAnalysis,
  onRunStaticAnalysis,
}: TopBarProps) {
  const busy =
    isImporting ||
    isAnalyzing ||
    isAiAnalyzing ||
    isGeneratingTests ||
    isRunningTests ||
    isDebugging ||
    isVerifyingFix;

  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);
  const groqReady = Boolean(aiStatus?.connected);
  const allReady = backendStatus === "connected" && groqReady && dockerReady;

  const statusText = isRunningTests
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
    <header className="no-print flex h-16 shrink-0 items-center justify-between border-b border-[#843D21] bg-[#9A4A2A] px-4 text-[#FFF8F3]">
      {/* Left: Original TestPilot AI Shield Logo + Brand */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#EE8654]/50 bg-[#BF5428] text-white shadow-sm">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[22px] font-bold leading-tight tracking-tight text-[#FFF8F3]">
              TestPilot AI
            </span>
            <span className="rounded-md border border-[#FFF8F3]/25 bg-[#BF5428] px-1.5 py-0.5 text-[11px] font-semibold text-white">
              v1.0.0
            </span>
          </div>
          <p className="truncate text-[12px] text-[#FCE8DB]/85">
            AI Software Quality Engineering
          </p>
        </div>
      </div>

      {/* Center: Project Selector + Source Icon + Actual Status */}
      <div className="hidden items-center gap-2.5 rounded-lg border border-[#FFF8F3]/20 bg-[#843D21]/60 px-3 py-1.5 lg:flex">
        {activeProject ? (
          <SourceIcon className="h-4 w-4 shrink-0 text-[#FCE8DB]" />
        ) : (
          <FolderArchive className="h-4 w-4 shrink-0 text-[#FCE8DB]/70" />
        )}
        <select
          aria-label="Active Project"
          value={activeProject?.id ?? ""}
          onChange={(e) => {
            const match = projects.find((p) => p.id === e.target.value);
            if (match) onSelectProject(match);
          }}
          className="max-w-[230px] rounded bg-transparent pr-2 text-[13px] font-semibold text-[#FFF8F3] focus:outline-none"
        >
          {!activeProject && (
            <option value="" className="bg-[#FFF8F3] text-[#2A1A14]">
              Select a project...
            </option>
          )}
          {projects.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#FFF8F3] text-[#2A1A14]">
              {p.name} ({p.source_type})
            </option>
          ))}
        </select>
        <span className="h-4 w-px bg-[#FFF8F3]/20" />
        <span className="flex items-center gap-1.5 rounded-md bg-[#FFF8F3]/15 px-2 py-0.5 text-[11px] font-medium text-[#FFF8F3]">
          {busy && <Loader2 className="h-3 w-3 animate-spin" />}
          {statusText}
        </span>
      </div>

      {/* Right: Import Project, Static Scan, Run AI Analysis, System Readiness */}
      <div className="flex items-center gap-2">
        <div
          title={`Backend: ${backendStatus} | Groq AI: ${groqReady ? "connected" : "unavailable"} | Docker: ${dockerReady ? "ready" : "unavailable"}`}
          className="hidden items-center gap-1.5 rounded-md border border-[#FFF8F3]/25 bg-[#843D21]/60 px-2.5 py-1.5 text-[12px] font-medium text-[#FFF8F3] xl:flex"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              backendStatus === "checking"
                ? "bg-[#FEF3C7]"
                : allReady
                  ? "bg-[#86EFAC]"
                  : "bg-[#EE8654]"
            }`}
          />
          <span>
            {backendStatus === "checking"
              ? "Checking..."
              : allReady
                ? "Systems Ready"
                : "Partial Readiness"}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenImportModal}
          disabled={busy}
          className="flex items-center gap-1.5 rounded-[6px] border border-[#FFF8F3]/35 bg-[#843D21]/70 px-3 py-1.5 text-[13px] font-medium text-[#FFF8F3] transition duration-150 hover:bg-[#BF5428] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          Import Project
        </button>

        {activeProject && (
          <button
            type="button"
            onClick={onRunStaticAnalysis}
            disabled={busy}
            className="hidden items-center gap-1.5 rounded-[6px] border border-[#FFF8F3]/35 bg-[#843D21]/70 px-3 py-1.5 text-[13px] font-medium text-[#FFF8F3] transition duration-150 hover:bg-[#BF5428] disabled:cursor-not-allowed disabled:opacity-50 sm:flex"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Run Static Scan
          </button>
        )}

        <button
          type="button"
          onClick={onRunAiAnalysis}
          disabled={!activeProject || busy}
          className="flex items-center gap-1.5 rounded-[6px] border border-[#EE8654]/50 bg-[#BF5428] px-3.5 py-1.5 text-[13px] font-semibold text-white shadow-sm transition duration-150 hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isAiAnalyzing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          Run AI Analysis
        </button>
      </div>
    </header>
  );
}
