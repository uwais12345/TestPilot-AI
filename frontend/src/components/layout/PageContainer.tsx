import type { ReactNode } from "react";
import { TOKENS } from "../../design-system/tokens";

interface PageContainerProps {
  header?: ReactNode;
  notices?: ReactNode;
  children: ReactNode;
}

/**
 * Unified outer page container enforcing consistent header bands, padding,
 * horizontal alignment (`max-w-6xl`), and natural document height inside the primary scroller.
 */
export function PageContainer({
  header,
  notices,
  children,
}: PageContainerProps) {
  return (
    <div className="bg-[#FAF9F7] pb-8 print:bg-white print:pb-0">
      {header && (
        <div className="no-print">
          <div className={`${TOKENS.layout.container} ${TOKENS.layout.pagePadX} ${TOKENS.layout.headerPadY}`}>
            <div className="border-b border-[#EAE6DF] pb-4">{header}</div>
          </div>
        </div>
      )}

      {notices && (
        <div className="no-print pt-2 empty:hidden">
          <div className={`${TOKENS.layout.container} ${TOKENS.layout.pagePadX} space-y-2`}>
            {notices}
          </div>
        </div>
      )}

      <div className={`${TOKENS.layout.container} ${TOKENS.layout.pagePadX} py-5 print:p-0`}>
        <div className={TOKENS.layout.sectionGap}>{children}</div>
      </div>
    </div>
  );
}
