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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1A14]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#F0DDD1] bg-[#FFF8F3] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#F0DDD1] px-4 py-3">
          <h2 id="import-modal-title" className="text-sm font-semibold text-[#2A1A14]">
            Import Python Project
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-[8px] border border-[#F0DDD1] bg-[#FFF1E8] p-1">
            <button
              type="button"
              onClick={() => setMode("zip")}
              className={`flex items-center justify-center gap-1.5 rounded-[6px] py-1.5 text-xs font-semibold transition-colors ${
                mode === "zip"
                  ? "bg-[#BF5428] text-white"
                  : "text-[#756159] hover:text-[#2A1A14]"
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              ZIP Archive
            </button>
            <button
              type="button"
              onClick={() => setMode("github")}
              className={`flex items-center justify-center gap-1.5 rounded-[6px] py-1.5 text-xs font-semibold transition-colors ${
                mode === "github"
                  ? "bg-[#BF5428] text-white"
                  : "text-[#756159] hover:text-[#2A1A14]"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              GitHub HTTPS
            </button>
          </div>

          {mode === "zip" ? (
            <form onSubmit={handleZipSubmit} className="mt-4 space-y-3">
              <label className="block text-xs text-[#756159]">
                Select a <code className="font-mono text-[#2A1A14]">.zip</code> Python archive (max
                10 MB; path traversal &amp; symlinks rejected):
              </label>
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2 text-xs text-[#2A1A14] file:mr-3 file:rounded file:border-0 file:bg-[#BF5428] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#A94420]"
              />
              <button
                type="submit"
                disabled={!selectedFile || isImporting}
                className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#BF5428] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upload &amp; Inspect Project
              </button>
            </form>
          ) : (
            <form onSubmit={handleGitHubSubmit} className="mt-4 space-y-3">
              <label className="block text-xs text-[#756159]">
                Public GitHub HTTPS repository URL (only{" "}
                <code className="font-mono text-[#2A1A14]">https://github.com/owner/repo</code>):
              </label>
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                className="w-full rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-2 font-mono text-xs text-[#2A1A14] placeholder:text-[#8A7870] focus:border-[#BF5428] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!repoUrl.trim() || isImporting}
                className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#BF5428] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Clone &amp; Inspect Repository
              </button>
            </form>
          )}

          <div className="mt-4 border-t border-[#F0DDD1] pt-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={async () => {
                await onLoadDemo();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFF1E8] py-2 text-xs font-semibold text-[#2A1A14] transition-colors hover:bg-[#FCE8DB] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#BF5428]" />
              Or Load Built-in Demo ("Buggy Store")
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
