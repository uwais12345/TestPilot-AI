import { useEffect, useState } from "react";
import { FolderArchive, GitBranch, Loader2, Play, X } from "lucide-react";

interface ImportModalProps {
  open: boolean;
  isImporting: boolean;
  onClose: () => void;
  onUploadZip: (file: File) => Promise<boolean>;
  onImportGitHub: (url: string) => Promise<boolean>;
  onLoadDemo: () => Promise<void>;
}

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

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleZipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    const ok = await onUploadZip(selectedFile);
    if (ok) {
      setSelectedFile(null);
      onClose();
    }
  };

  const handleGitHubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;
    const ok = await onImportGitHub(repoUrl.trim());
    if (ok) {
      setRepoUrl("");
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#242424]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-md rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#E4DED7] px-4 py-3">
          <h2 id="import-modal-title" className="text-sm font-semibold text-[#242424]">
            Import Python Project
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[#686868] hover:bg-[#F4F1ED] hover:text-[#242424]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] p-1">
            <button
              type="button"
              onClick={() => setMode("zip")}
              className={`flex items-center justify-center gap-1.5 rounded-[5px] py-1.5 text-xs font-semibold transition-colors ${
                mode === "zip" ? "bg-[#A34E2C] text-white" : "text-[#686868] hover:text-[#242424]"
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              ZIP Archive
            </button>
            <button
              type="button"
              onClick={() => setMode("github")}
              className={`flex items-center justify-center gap-1.5 rounded-[5px] py-1.5 text-xs font-semibold transition-colors ${
                mode === "github"
                  ? "bg-[#A34E2C] text-white"
                  : "text-[#686868] hover:text-[#242424]"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              GitHub HTTPS
            </button>
          </div>

          {mode === "zip" ? (
            <form onSubmit={handleZipSubmit} className="mt-4 space-y-3">
              <label className="block text-xs text-[#686868]">
                Select a <code className="font-mono text-[#242424]">.zip</code> Python archive (max
                10 MB; traversal and symlinks rejected):
              </label>
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 text-xs text-[#242424] file:mr-3 file:rounded file:border-0 file:bg-[#A34E2C] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#8D4023]"
              />
              <button
                type="submit"
                disabled={!selectedFile || isImporting}
                className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#A34E2C] py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upload &amp; Inspect Project
              </button>
            </form>
          ) : (
            <form onSubmit={handleGitHubSubmit} className="mt-4 space-y-3">
              <label className="block text-xs text-[#686868]">
                Public GitHub HTTPS URL (only{" "}
                <code className="font-mono text-[#242424]">https://github.com/owner/repo</code>):
              </label>
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                className="w-full rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 font-mono text-xs text-[#242424] placeholder:text-[#686868] focus:border-[#A34E2C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!repoUrl.trim() || isImporting}
                className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#A34E2C] py-2 text-xs font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Clone &amp; Inspect Repository
              </button>
            </form>
          )}

          <div className="mt-4 border-t border-[#E4DED7] pt-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={async () => {
                await onLoadDemo();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] py-2 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#A34E2C]" />
              Or Load Built-in Demo ("Buggy Store")
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
