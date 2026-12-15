import { useEffect, useState } from "react";
import { BrainCircuit, Loader2, ShieldAlert, X } from "lucide-react";
import type { AIStatusResponse, Project } from "../types/api";

interface AiConsentModalProps {
  open: boolean;
  project: Project | null;
  aiStatus: AIStatusResponse | null;
  isAiAnalyzing: boolean;
  actionLabel?: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function AiConsentModal({
  open,
  project,
  aiStatus,
  isAiAnalyzing,
  actionLabel = "Start AI Analysis",
  onClose,
  onConfirm,
}: AiConsentModalProps) {
  const [consentChecked, setConsentChecked] = useState(false);

  useEffect(() => {
    if (open) {
      setConsentChecked(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !project) return null;

  const aiConnected = Boolean(aiStatus?.configured && aiStatus?.connected);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentChecked || !aiConnected) return;
    onClose();
    await onConfirm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-consent-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[8px] border border-[#EAE6DF] bg-[#FFFFFF] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#EAE6DF] px-4 py-3">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-[#B84A24]" />
            <h2 id="ai-consent-title" className="text-sm font-semibold text-[#181715]">
              External AI Analysis Consent
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[#5C5852] hover:bg-[#F4F2EE] hover:text-[#181715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 text-xs">
          <div className="rounded-[6px] border border-[#EAE6DF] bg-[#FAF9F7] p-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-[#5C5852]">Project:</span>
              <span className="font-semibold text-[#181715]">{project.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C5852]">Primary Groq Model:</span>
              <span className="font-mono text-[#B84A24]">
                {aiStatus?.primary_model ?? "openai/gpt-oss-120b"}
              </span>
            </div>
          </div>

          {!aiConnected && (
            <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[#B42318]">
              <p className="font-semibold">Groq AI Unavailable</p>
              <p className="mt-0.5 text-[11px]">
                {aiStatus?.error || "Configure GROQ_API_KEY in backend/.env to enable AI reasoning."}
              </p>
            </div>
          )}

          <div className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[11px] text-[#B54708]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-3.5 w-3.5" />
              Data Sharing &amp; Secret Redaction Notice
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>Redacted Python source files and static findings are sent to Groq API.</li>
              <li>Automated secret redaction masks API keys, passwords, and tokens beforehand.</li>
              <li>Groq model weights are never retrained; original files remain read-only.</li>
            </ul>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-[6px] border border-[#EAE6DF] bg-[#F4F2EE] p-3">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 accent-[#B84A24]"
            />
            <span className="font-medium text-[#181715]">
              I consent to sending redacted Python source snippets for <strong>{project.name}</strong>{" "}
              to Groq AI for defect and security reasoning.
            </span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] border border-[#EAE6DF] bg-[#FFFFFF] px-3 py-1.5 font-medium text-[#181715] hover:bg-[#F4F2EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!consentChecked || !aiConnected || isAiAnalyzing}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 font-semibold text-white hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAiAnalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {actionLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
