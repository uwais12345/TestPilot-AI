import { useEffect, useState } from "react";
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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [permissionGranted, setPermissionGranted] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds(generatedTests.map((t) => t.id));
      setPermissionGranted(false);
    }
  }, [open, generatedTests]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1A14]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exec-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#F0DDD1] bg-[#FFF8F3] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#F0DDD1] px-4 py-3">
          <div className="flex items-center gap-2">
            <Container className="h-4 w-4 text-[#BF5428]" />
            <h2 id="exec-modal-title" className="text-sm font-semibold text-[#2A1A14]">
              Isolated Docker Test Execution Permission
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 text-xs">
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
            <div className="flex justify-between">
              <span className="text-[#756159]">Active Project:</span>
              <span className="font-semibold text-[#2A1A14]">{project.name}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-[#756159]">Runner Image:</span>
              <span className="font-mono font-medium text-[#9A4A2A]">
                {runnerStatus?.runner_image || "testpilot-runner:py312"}
              </span>
            </div>
          </div>

          {!dockerReady && (
            <div className="flex items-start gap-2 rounded-[8px] border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#B91C1C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Docker Runner Unavailable</p>
                <p className="mt-0.5 text-[11px]">
                  {runnerStatus?.error ||
                    "Docker Engine is not reachable. Direct host execution is permanently disabled."}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#756159]">
              Select Tests to Execute
            </p>
            <label className="flex cursor-pointer items-center gap-2 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2">
              <input
                type="checkbox"
                checked={includeExisting}
                onChange={(e) => setIncludeExisting(e.target.checked)}
                className="accent-[#BF5428]"
              />
              <span className="text-[#2A1A14]">
                Include existing developer tests (<code className="font-mono">tests/</code>)
              </span>
            </label>

            {generatedTests.length > 0 && (
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-2">
                {generatedTests.map((t) => (
                  <label
                    key={t.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-[#FCE8DB]"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(t.id)}
                        onChange={() => toggleId(t.id)}
                        className="accent-[#BF5428]"
                      />
                      <span className="font-mono text-[#2A1A14]">{t.test_file_name}</span>
                    </span>
                    <span className="text-[10.5px] text-[#756159]">{t.target_file}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[8px] border border-[#FCD34D] bg-[#FEF3C7] p-3 text-[11px] text-[#92400E]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-3.5 w-3.5" />
              Sandbox Boundaries &amp; Limitations
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>
                Runs inside ephemeral Linux container (<code className="font-mono">--network none</code>,{" "}
                <code className="font-mono">512m</code> RAM, 1 CPU,{" "}
                <code className="font-mono">pids-limit 64</code>, read-only rootfs, non-root user).
              </li>
              <li>
                Original workspace files are mounted read-only; no host credentials or Groq keys are
                exposed.
              </li>
              <li>Container isolation reduces risk but is not an absolute security guarantee.</li>
            </ul>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-[8px] border border-[#F0DDD1] bg-[#FFF1E8] p-3">
            <input
              type="checkbox"
              checked={permissionGranted}
              onChange={(e) => setPermissionGranted(e.target.checked)}
              className="mt-0.5 accent-[#BF5428]"
            />
            <span className="font-medium text-[#2A1A14]">
              I grant explicit permission to execute the selected tests inside the isolated Docker
              container.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 font-medium text-[#2A1A14] hover:bg-[#FCE8DB]"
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
              className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-4 py-1.5 font-semibold text-white hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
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
