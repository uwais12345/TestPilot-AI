import type { ReactNode } from "react";

interface AppShellProps {
  topBar: ReactNode;
  sidebar: ReactNode;
  banners?: ReactNode;
  metricStrip?: ReactNode;
  /** True only for Code Workspace split IDE panels; all other pages use one primary page scroller. */
  ideMode?: boolean;
  children: ReactNode;
}

/**
 * Persistent full-viewport shell keeping the header and sidebar stationary
 * while scrolling standard modules in a single primary `<main>` container.
 */
export function AppShell({
  topBar,
  sidebar,
  banners,
  metricStrip,
  ideMode = false,
  children,
}: AppShellProps) {
  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#FAF9F7] text-[#181715] print:block print:h-auto print:overflow-visible">
      {topBar}
      {banners}
      <div className="flex min-h-0 flex-1 overflow-hidden print:block print:overflow-visible">
        {sidebar}
        <main
          className={
            ideMode
              ? "flex min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible"
              : "min-w-0 flex-1 overflow-y-auto bg-[#FAF9F7] print:overflow-visible print:bg-white"
          }
        >
          {metricStrip}
          {children}
        </main>
      </div>
    </div>
  );
}
