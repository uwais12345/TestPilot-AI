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
  const inner = (
    <>
      <div className={`truncate ${TOKENS.typography.overline}`}>{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-2">
        <span className={`font-mono text-base font-semibold tabular-nums ${VALUE_TONE[tone]}`}>
          {value}
        </span>
        {supporting && <span className="text-[11px] font-medium text-[#5C5852]">{supporting}</span>}
      </div>
    </>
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
