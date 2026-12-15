import type { ReactNode } from "react";
import { TOKENS } from "../../design-system/tokens";

interface PageContainerProps {
  header?: ReactNode;
  notices?: ReactNode;
  /**
   * When true, locks the main body to the remaining viewport height without outer scrolling
   * (used by master-detail views like AI Analysis split workbench while keeping identical max-width alignment).
   */
  fullHeight?: boolean;
  children: ReactNode;
}

/**
 * Unified outer page container enforcing consistent header bands, padding,
 * horizontal alignment (`max-w-6xl`), and vertical section rhythm across standard modules.
 */
export function PageContainer({
  header,
  notices,
  fullHeight = false,
  children,
}: PageContainerProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#FAF9F7] print:overflow-visible print:bg-white">
      {header && (
        <div className="no-print shrink-0 border-b border-[#E6E2DC] bg-[#FFFFFF]">
          <div className={`${TOKENS.layout.container} ${TOKENS.layout.pagePadX} ${TOKENS.layout.headerPadY}`}>
            {header}
          </div>
        </div>
      )}

      {notices && (
        <div className="no-print shrink-0 pt-3 empty:hidden">
          <div className={`${TOKENS.layout.container} ${TOKENS.layout.pagePadX} space-y-2`}>
            {notices}
          </div>
        </div>
      )}

      {fullHeight ? (
        <div className={`min-h-0 flex-1 flex flex-col overflow-hidden ${TOKENS.layout.pagePadX} ${TOKENS.layout.pagePadY}`}>
          <div className={`${TOKENS.layout.container} flex min-h-0 flex-1 flex-col gap-4`}>
            {children}
          </div>
        </div>
      ) : (
        <div
          className={`min-h-0 flex-1 overflow-y-auto ${TOKENS.layout.pagePadX} ${TOKENS.layout.pagePadY} print:overflow-visible print:p-0`}
        >
          <div className={`${TOKENS.layout.container} ${TOKENS.layout.sectionGap}`}>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
