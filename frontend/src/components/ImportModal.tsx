import { useEffect, useRef, useState } from "react";
import { AlertCircle, FolderArchive, GitBranch, Loader2, Play, ShieldCheck, X } from "lucide-react";

interface ImportModalProps {
  open: boolean;
  isImporting: boolean;
  onClose: () => void;
  onUploadZip: (file: File) => Promise<boolean>;
  onImportGitHub: (url: string) => Promise<boolean>;
  onLoadDemo: () => Promise<void>;
}

const MAX_ZIP_BYTES = 10 * 1024 * 1024;
const GITHUB_HTTPS_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/;

export function ImportModal({
  open,
  isImporting,
  onClose,
  onUploadZip,
  onImportGitHub,
  onLoadDemo,
}: ImportModalProps) {
  const [mode, setMode] = useState<"zip" | "github">("zip");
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#242424]/40 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#E4DED7] px-4 py-3">
          <h2 id="import-modal-title" className="text-sm font-semibold text-[#242424]">
            Import Python Project
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded p-1 text-[#686868] hover:bg-[#F4F1ED] hover:text-[#242424] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] p-1">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                setMode("zip");
                setValidationError(null);
              }}
              className={`flex min-h-[40px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-[5px] py-1.5 text-xs font-semibold transition-colors ${
                mode === "zip" ? "bg-[#A34E2C] text-white" : "text-[#686868] hover:text-[#242424]"
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              ZIP Archive
            </button>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                setMode("github");
                setValidationError(null);
              }}
              className={`flex min-h-[40px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-[5px] py-1.5 text-xs font-semibold transition-colors ${
                mode === "github"
                  ? "bg-[#A34E2C] text-white"
                  : "text-[#686868] hover:text-[#242424]"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              GitHub HTTPS
            </button>
          </div>

          {validationError && (
            <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[11.5px] text-[#B42318]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {isImporting && (
            <div className="mt-3 flex items-center gap-2 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-2.5 text-[11.5px] text-[#242424]">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#A34E2C]" />
              <span>
                {mode === "github"
                  ? "Cloning repository safely into isolated workspace (submodules & hooks disabled)..."
                  : "Validating archive, indexing Python files, and scanning dependencies..."}
              </span>
            </div>
          )}

          {mode === "zip" ? (
            <form onSubmit={handleZipSubmit} className="mt-4 space-y-3">
              <label htmlFor="zip-upload-input" className="block text-xs text-[#686868]">
                Supported: <code className="font-mono text-[#242424]">.zip</code> Python projects
                (.py, requirements.txt, pyproject.toml; max 10 MB).
              </label>
              <input
                id="zip-upload-input"
                type="file"
                accept=".zip,application/zip"
                disabled={isImporting}
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                className="block w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 text-xs text-[#242424] file:mr-3 file:rounded file:border-0 file:bg-[#A34E2C] file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#8D4023]"
              />
              {selectedFile && (
                <div className="text-[11px] font-mono text-[#686868]">
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </div>
              )}
              <button
                type="submit"
                disabled={!selectedFile || isImporting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#A34E2C] py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upload &amp; Inspect Project
              </button>
            </form>
          ) : (
            <form onSubmit={handleGitHubSubmit} className="mt-4 space-y-3">
              <label htmlFor="github-url-input" className="block text-xs text-[#686868]">
                Public GitHub HTTPS URL (only{" "}
                <code className="font-mono text-[#242424]">https://github.com/owner/repo</code>):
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
                className="min-h-[42px] w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 font-mono text-xs text-[#242424] placeholder:text-[#686868] focus:border-[#A34E2C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!repoUrl.trim() || isImporting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#A34E2C] py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Clone &amp; Inspect Repository
              </button>
            </form>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-2.5 text-[11px] text-[#686868]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#237A45]" />
            <span>
              Uploaded projects are read-only and never executed on the host. Symlinks and path traversal entries are blocked.
            </span>
          </div>

          <div className="mt-4 border-t border-[#E4DED7] pt-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={async () => {
                await onLoadDemo();
                onClose();
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] py-2 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#A34E2C]" />
              Or Load Built-in Demo (&quot;Buggy Store&quot;)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
