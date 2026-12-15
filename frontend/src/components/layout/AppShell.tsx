import type { ReactNode } from "react";

interface AppShellProps {
  topBar: ReactNode;
  sidebar: ReactNode;
  banners?: ReactNode;
  metricStrip?: ReactNode;
  children: ReactNode;
}

/**
 * Persistent full-viewport shell keeping the header, sidebar, status banners,
 * and optional metric strip fixed across module navigation.
 */
export function AppShell({
  topBar,
  sidebar,
  banners,
  metricStrip,
  children,
}: AppShellProps) {
  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#FAF9F7] text-[#181715]">
      {topBar}
      {banners}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebar}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {metricStrip}
          {children}
        </main>
      </div>
    </div>
  );
}
