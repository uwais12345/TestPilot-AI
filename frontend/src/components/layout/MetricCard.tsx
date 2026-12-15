import type { ReactNode } from "react";
import { TOKENS } from "../../design-system/tokens";

interface MetricCardProps {
  label: string;
  value: ReactNode;
  supporting?: ReactNode;
  tone?: "default" | "accent" | "success" | "danger";
  onClick?: () => void;
  className?: string;
}

const VALUE_TONE: Record<NonNullable<MetricCardProps["tone"]>, string> = {
  default: "text-[#181715]",
  accent: "text-[#B84A24]",
  success: "text-[#15803D]",
  danger: "text-[#B42318]",
};

/**
 * Equal-height metric cell usable inside ResponsiveGrid (both divided strips and card grids).
 */
export function MetricCard({
  label,
  value,
  supporting,
  tone = "default",
  onClick,
  className = "",
}: MetricCardProps) {
  const isUnavailable = value === "—";
  const valueToneClass = isUnavailable && tone === "default" ? "text-[#857F77]" : VALUE_TONE[tone];

  const inner = (
    <div className="flex h-full min-w-0 flex-col justify-between">
      <div className={`truncate ${TOKENS.typography.overline}`}>{label}</div>
      <div className="mt-1.5 min-w-0">
        <div
          className={`font-sans text-[19px] leading-6 font-semibold tracking-tight tabular-nums ${valueToneClass}`}
        >
          {value}
        </div>
        {supporting && (
          <div className="mt-1 truncate font-sans text-[11px] leading-4 font-normal text-[#5C5852]">
            {supporting}
          </div>
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`flex h-full w-full min-w-0 flex-col justify-between p-3.5 text-left transition-colors hover:bg-[#FAF9F7] ${className}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={`flex h-full min-w-0 flex-col justify-between p-3.5 ${className}`}>
      {inner}
    </div>
  );
}
