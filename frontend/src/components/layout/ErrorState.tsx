import { AlertCircle, RefreshCw } from "lucide-react";
import { TOKENS } from "../../design-system/tokens";

interface ErrorStateProps {
  title?: string;
  message: string;
  tone?: "danger" | "warning";
  onRetry?: () => void;
  retryLabel?: string;
}

/**
 * Unified alert/error callout with semantic styling and optional recovery CTA.
 */
export function ErrorState({
  title,
  message,
  tone = "danger",
  onRetry,
  retryLabel = "Retry",
}: ErrorStateProps) {
  const palette =
    tone === "warning"
      ? "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]"
      : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]";

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 ${TOKENS.layout.controlRadius} border px-3.5 py-2.5 text-xs ${palette}`}
    >
      <div className="flex min-w-0 items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0">
          {title && <div className="font-semibold">{title}</div>}
          <p className="break-words leading-relaxed">{message}</p>
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[6px] border border-current/25 bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium hover:bg-[#FAF9F7]"
        >
          <RefreshCw className="h-3 w-3" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}
