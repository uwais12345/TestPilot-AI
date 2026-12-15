import { useEffect, useState } from "react";
import { BrainCircuit, Loader2, ShieldAlert, X } from "lucide-react";
import type { AIStatusResponse, Project } from "../types/api";

interface AiConsentModalProps {
  open: boolean;
  project: Project | null;
  aiStatus: AIStatusResponse | null;
  isAiAnalyzing: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function AiConsentModal({
  open,
  project,
  aiStatus,
  isAiAnalyzing,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1A14]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-consent-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#F0DDD1] bg-[#FFF8F3] shadow-modal">
        <div className="flex items-center justify-between border-b border-[#F0DDD1] px-4 py-3">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-[#BF5428]" />
            <h2 id="ai-consent-title" className="text-sm font-semibold text-[#2A1A14]">
              External AI Analysis Consent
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
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] p-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-[#756159]">Project:</span>
              <span className="font-semibold text-[#2A1A14]">{project.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#756159]">Primary Groq Model:</span>
              <span className="font-mono text-[#9A4A2A]">
                {aiStatus?.primary_model ?? "openai/gpt-oss-120b"}
              </span>
            </div>
          </div>

          {!aiConnected && (
            <div className="rounded-[8px] border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#B91C1C]">
              <p className="font-semibold">Groq AI Unavailable</p>
              <p className="mt-0.5 text-[11px]">
                {aiStatus?.error || "Configure GROQ_API_KEY in backend/.env to enable AI reasoning."}
              </p>
            </div>
          )}

          <div className="rounded-[8px] border border-[#FCD34D] bg-[#FEF3C7] p-3 text-[11px] text-[#92400E]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-3.5 w-3.5" />
              Data Sharing &amp; Secret Redaction Notice
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>Relevant Python source files and static findings will be sent to Groq API.</li>
              <li>Automated secret redaction masks API keys, passwords, and tokens beforehand.</li>
              <li>Groq model weights are never retrained; your source files remain read-only.</li>
            </ul>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-[8px] border border-[#F0DDD1] bg-[#FFF1E8] p-3">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 accent-[#BF5428]"
            />
            <span className="font-medium text-[#2A1A14]">
              I consent to sending redacted Python source snippets for <strong>{project.name}</strong>{" "}
              to Groq AI for defect and security reasoning.
            </span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 font-medium text-[#2A1A14] hover:bg-[#FCE8DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!consentChecked || !aiConnected || isAiAnalyzing}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-4 py-1.5 font-semibold text-white hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAiAnalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Start AI Analysis
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
