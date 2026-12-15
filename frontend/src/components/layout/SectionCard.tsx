import type { ReactNode } from "react";
import { TOKENS } from "../../design-system/tokens";

interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  variant?: "surface" | "open";
  className?: string;
  children: ReactNode;
}

/**
 * Unified section block supporting clean bordered surfaces for genuinely independent
 * content or open borderless workspace sections separated by subtle hairlines.
 */
export function SectionCard({
  title,
  description,
  headerRight,
  footer,
  flush = false,
  variant = "surface",
  className = "",
  children,
}: SectionCardProps) {
  const hasHeader = Boolean(title || description || headerRight);
  const shellClass =
    variant === "open"
      ? `border-b border-[#EAE6DF] pb-5 ${className}`
      : `overflow-hidden ${TOKENS.layout.cardRadius} border border-[#EAE6DF] bg-[#FFFFFF] ${className}`;

  return (
    <section className={shellClass}>
      {hasHeader && (
        <div
          className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
            variant === "open" ? "pb-3" : "border-b border-[#EFECE7] px-4 py-3"
          }`}
        >
          <div className="min-w-0">
            {title && <h2 className={TOKENS.typography.sectionTitle}>{title}</h2>}
            {description && <p className="mt-0.5 text-[12px] text-[#857F77]">{description}</p>}
          </div>
          {headerRight && <div className="flex shrink-0 flex-wrap items-center gap-2">{headerRight}</div>}
        </div>
      )}

      <div className={flush || variant === "open" ? "" : "p-4 sm:p-5"}>{children}</div>

      {footer && (
        <div
          className={
            variant === "open"
              ? "mt-3 pt-2.5 text-[12px] text-[#5C5852]"
              : "border-t border-[#EFECE7] bg-[#FAF9F7] px-4 py-2.5"
          }
        >
          {footer}
        </div>
      )}
    </section>
  );
}
