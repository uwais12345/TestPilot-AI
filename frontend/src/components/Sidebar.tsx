import { useEffect } from "react";
import {
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Database,
  FileBarChart2,
  Home,
  Play,
  X,
} from "lucide-react";
import type { AIStatusResponse, RunnerStatusResponse } from "../types/api";

export type NavSection =
  | "overview"
  | "workspace"
  | "ai_analysis"
  | "test_runner"
  | "fix_verification"
  | "learning_memory"
  | "quality_reports";

interface SidebarProps {
  activeSection: NavSection;
  collapsed: boolean;
  mobileOpen: boolean;
  hasActiveProject: boolean;
  onSelectSection: (section: NavSection) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  backendStatus: "checking" | "connected" | "unavailable";
  aiStatus: AIStatusResponse | null;
  runnerStatus: RunnerStatusResponse | null;
}

interface NavGroup {
  heading: string;
  items: { id: NavSection; label: string; icon: typeof Home; requiresProject?: boolean }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Workspace",
    items: [
      { id: "overview", label: "Overview", icon: Home },
      { id: "workspace", label: "Code Workspace", icon: Code2, requiresProject: true },
      { id: "ai_analysis", label: "AI Analysis", icon: BrainCircuit, requiresProject: true },
    ],
  },
  {
    heading: "Verification",
    items: [
      { id: "test_runner", label: "Test Runner", icon: Play, requiresProject: true },
      { id: "fix_verification", label: "Fix Verification", icon: ClipboardCheck, requiresProject: true },
    ],
  },
  {
    heading: "Intelligence",
    items: [
      { id: "learning_memory", label: "Learning Memory", icon: Database },
      { id: "quality_reports", label: "Quality Reports", icon: FileBarChart2, requiresProject: true },
    ],
  },
];

export function Sidebar({
  activeSection,
  collapsed,
  mobileOpen,
  hasActiveProject,
  onSelectSection,
  onToggleCollapse,
  onCloseMobile,
  backendStatus,
  aiStatus,
  runnerStatus,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onCloseMobile]);

  const groqReady = Boolean(aiStatus?.configured && aiStatus?.connected);
  const dockerReady = Boolean(runnerStatus?.docker_available && runnerStatus?.image_ready);

  const renderNav = (isMobileDrawer: boolean) => {
    const compact = collapsed && !isMobileDrawer;
    return (
      <>
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              {!compact && (
                <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#857F77]">
                  {group.heading}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const locked = Boolean(item.requiresProject && !hasActiveProject);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        onSelectSection(item.id);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      title={
                        locked
                          ? "Import or select a project first"
                          : compact
                            ? item.label
                            : undefined
                      }
                      aria-current={active ? "page" : undefined}
                      className={`relative flex w-full items-center gap-2.5 rounded-[6px] px-2.5 text-[13px] transition-colors ${
                        isMobileDrawer ? "min-h-[44px]" : "min-h-[34px]"
                      } ${
                        compact ? "justify-center px-0" : ""
                      } ${
                        locked
                          ? "cursor-not-allowed text-[#A8A199]"
                          : active
                            ? "border border-[#E6E2DC] bg-[#FFFFFF] font-semibold text-[#181715] shadow-card"
                            : "border border-transparent font-medium text-[#5C5852] hover:bg-[#ECE8E1]/70 hover:text-[#181715]"
                      }`}
                    >
                      {active && !compact && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#B84A24]"
                        />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-[#B84A24]" : locked ? "text-[#B9B2AA]" : "text-[#66615B]"
                        }`}
                      />
                      {!compact && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E6E2DC] px-2.5 py-2.5 text-[11px]">
          {!compact ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[#5C5852]">
                <span>Backend API</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium text-[#181715]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      backendStatus === "connected"
                        ? "bg-[#15803D]"
                        : backendStatus === "checking"
                          ? "bg-[#B54708]"
                          : "bg-[#B42318]"
                    }`}
                  />
                  {backendStatus === "connected"
                    ? "Online"
                    : backendStatus === "checking"
                      ? "Checking"
                      : "Offline"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5C5852]">
                <span>Groq Reasoning</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium text-[#181715]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${groqReady ? "bg-[#15803D]" : "bg-[#B54708]"}`}
                  />
                  {groqReady ? "Ready" : "Check key"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5C5852]">
                <span>Docker Sandbox</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium text-[#181715]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      dockerReady ? "bg-[#15803D]" : "bg-[#B42318]"
                    }`}
                  />
                  {dockerReady ? "Isolated" : "Unavailable"}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-1">
              <span
                title={`API: ${backendStatus}`}
                className={`h-2 w-2 rounded-full ${
                  backendStatus === "connected" ? "bg-[#15803D]" : "bg-[#B42318]"
                }`}
              />
              <span
                title={`Groq: ${groqReady ? "Ready" : "Unavailable"}`}
                className={`h-2 w-2 rounded-full ${groqReady ? "bg-[#15803D]" : "bg-[#B54708]"}`}
              />
              <span
                title={`Docker: ${dockerReady ? "Ready" : "Unavailable"}`}
                className={`h-2 w-2 rounded-full ${dockerReady ? "bg-[#15803D]" : "bg-[#B42318]"}`}
              />
            </div>
          )}

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="mt-2.5 flex min-h-[30px] w-full items-center justify-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] transition-colors hover:bg-[#FAF9F7] hover:text-[#181715]"
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </>
    );
  };

  return (
    <>
      <aside
        className={`no-print hidden md:flex shrink-0 flex-col border-r border-[#E6E2DC] bg-[#F4F2EE] transition-[width] duration-150 ${
          collapsed ? "w-[56px]" : "w-[220px]"
        }`}
      >
        {renderNav(false)}
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#181715]/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[82vw] flex-col border-r border-[#E6E2DC] bg-[#F4F2EE] shadow-modal">
            <div className="flex h-[52px] items-center justify-between border-b border-[#E6E2DC] bg-[#FFFFFF] px-3.5">
              <span className="text-sm font-semibold tracking-tight text-[#181715]">
                TestPilot<span className="ml-1 text-[#B84A24]">AI</span>
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[6px] text-[#5C5852] hover:bg-[#F4F2EE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNav(true)}
          </aside>
        </div>
      )}
    </>
  );
}
