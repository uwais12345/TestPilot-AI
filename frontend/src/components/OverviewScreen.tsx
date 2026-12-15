import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Container,
  FolderArchive,
  GitBranch,
  Play,
  Server,
  ShieldCheck,
} from "lucide-react";
import type { AIStatusResponse, Project, RunnerStatusResponse } from "../types/api";

interface OverviewScreenProps {
  projects: Project[];
  activeProject: Project | null;
  backendStatus: "checking" | "connected" | "unavailable";
  aiStatus: AIStatusResponse | null;
  runnerStatus: RunnerStatusResponse | null;
  isImporting: boolean;
  onLoadDemo: () => void;
  onOpenImportModal: () => void;
  onSelectProject: (project: Project) => void;
}

export function OverviewScreen({
  projects,
  activeProject,
  backendStatus,
  aiStatus,
  runnerStatus,
  isImporting,
  onLoadDemo,
  onOpenImportModal,
  onSelectProject,
}: OverviewScreenProps) {
  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);
  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Hero */}
        <section className="rounded-[10px] border border-[#F0DDD1] bg-[#FFF8F3] p-6 shadow-card">
          <div className="max-w-2xl">
            <h1 className="text-[22px] font-bold tracking-tight text-[#2A1A14]">
              Your code. Better quality.
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#756159]">
              Analyse source code, detect defects, generate tests and verify corrections in one
              intelligent workspace.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenImportModal}
              disabled={isImporting}
              className="flex items-center gap-2 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-4 py-2 text-[13px] font-semibold text-[#2A1A14] transition-colors hover:bg-[#FCE8DB] disabled:opacity-50"
            >
              <GitBranch className="h-4 w-4 text-[#BF5428]" />
              Import GitHub Repository
            </button>
            <button
              type="button"
              onClick={onOpenImportModal}
              disabled={isImporting}
              className="flex items-center gap-2 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-4 py-2 text-[13px] font-semibold text-[#2A1A14] transition-colors hover:bg-[#FCE8DB] disabled:opacity-50"
            >
              <FolderArchive className="h-4 w-4 text-[#BF5428]" />
              Upload ZIP Project
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={isImporting}
              className="flex items-center gap-2 rounded-[6px] bg-[#BF5428] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#A94420] disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              Load Demo Project
            </button>
          </div>
        </section>

        {/* Two-column layout: Recent Projects + System Readiness / Quick Start */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Recent Projects */}
          <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#F0DDD1] pb-3">
              <h2 className="text-[15px] font-semibold text-[#2A1A14]">Recent Projects</h2>
              <span className="text-xs font-medium text-[#756159]">
                {projects.length} stored in SQLite
              </span>
            </div>

            {projects.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-[#2A1A14]">No projects imported yet</p>
                <p className="mt-1 text-xs text-[#756159]">
                  Load the built-in <strong>Buggy Store</strong> demo or import your own Python
                  repository to begin.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[#F0DDD1]">
                {projects.slice(0, 8).map((proj) => {
                  const isActive = activeProject?.id === proj.id;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => onSelectProject(proj)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2.5 text-left transition-colors ${
                        isActive ? "bg-[#FBE2D0]" : "hover:bg-[#FCE8DB]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-semibold text-[#2A1A14]">
                            {proj.name}
                          </span>
                          <span className="rounded border border-[#F0DDD1] bg-[#FFF1E8] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#9A4A2A]">
                            {proj.source_type}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#756159]">
                          Imported {new Date(proj.created_at).toLocaleString()} · Status:{" "}
                          <span className="font-medium text-[#2A1A14]">{proj.status}</span>
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#BF5428]" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right column: System Readiness & Quick Start */}
          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
              <h2 className="border-b border-[#F0DDD1] pb-3 text-[15px] font-semibold text-[#2A1A14]">
                System Readiness
              </h2>
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-[#2A1A14]">
                    <Server className="h-3.5 w-3.5 text-[#BF5428]" />
                    FastAPI Backend
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      backendStatus === "connected"
                        ? "bg-[#E8F4E8] text-[#166534]"
                        : "bg-[#FEE2E2] text-[#B91C1C]"
                    }`}
                  >
                    {backendStatus === "connected"
                      ? "Connected"
                      : backendStatus === "checking"
                        ? "Checking"
                        : "Unavailable"}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-[#2A1A14]">
                    <BrainCircuit className="h-3.5 w-3.5 text-[#BF5428]" />
                    Groq AI ({aiStatus?.primary_model ?? "gpt-oss-120b"})
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      aiReady ? "bg-[#E8F4E8] text-[#166534]" : "bg-[#FEE2E2] text-[#B91C1C]"
                    }`}
                  >
                    {aiStatus ? (aiReady ? "Connected" : "Unavailable") : "Checking"}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-[#2A1A14]">
                    <Container className="h-3.5 w-3.5 text-[#BF5428]" />
                    Docker Runner ({runnerStatus?.runner_image ?? "py312"})
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      dockerReady ? "bg-[#E8F4E8] text-[#166534]" : "bg-[#FEE2E2] text-[#B91C1C]"
                    }`}
                  >
                    {runnerStatus ? (dockerReady ? "Ready" : "Unavailable") : "Checking"}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
              <h2 className="border-b border-[#F0DDD1] pb-3 text-[15px] font-semibold text-[#2A1A14]">
                Quick Start Workflow
              </h2>
              <ol className="mt-3 space-y-2 text-xs text-[#2A1A14]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF5428]" />
                  <span>
                    <strong>1. Import &amp; Parse:</strong> Load ZIP, GitHub HTTPS repo, or Buggy
                    Store safely without host execution.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF5428]" />
                  <span>
                    <strong>2. Static + AI Inspection:</strong> Run AST, Ruff, Bandit, and Groq
                    defect reasoning with consent.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF5428]" />
                  <span>
                    <strong>3. Isolated Test &amp; Verify:</strong> Execute Pytest in Docker, debug
                    failures, and test fixes in a sandbox copy.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF5428]" />
                  <span>
                    <strong>4. Learn &amp; Export:</strong> Save verified patterns to TF-IDF memory
                    and export the final quality report.
                  </span>
                </li>
              </ol>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
