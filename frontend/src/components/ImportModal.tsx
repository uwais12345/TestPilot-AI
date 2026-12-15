import { useState } from "react";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-charcoal-700 bg-charcoal-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-charcoal-700 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-100">Import Python Project</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-charcoal-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-charcoal-950 p-1">
            <button
              type="button"
              onClick={() => setMode("zip")}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                mode === "zip" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              ZIP Archive
            </button>
            <button
              type="button"
              onClick={() => setMode("github")}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                mode === "github"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              GitHub HTTPS
            </button>
          </div>

          {mode === "zip" ? (
            <form onSubmit={handleZipSubmit} className="mt-4 space-y-3">
              <label className="block text-xs text-slate-400">
                Select a `.zip` Python project archive (max 10 MB, symlinks &amp; traversal rejected):
              </label>
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded border border-charcoal-700 bg-charcoal-950 px-3 py-2 text-xs text-slate-200 file:mr-3 file:rounded file:border-0 file:bg-indigo-600 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white hover:file:bg-indigo-500"
              />
              <button
                type="submit"
                disabled={!selectedFile || isImporting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upload &amp; Extract Safely
              </button>
            </form>
          ) : (
            <form onSubmit={handleGitHubSubmit} className="mt-4 space-y-3">
              <label className="block text-xs text-slate-400">
                Public GitHub repository URL (`https://github.com/owner/repo`):
              </label>
              <input
                type="url"
                placeholder="https://github.com/psf/requests"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                className="w-full rounded border border-charcoal-700 bg-charcoal-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500">
                Cloned shallowly with hooks, submodules, and symlinks disabled. Source code is never executed.
              </p>
              <button
                type="submit"
                disabled={!repoUrl.trim() || isImporting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Clone Public Repository
              </button>
            </form>
          )}

          <div className="mt-4 border-t border-charcoal-800 pt-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={async () => {
                await onLoadDemo();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-charcoal-600 bg-charcoal-800 px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-charcoal-700"
            >
              <Play className="h-3.5 w-3.5" />
              Or Load Built-in Buggy Store Demo Project
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
