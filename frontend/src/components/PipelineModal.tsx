import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../services/api";
import type { AIStatusResponse, Project, RunnerStatusResponse } from "../types/api";

type StageState = "Pending" | "Running" | "Completed" | "Failed" | "Skipped";

interface PipelineStage {
  id: string;
  label: string;
  state: StageState;
  detail: string;
}

interface PipelineModalProps {
  open: boolean;
  project: Project | null;
  aiStatus: AIStatusResponse | null;
  runnerStatus: RunnerStatusResponse | null;
  hasExistingStatic: boolean;
  hasExistingAi: boolean;
  hasExistingTests: boolean;
  onClose: () => void;
  onSyncProject: (project: Project) => Promise<void>;
  onRunningChange: (running: boolean) => void;
}

const INITIAL_STAGES: Array<{ id: string; label: string }> = [
  { id: "validate", label: "Validate imported project" },
  { id: "parse", label: "Parse source code and dependencies" },
  { id: "static", label: "Execute static analysis" },
  { id: "ai", label: "Perform AI defect analysis" },
  { id: "gentests", label: "Generate behaviour-based unit tests" },
  { id: "docker", label: "Execute tests in Docker" },
  { id: "debug", label: "Analyse test failures" },
  { id: "proposals", label: "Prepare proposed corrections" },
  { id: "report", label: "Generate consolidated report" },
];

