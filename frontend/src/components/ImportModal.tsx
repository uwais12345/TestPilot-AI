import { useEffect, useRef, useState } from "react";
import { AlertCircle, FolderArchive, GitBranch, Loader2, Play, Plus, ShieldCheck, X } from "lucide-react";

interface ImportModalProps {
  open: boolean;
  isImporting: boolean;
  hasExistingDemo?: boolean;
  onClose: () => void;
  onUploadZip: (file: File) => Promise<boolean>;
  onImportGitHub: (url: string) => Promise<boolean>;
  onLoadDemo: (options?: { forceNew?: boolean }) => Promise<unknown>;
}

const MAX_ZIP_BYTES = 10 * 1024 * 1024;
const GITHUB_HTTPS_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/;

export function ImportModal({
  open,
  isImporting,
  hasExistingDemo = false,
  onClose,
  onUploadZip,
  onImportGitHub,
  onLoadDemo,
}: ImportModalProps) {
  const [mode, setMode] = useState<"github" | "zip">("github");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);
    closeBtnRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isImporting) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose, isImporting]);

  if (!open) return null;

  const handleFileChange = (file: File | null) => {
    setValidationError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setValidationError("Only .zip Python project archives are supported.");
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setValidationError("Archive exceeds the 10 MB upload limit.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleZipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isImporting) return;
    setValidationError(null);
    const ok = await onUploadZip(selectedFile);
    if (ok) {
      setSelectedFile(null);
      onClose();
    }
  };

  const handleGitHubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = repoUrl.trim();
    if (!trimmed || isImporting) return;
    if (!GITHUB_HTTPS_PATTERN.test(trimmed)) {
      setValidationError("Enter a valid public GitHub HTTPS URL (e.g. https://github.com/owner/repo).");
      return;
    }
    setValidationError(null);
    const ok = await onImportGitHub(trimmed);
    if (ok) {
      setRepoUrl("");
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/40 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#EFECE7] px-4 py-3">
          <h2 id="import-modal-title" className="text-sm font-semibold text-[#181715]">
            Import Python Project
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[6px] text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-2 gap-1 rounded-[7px] border border-[#E6E2DC] bg-[#F4F2EE] p-1">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                setMode("github");
                setValidationError(null);
              }}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-[5px] py-1 text-xs font-medium transition-colors ${
                mode === "github"
                  ? "bg-[#FFFFFF] text-[#181715] shadow-card"
                  : "text-[#5C5852] hover:text-[#181715]"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5 text-[#B84A24]" />
              GitHub HTTPS
            </button>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                setMode("zip");
                setValidationError(null);
              }}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-[5px] py-1 text-xs font-medium transition-colors ${
                mode === "zip"
                  ? "bg-[#FFFFFF] text-[#181715] shadow-card"
                  : "text-[#5C5852] hover:text-[#181715]"
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5 text-[#B84A24]" />
              ZIP Archive
            </button>
          </div>

          {validationError && (
            <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] p-2.5 text-[11.5px] text-[#B42318]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {isImporting && (
            <div className="mt-3 flex items-center gap-2 rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-2.5 text-[11.5px] text-[#181715]">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#B84A24]" />
              <span>
                {mode === "github"
                  ? "Cloning repository safely into isolated workspace (submodules & hooks disabled)..."
                  : "Validating archive, indexing Python files, and scanning dependencies..."}
              </span>
            </div>
          )}

          {mode === "github" ? (
            <form onSubmit={handleGitHubSubmit} className="mt-4 space-y-3">
              <label htmlFor="github-url-input" className="block text-xs text-[#5C5852]">
                Public GitHub HTTPS URL (only{" "}
                <code className="font-mono text-[#181715]">https://github.com/owner/repo</code>):
              </label>
              <input
                id="github-url-input"
                type="url"
                disabled={isImporting}
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="https://github.com/owner/repository"
                className="min-h-[40px] w-full rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-3 py-2 font-mono text-xs text-[#181715] placeholder:text-[#68635C] focus:border-[#B84A24] focus:bg-[#FFFFFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!repoUrl.trim() || isImporting}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#B84A24] py-2 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Clone &amp; Inspect Repository
              </button>
            </form>
          ) : (
            <form onSubmit={handleZipSubmit} className="mt-4 space-y-3">
              <label htmlFor="zip-upload-input" className="block text-xs text-[#5C5852]">
                Supported: <code className="font-mono text-[#181715]">.zip</code> Python projects
                (.py, requirements.txt, pyproject.toml; max 10 MB).
              </label>
              <input
                id="zip-upload-input"
                type="file"
                accept=".zip,application/zip"
                disabled={isImporting}
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                className="block w-full rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-3 py-2 text-xs text-[#181715] file:mr-3 file:rounded-[5px] file:border-0 file:bg-[#B84A24] file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#9C3C1B]"
              />
              {selectedFile && (
                <div className="text-[11px] font-mono text-[#5C5852]">
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </div>
              )}
              <button
                type="submit"
                disabled={!selectedFile || isImporting}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#B84A24] py-2 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upload &amp; Inspect Project
              </button>
            </form>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-[#EFECE7] bg-[#FAF9F7] p-2.5 text-[11px] text-[#5C5852]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
            <span>
              Uploaded code remains strictly read-only and never runs on the host. Symlinks and path traversal entries are blocked.
            </span>
          </div>

          <div className="mt-4 border-t border-[#EFECE7] pt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isImporting}
              onClick={async () => {
                await onLoadDemo({ forceNew: false });
                onClose();
              }}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] px-3 py-2 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#B84A24]" />
              {hasExistingDemo ? "Open Existing Demo" : 'Load Demo ("Buggy Store")'}
            </button>
            {hasExistingDemo && (
              <button
                type="button"
                disabled={isImporting}
                onClick={async () => {
                  await onLoadDemo({ forceNew: true });
                  onClose();
                }}
                title="Create a fresh independent demo workspace session"
                className="flex min-h-[40px] items-center justify-center gap-1 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
