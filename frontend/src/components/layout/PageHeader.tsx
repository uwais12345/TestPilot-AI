import type { ReactNode } from "react";
import { TOKENS } from "../../design-system/tokens";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}

/**
 * Standardized page heading row aligned across Overview, AI Analysis, Test Runner,
 * Fix Verification, Learning Memory, and Quality Reports.
 */
export function PageHeader({
  title,
  description,
  badge,
  meta,
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className={TOKENS.typography.pageTitle}>{title}</h1>
          {badge}
        </div>
        {description && <p className={TOKENS.typography.pageSubtitle}>{description}</p>}
        {meta && <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#5C5852]">{meta}</div>}
      </div>

      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