export function PipelineModal({
  open,
  project,
  aiStatus,
  runnerStatus,
  hasExistingStatic,
  hasExistingAi,
  hasExistingTests,
  onClose,
  onSyncProject,
  onRunningChange,
}: PipelineModalProps) {
  const [stages, setStages] = useState<PipelineStage[]>(() =>
    INITIAL_STAGES.map((s) => ({ ...s, state: "Pending", detail: "Waiting" }))
  );
  const [aiConsent, setAiConsent] = useState(false);
  const [dockerConsent, setDockerConsent] = useState(false);
  const [reuseExisting, setReuseExisting] = useState(true);
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [failedFromIdx, setFailedFromIdx] = useState<number | null>(null);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  const runningRef = useRef(false);
  const latestRunIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setElapsedSec((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !runningRef.current) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !project) return null;

  const aiReady = Boolean(aiStatus?.configured && aiStatus?.connected);
  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);

  const updateStage = (id: string, state: StageState, detail: string) => {
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, state, detail } : s)));
  };

  const executePipelineFrom = async (startIndex: number) => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    onRunningChange(true);
    setPipelineError(null);
    setFailedFromIdx(null);

    if (startIndex === 0) {
      setElapsedSec(0);
      latestRunIdRef.current = null;
      setStages(INITIAL_STAGES.map((s) => ({ ...s, state: "Pending", detail: "Waiting" })));
    }

    const order = INITIAL_STAGES.map((s) => s.id);
    try {
      for (let i = startIndex; i < order.length; i++) {
        const sid = order[i];

        if (sid === "validate") {
          updateStage(sid, "Running", "Checking workspace files...");
          const files = await api.getProjectFiles(project.id);
          if (files.python_files === 0) {
            throw new Error("Project contains zero Python (.py) source files.");
          }
          updateStage(sid, "Completed", `${files.python_files} Python files validated`);
        } else if (sid === "parse") {
          updateStage(sid, "Running", "Parsing AST symbols and dependencies...");
          if (reuseExisting && hasExistingStatic) {
            const sum = await api.getSummary(project.id);
            updateStage(
              sid,
              "Completed",
              `Reused parsed symbols (${sum.measured_metrics.total_functions} functions, ${sum.dependencies.length} deps)`
            );
          } else {
            const res = await api.analyzeProject(project.id);
            updateStage(
              sid,
              "Completed",
              `Parsed ${res.summary.measured_metrics.total_python_files} files & ${res.summary.dependencies.length} dependencies`
            );
            updateStage(
              "static",
              "Completed",
              `${res.findings.length} static/security findings stored`
            );
          }
        } else if (sid === "static") {
          const sum = await api.getSummary(project.id);
          if (sum.status === "completed") {
            const total = Object.values(sum.tool_counts).reduce((a, b) => a + b, 0);
            updateStage(sid, "Completed", `${total} static/security findings persisted`);
          } else {
            updateStage(sid, "Running", "Running AST, Ruff, and Bandit...");
            const res = await api.analyzeProject(project.id);
            updateStage(sid, "Completed", `${res.findings.length} findings stored`);
          }
        } else if (sid === "ai") {
          if (!aiConsent || !aiReady) {
            updateStage(
              sid,
              "Skipped",
              !aiConsent ? "Skipped (external AI consent not granted)" : "Skipped (Groq unavailable)"
            );
          } else if (reuseExisting && hasExistingAi) {
            const existing = await api.getAiFindings(project.id);
            updateStage(
              sid,
              "Completed",
              `Reused persisted AI run (${existing.findings.length} findings)`
            );
          } else {
            updateStage(sid, "Running", "Reasoning with Groq AI...");
            const aiRes = await api.runAiAnalysis(project.id, aiConsent);
            updateStage(
              sid,
              "Completed",
              `${aiRes.findings.length} findings via ${aiRes.model_used}`
            );
          }
        } else if (sid === "gentests") {
          if (!aiConsent || !aiReady) {
            updateStage(sid, "Skipped", "Skipped (requires AI consent & Groq connectivity)");
          } else if (reuseExisting && hasExistingTests) {
            const list = await api.listGeneratedTests(project.id);
            updateStage(sid, "Completed", `Reused ${list.total_tests} generated test suite(s)`);
          } else {
            updateStage(sid, "Running", "Generating behaviour-driven Pytest suites...");
            const gen = await api.generateTests(project.id, null, true);
            updateStage(sid, "Completed", `Generated ${gen.total_tests} Pytest suite(s)`);
          }
        } else if (sid === "docker") {
          if (!dockerConsent || !dockerReady) {
            updateStage(
              sid,
              "Skipped",
              !dockerConsent
                ? "Skipped (Docker execution permission not granted)"
                : "Skipped (Docker unavailable)"
            );
          } else {
            updateStage(sid, "Running", "Executing tests inside isolated Docker container...");
            const genList = await api.listGeneratedTests(project.id);
            const selectedIds = genList.tests.filter((t) => t.syntax_valid).map((t) => t.id);
            const run = await api.runTestsInSandbox(project.id, selectedIds, true, true);
            latestRunIdRef.current = run.id;
            updateStage(
              sid,
              "Completed",
              `${run.passed}/${run.total_tests} passed, coverage ${
                run.coverage_percentage !== null ? `${run.coverage_percentage.toFixed(1)}%` : "N/A"
              }`
            );
          }
        } else if (sid === "debug") {
          const runs = latestRunIdRef.current
            ? [await api.getTestRun(latestRunIdRef.current)]
            : await api.listTestRuns(project.id);
          const targetRun = runs[0] ?? null;
          if (!targetRun || targetRun.failed + targetRun.errors === 0) {
            updateStage(sid, "Skipped", "No failed tests to debug");
          } else if (!aiConsent || !aiReady) {
            updateStage(sid, "Skipped", "Skipped (requires AI consent & Groq)");
          } else {
            updateStage(sid, "Running", "Debugging failed tests in compact batches...");
            const dbg = await api.debugTestRun(targetRun.id, true);
            updateStage(
              sid,
              "Completed",
              `${dbg.proposals.length} proposal(s) generated via ${dbg.model_used}`
            );
            updateStage(
              "proposals",
              "Completed",
              `${dbg.proposals.length} reviewable patch diff(s) ready in Fix Verification`
            );
          }
        } else if (sid === "proposals") {
          setStages((prev) =>
            prev.map((s) =>
              s.id === "proposals" && s.state === "Pending"
                ? { ...s, state: "Skipped", detail: "Requires debug proposals" }
                : s
            )
          );
        } else if (sid === "report") {
          updateStage(sid, "Running", "Compiling consolidated SQLite report...");
          await api.getQualityReport(project.id);
          updateStage(sid, "Completed", "Consolidated report ready");
        }
      }

      await onSyncProject(project);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Pipeline stage failed.";
      setPipelineError(msg);
      setStages((prev) => {
        const failedIdx = prev.findIndex((s) => s.state === "Running");
        if (failedIdx >= 0) {
          setFailedFromIdx(failedIdx);
          return prev.map((s, idx) =>
            idx === failedIdx ? { ...s, state: "Failed", detail: msg } : s
          );
        }
        return prev;
      });
      await onSyncProject(project);
    } finally {
      runningRef.current = false;
      setRunning(false);
      onRunningChange(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pipeline-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[8px] border border-[#EAE6DF] bg-[#FFFFFF] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#EAE6DF] px-4 py-3">
          <div>
            <h2 id="pipeline-modal-title" className="text-sm font-semibold text-[#181715]">
              Complete Analysis Pipeline — {project.name}
            </h2>
            <p className="text-[11.5px] text-[#5C5852]">
              Orchestrates existing static, AI, Docker, debugging, and reporting engines sequentially.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[#5C5852] hover:bg-[#F4F2EE] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-xs">
          {/* Consent & Efficiency Checkpoints */}
          <div className="space-y-2 rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-3">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={aiConsent}
                disabled={running}
                onChange={(e) => setAiConsent(e.target.checked)}
                className="mt-0.5 accent-[#B84A24]"
              />
              <span className="text-[#181715]">
                <strong>External AI Consent:</strong> Allow sending secret-redacted Python source and
                tracebacks to Groq ({aiReady ? "Connected" : "Unavailable"}).
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={dockerConsent}
                disabled={running}
                onChange={(e) => setDockerConsent(e.target.checked)}
                className="mt-0.5 accent-[#B84A24]"
              />
              <span className="text-[#181715]">
                <strong>Isolated Execution Permission:</strong> Authorize running project &amp;
                generated tests inside ephemeral Docker ({dockerReady ? "Ready" : "Unavailable"}).
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={reuseExisting}
                disabled={running}
                onChange={(e) => setReuseExisting(e.target.checked)}
                className="mt-0.5 accent-[#B84A24]"
              />
              <span className="text-[#5C5852]">
                Reuse existing completed static/AI/test artifacts when present (conserves 8,000 TPM budget).
              </span>
            </label>
          </div>

          <div className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#B54708] flex items-center gap-2">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            Sandbox patch verification always requires separate approval inside Fix Verification.
          </div>

          {pipelineError && (
            <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11.5px] text-[#B42318]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                Stage Interrupted (Completed stages preserved)
              </div>
              <p className="mt-0.5">{pipelineError}</p>
            </div>
          )}

          {/* Stage Progress List */}
          <div className="max-h-64 overflow-y-auto divide-y divide-[#EAE6DF] rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF]">
            {stages.map((st, idx) => {
              const Icon =
                st.state === "Completed"
                  ? CheckCircle2
                  : st.state === "Running"
                    ? Loader2
                    : st.state === "Failed"
                      ? XCircle
                      : Circle;
              return (
                <div key={st.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        st.state === "Completed"
                          ? "text-[#15803D]"
                          : st.state === "Running"
                            ? "animate-spin text-[#B84A24]"
                            : st.state === "Failed"
                              ? "text-[#B42318]"
                              : "text-[#EAE6DF]"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-[#181715]">
                        {idx + 1}. {st.label}
                      </div>
                      <div className="truncate text-[11px] text-[#5C5852]">{st.detail}</div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                      st.state === "Completed"
                        ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                        : st.state === "Running"
                          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B54708]"
                          : st.state === "Failed"
                            ? "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                            : "border-[#EAE6DF] bg-[#FAF9F7] text-[#5C5852]"
                    }`}
                  >
                    {st.state}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Footer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="flex items-center gap-1.5 font-mono text-[11.5px] text-[#5C5852]">
              <Clock className="h-3.5 w-3.5" />
              Elapsed: {elapsedSec}s
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {failedFromIdx !== null && !running && (
                <button
                  type="button"
                  onClick={() => void executePipelineFrom(failedFromIdx)}
                  className="flex items-center gap-1.5 rounded-[6px] border border-[#B84A24] bg-[#FFFFFF] px-3 py-1.5 font-semibold text-[#B84A24] hover:bg-[#FAF9F7]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Failed Stage
                </button>
              )}
              <button
                type="button"
                disabled={running}
                onClick={onClose}
                className="rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3 py-1.5 font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
              >
                Close
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => void executePipelineFrom(0)}
                className="flex items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 font-semibold text-white hover:bg-[#9C3C1B] disabled:opacity-50"
              >
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {running ? "Running..." : "Start Pipeline"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
