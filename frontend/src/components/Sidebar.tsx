import { useEffect } from "react";
import {
  BrainCircuit,
  ChartNoAxesCombined,
  ClipboardCheck,
  Code2,
  Database,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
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

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
  requiresProject?: boolean;
}> = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "workspace", label: "Code Workspace", icon: Code2, requiresProject: true },
  { id: "ai_analysis", label: "AI Analysis", icon: BrainCircuit, requiresProject: true },
  { id: "test_runner", label: "Test Runner", icon: Play, requiresProject: true },
  { id: "fix_verification", label: "Fix Verification", icon: ClipboardCheck, requiresProject: true },
  { id: "learning_memory", label: "Learning Memory", icon: Database },
  { id: "quality_reports", label: "Quality Reports", icon: ChartNoAxesCombined, requiresProject: true },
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

  const groqState =
    backendStatus === "checking"
      ? "Checking"
      : aiStatus?.connected
        ? "Connected"
        : "Unavailable";
  const dockerState =
    backendStatus === "checking"
      ? "Checking"
      : runnerStatus?.docker_available && runnerStatus?.image_ready
        ? "Ready"
        : "Unavailable";
  const apiState =
    backendStatus === "checking"
      ? "Checking"
      : backendStatus === "connected"
        ? "Connected"
        : "Unavailable";

  const navContent = (isDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div className="p-2">
        <div
          className={`mb-2 flex items-center ${
            !isDrawer && collapsed ? "justify-center" : "justify-between px-2"
          }`}
        >
          {(isDrawer || !collapsed) && (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
              Navigation
            </span>
          )}
          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-11 w-11 items-center justify-center rounded-[6px] text-[#686868] hover:bg-[#E4DED7]/60 hover:text-[#242424] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A34E2C]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-[6px] p-1.5 text-[#686868] transition-colors hover:bg-[#E4DED7]/60 hover:text-[#242424] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A34E2C]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        <nav aria-label="Primary Navigation" className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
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
                  if (isDrawer) onCloseMobile();
                }}
                title={locked ? `${item.label} (import a project first)` : item.label}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-[6px] px-2.5 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A34E2C] ${
                  isDrawer ? "min-h-[44px] py-2" : "py-2"
                } ${!isDrawer && collapsed ? "justify-center" : ""} ${
                  active
                    ? "bg-[#A34E2C] text-white"
                    : locked
                      ? "cursor-not-allowed text-[#686868]/50"
                      : "text-[#242424] hover:bg-[#E4DED7]/60"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(isDrawer || !collapsed) && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Compact System Health Footer */}
      <div className="border-t border-[#E4DED7] p-3">
        {!isDrawer && collapsed ? (
          <div
            className="flex flex-col items-center gap-2"
            title={`Groq: ${groqState} | Docker: ${dockerState} | Backend: ${apiState}`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                groqState === "Connected" ? "bg-[#237A45]" : "bg-[#A66B12]"
              }`}
            />
            <span
              className={`h-2 w-2 rounded-full ${
                dockerState === "Ready" ? "bg-[#237A45]" : "bg-[#A66B12]"
              }`}
            />
            <span
              className={`h-2 w-2 rounded-full ${
                apiState === "Connected" ? "bg-[#237A45]" : "bg-[#B42318]"
              }`}
            />
          </div>
        ) : (
          <div className="space-y-1.5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-[#686868]">Groq AI</span>
              <span className="flex items-center gap-1.5 font-medium text-[#242424]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    groqState === "Connected"
                      ? "bg-[#237A45]"
                      : groqState === "Checking"
                        ? "bg-[#A66B12]"
                        : "bg-[#B42318]"
                  }`}
                />
                {groqState}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#686868]">Docker</span>
              <span className="flex items-center gap-1.5 font-medium text-[#242424]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    dockerState === "Ready"
                      ? "bg-[#237A45]"
                      : dockerState === "Checking"
                        ? "bg-[#A66B12]"
                        : "bg-[#B42318]"
                  }`}
                />
                {dockerState}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#686868]">Backend</span>
              <span className="flex items-center gap-1.5 font-medium text-[#242424]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    apiState === "Connected"
                      ? "bg-[#237A45]"
                      : apiState === "Checking"
                        ? "bg-[#A66B12]"
                        : "bg-[#B42318]"
                  }`}
                />
                {apiState}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-[#E4DED7] bg-[#F4F1ED] text-[#242424] transition-all duration-150 md:flex ${
          collapsed ? "w-[56px]" : "w-[216px]"
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation Drawer">
          <div
            className="fixed inset-0 bg-[#242424]/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[80vw] flex-col border-r border-[#E4DED7] bg-[#F4F1ED] text-[#242424] shadow-modal">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
