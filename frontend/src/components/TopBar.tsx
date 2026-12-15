import {
  Bot,
  FlaskConical,
  FolderGit2,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import type { AIStatusResponse, Project } from "../types/api";

interface TopBarProps {
  projects: Project[];
  activeProject: Project | null;
  aiStatus: AIStatusResponse | null;
  isImporting: boolean;
  isAnalyzing: boolean;
  isAiAnalyzing: boolean;
  isGeneratingTests: boolean;
  onSelectProject: (project: Project) => void;
  onOpenImportModal: () => void;
  onLoadDemo: () => void;
  onRunAnalysis: () => void;
  onRunAiAnalysis: () => void;
  onGenerateTests: () => void;
}

export function TopBar({
  projects,
  activeProject,
  aiStatus,
  isImporting,
  isAnalyzing,
  isAiAnalyzing,
  isGeneratingTests,
  onSelectProject,
  onOpenImportModal,
  onLoadDemo,
  onRunAnalysis,
  onRunAiAnalysis,
  onGenerateTests,
}: TopBarProps) {
  const busy = isImporting || isAnalyzing || isAiAnalyzing || isGeneratingTests;

  const statusLabel = isAnalyzing
    ? "Static Scan..."
    : isAiAnalyzing
      ? "AI Reasoning..."
      : isGeneratingTests
        ? "Generating Tests..."
        : isImporting
          ? "Importing..."
          : activeProject
            ? activeProject.status === "analyzed"
              ? "Analyzed"
              : "Imported"
            : "Idle";

  const statusColor = busy
    ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
    : activeProject?.status === "analyzed"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
      : "bg-charcoal-800 text-slate-400 border-charcoal-700";

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-charcoal-700 bg-charcoal-900 px-3">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-white shadow-sm">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight text-slate-100">
              TestPilot AI
            </span>
            <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-indigo-300">
              Phase 2
            </span>
          </div>
        </div>

        <div className="h-5 w-px bg-charcoal-700" />

        {projects.length > 0 ? (
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Select Project"
              value={activeProject?.id ?? ""}
              onChange={(e) => {
                const match = projects.find((p) => p.id === e.target.value);
                if (match) onSelectProject(match);
              }}
              className="max-w-[200px] rounded border border-charcoal-700 bg-charcoal-850 px-2 py-1 text-xs font-medium text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {!activeProject && <option value="">Select workspace...</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.source_type})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span className="text-xs text-slate-500">No project loaded</span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {aiStatus && (
          <span
            title={
              aiStatus.connected
                ? `Groq connected: ${aiStatus.primary_model} (fallback: ${aiStatus.fallback_model})`
                : aiStatus.error || "Groq not connected"
            }
            className={`hidden items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] xl:flex ${
              aiStatus.connected
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                aiStatus.connected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {aiStatus.connected ? `Groq: ${aiStatus.primary_model}` : "Groq Offline"}
          </span>
        )}

        {/* Upcoming Phases 3 & 4 remain clearly labeled and disabled */}
        <div className="hidden items-center gap-1.5 2xl:flex">
          <button
            type="button"
            disabled
            title="Upcoming in Phase 3: Sandboxed Pytest & Coverage Execution"
            className="flex cursor-not-allowed items-center gap-1 rounded border border-charcoal-700/80 bg-charcoal-950/60 px-2 py-1 text-[11px] text-slate-500"
          >
            <FlaskConical className="h-3 w-3" />
            Pytest Runner (Phase 3)
          </button>
          <button
            type="button"
            disabled
            title="Upcoming in Phase 4: Self-Learning Feedback Loop"
            className="flex cursor-not-allowed items-center gap-1 rounded border border-charcoal-700/80 bg-charcoal-950/60 px-2 py-1 text-[11px] text-slate-500"
          >
            <Bot className="h-3 w-3" />
            Self-Learning (Phase 4)
          </button>
        </div>

        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusColor}`}>
          {statusLabel}
        </span>

        <button
          type="button"
          onClick={onLoadDemo}
          disabled={busy}
          className="rounded border border-charcoal-600 bg-charcoal-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-charcoal-700 disabled:opacity-50"
        >
          Load Demo Project
        </button>

        <button
          type="button"
          onClick={onOpenImportModal}
          disabled={busy}
          className="flex items-center gap-1.5 rounded border border-charcoal-600 bg-charcoal-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-charcoal-700 disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          Import
        </button>

        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={!activeProject || busy}
          className="flex items-center gap-1.5 rounded bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isAnalyzing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" />
          )}
          Run Analysis
        </button>

        <button
          type="button"
          onClick={onRunAiAnalysis}
          disabled={!activeProject || busy}
          className="flex items-center gap-1.5 rounded border border-indigo-400/40 bg-indigo-500/20 px-2.5 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isAiAnalyzing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          AI Analyze
        </button>

        <button
          type="button"
          onClick={onGenerateTests}
          disabled={!activeProject || busy}
          className="flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isGeneratingTests ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wand2 className="h-3.5 w-3.5" />
          )}
          Generate Pytest
        </button>
      </div>
    </header>
  );
}
