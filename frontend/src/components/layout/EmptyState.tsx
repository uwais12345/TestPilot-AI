import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { TOKENS } from "../../design-system/tokens";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    icon?: LucideIcon;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  };
  /** Optional custom footer content (e.g. keyboard/security note). */
  footer?: ReactNode;
  compact?: boolean;
}

/**
 * Unified empty state used across every TestPilot AI module with consistent padding,
 * framed icon, balanced typography, and a primary next-action CTA.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  footer,
  compact = false,
}: EmptyStateProps) {
  const ActionIcon = action?.icon;

  return (
    <div
      className={`flex flex-col items-center justify-center ${TOKENS.layout.cardRadius} border border-[#E6E2DC] bg-[#FFFFFF] px-6 text-center shadow-card ${
        compact ? "py-10" : "min-h-[300px] py-12"
      }`}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#E6E2DC] bg-[#FAF9F7]">
        <Icon className="h-5 w-5 text-[#B84A24]" />
      </div>
      <h2 className="mt-3.5 text-sm font-semibold text-[#181715]">{title}</h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#5C5852]">{description}</p>

      {(action || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {action && (
            <button
              type="button"
              disabled={action.disabled}
              onClick={action.onClick}
              className={TOKENS.layout.buttonPrimary}
            >
              {ActionIcon && <ActionIcon className="h-3.5 w-3.5" />}
              {action.label}
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              disabled={secondaryAction.disabled}
              onClick={secondaryAction.onClick}
              className={TOKENS.layout.buttonSecondary}
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}

      {footer && <div className="mt-4 text-[11px] text-[#857F77]">{footer}</div>}
    </div>
  );
}
