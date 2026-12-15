import { Loader2 } from "lucide-react";
import { TOKENS } from "../../design-system/tokens";

interface LoadingStateProps {
  message?: string;
  variant?: "cards" | "list" | "split" | "report";
}

/**
 * Consistent skeleton and progress indicator preventing layout shifts during async loads.
 */
export function LoadingState({ message, variant = "cards" }: LoadingStateProps) {
  return (
    <div className="space-y-4">
      {message && (
        <div
          role="status"
          className={`flex items-center gap-2.5 ${TOKENS.layout.controlRadius} border border-[#F4D0C2] bg-[#FDF3EF] px-3.5 py-2.5 text-xs text-[#181715]`}
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#B84A24]" />
          <span>{message}</span>
        </div>
      )}

      {variant === "cards" && (
        <div className="animate-pulse rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] p-4 space-y-3">
          <div className="h-4 w-48 rounded bg-[#EFECE7]" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="h-14 rounded bg-[#FAF9F7]" />
            <div className="h-14 rounded bg-[#FAF9F7]" />
            <div className="h-14 rounded bg-[#FAF9F7]" />
            <div className="h-14 rounded bg-[#FAF9F7]" />
          </div>
        </div>
      )}

      {variant === "list" && (
        <div className="animate-pulse space-y-2.5">
          <div className="h-16 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF]" />
          <div className="h-16 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF]" />
          <div className="h-16 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF]" />
        </div>
      )}

      {variant === "split" && (
        <div className="grid animate-pulse grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-72 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] lg:col-span-5" />
          <div className="h-72 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] lg:col-span-7" />
        </div>
      )}

      {variant === "report" && (
        <div className="animate-pulse space-y-4 rounded-[8px] border border-[#E6E2DC] bg-[#FFFFFF] p-6">
          <div className="h-5 w-56 rounded bg-[#EFECE7]" />
          <div className="h-24 rounded bg-[#FAF9F7]" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="h-32 rounded bg-[#FAF9F7]" />
            <div className="h-32 rounded bg-[#FAF9F7]" />
          </div>
        </div>
      )}
    </div>
  );
}
