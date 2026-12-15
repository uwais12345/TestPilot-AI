import { useState } from "react";
import { AlertTriangle, Container, Loader2, ShieldAlert, X } from "lucide-react";
import type { GeneratedTest, Project, RunnerStatusResponse } from "../types/api";

interface ExecutionPermissionModalProps {
  open: boolean;
  project: Project | null;
  generatedTests: GeneratedTest[];
  runnerStatus: RunnerStatusResponse | null;
  isRunningTests: boolean;
  onClose: () => void;
  onConfirmRun: (
    selectedTestIds: string[],
    includeExistingTests: boolean,
    permissionGranted: boolean
  ) => Promise<boolean>;
}

export function ExecutionPermissionModal({
  open,
  project,
  generatedTests,
  runnerStatus,
  isRunningTests,
  onClose,
  onConfirmRun,
}: ExecutionPermissionModalProps) {
  const [includeExisting, setIncludeExisting] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => generatedTests.map((t) => t.id));
  const [permissionGranted, setPermissionGranted] = useState(false);

  if (!open || !project) return null;

  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissionGranted || !dockerReady) return;
    const ok = await onConfirmRun(selectedIds, includeExisting, permissionGranted);
    if (ok) {
      setPermissionGranted(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-charcoal-700 bg-charcoal-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-charcoal-700 px-4 py-3">
          <div className="flex items-center gap-2">
            <Container className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Isolated Docker Test Execution Permission
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-charcoal-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 text-xs">
          <div className="rounded border border-charcoal-700 bg-charcoal-950/80 p-3">
            <div className="flex justify-between">
              <span className="text-slate-400">Active Project:</span>
              <span className="font-semibold text-slate-100">{project.name}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-400">Runner Image:</span>
              <span className="font-mono text-indigo-300">
                {runnerStatus?.runner_image || "testpilot-runner:py312"}
              </span>
            </div>
          </div>

          {!dockerReady && (
            <div className="flex items-start gap-2 rounded border border-rose-500/40 bg-rose-500/15 p-3 text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold">Docker Runner Unavailable</p>
                <p className="mt-0.5 text-[11px]">
                  {runnerStatus?.error || "Docker Engine is not reachable. Host execution is disabled."}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="font-semibold uppercase tracking-wider text-slate-400 text-[11px]">
              Select Tests to Execute
            </p>
            <label className="flex items-center gap-2 rounded border border-charcoal-700 bg-charcoal-950/60 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExisting}
                onChange={(e) => setIncludeExisting(e.target.checked)}
                className="accent-indigo-500"
              />
              <span className="text-slate-200">Include existing project tests (`tests/` directory)</span>
            </label>

            {generatedTests.length > 0 && (
              <div className="max-h-32 space-y-1 overflow-y-auto rounded border border-charcoal-700 bg-charcoal-950/60 p-2">
                {generatedTests.map((t) => (
                  <label key={t.id} className="flex items-center justify-between gap-2 px-1 py-1 cursor-pointer hover:bg-charcoal-850 rounded">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(t.id)}
                        onChange={() => toggleId(t.id)}
                        className="accent-indigo-500"
                      />
                      <span className="font-mono text-slate-200">{t.test_file_name}</span>
                    </span>
                    <span className="text-[10.5px] text-slate-500">{t.target_file}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="rounded border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Sandbox Boundaries &amp; Limitations
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-100/90">
              <li>Runs inside ephemeral Linux container (`--network none`, `512m` RAM, `1` CPU, `pids-limit 64`, `read-only` rootfs, `UID 10001`).</li>
              <li>Original workspace files are mounted read-only; no host credentials or Groq keys are exposed.</li>
              <li>Container isolation reduces risk but is not an absolute security guarantee.</li>
            </ul>
          </div>

          <label className="flex items-start gap-2 rounded border border-indigo-500/30 bg-indigo-500/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={permissionGranted}
              onChange={(e) => setPermissionGranted(e.target.checked)}
              className="mt-0.5 accent-indigo-500"
            />
            <span className="text-slate-200">
              I grant explicit permission to execute the selected tests inside the isolated Docker container.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-charcoal-600 bg-charcoal-800 px-3 py-1.5 font-medium text-slate-300 hover:bg-charcoal-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                !dockerReady ||
                !permissionGranted ||
                (!includeExisting && selectedIds.length === 0) ||
                isRunningTests
              }
              className="flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRunningTests && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Run Selected Tests
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
