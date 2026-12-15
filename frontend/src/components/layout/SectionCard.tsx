import type { ReactNode } from "react";
import { TOKENS } from "../../design-system/tokens";

interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Consistent elevated section surface replacing ad-hoc nested card borders and paddings.
 */
export function SectionCard({
  title,
  description,
  headerRight,
  footer,
  flush = false,
  className = "",
  children,
}: SectionCardProps) {
  const hasHeader = Boolean(title || description || headerRight);

  return (
    <section
      className={`overflow-hidden ${TOKENS.layout.cardRadius} border border-[#E6E2DC] bg-[#FFFFFF] shadow-card ${className}`}
    >
      {hasHeader && (
        <div className="flex flex-col gap-2 border-b border-[#EFECE7] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title && <h2 className={TOKENS.typography.sectionTitle}>{title}</h2>}
            {description && <p className="mt-0.5 text-[11.5px] text-[#857F77]">{description}</p>}
          </div>
          {headerRight && <div className="flex shrink-0 flex-wrap items-center gap-2">{headerRight}</div>}
        </div>
      )}

      <div className={flush ? "" : "p-4 sm:p-5"}>{children}</div>

      {footer && (
        <div className="border-t border-[#EFECE7] bg-[#FAF9F7] px-4 py-2.5">
          {footer}
        </div>
      )}
    </section>
  );
}
