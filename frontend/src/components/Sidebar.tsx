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
  onSelectSection: (section: NavSection) => void;
  onToggleCollapse: () => void;
  backendStatus: "checking" | "connected" | "unavailable";
  aiStatus: AIStatusResponse | null;
  runnerStatus: RunnerStatusResponse | null;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "workspace", label: "Code Workspace", icon: Code2 },
  { id: "ai_analysis", label: "AI Analysis", icon: BrainCircuit },
  { id: "test_runner", label: "Test Runner", icon: Play },
  { id: "fix_verification", label: "Fix Verification", icon: ClipboardCheck },
  { id: "learning_memory", label: "Learning Memory", icon: Database },
  { id: "quality_reports", label: "Quality Reports", icon: ChartNoAxesCombined },
];

export function Sidebar({
  activeSection,
  collapsed,
  onSelectSection,
  onToggleCollapse,
  backendStatus,
  aiStatus,
  runnerStatus,
}: SidebarProps) {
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

  return (
    <aside
      className={`no-print flex shrink-0 flex-col justify-between border-r border-[#E4DED7] bg-[#F4F1ED] text-[#242424] transition-all duration-150 ${
        collapsed ? "w-[56px]" : "w-[216px]"
      }`}
    >
      <div className="p-2">
        <div
          className={`mb-2 flex items-center ${collapsed ? "justify-center" : "justify-between px-2"}`}
        >
          {!collapsed && (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#686868]">
              Workspace
            </span>
          )}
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
        </div>

        <nav aria-label="Primary Navigation" className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A34E2C] ${
                  collapsed ? "justify-center" : ""
                } ${
                  active
                    ? "bg-[#A34E2C] text-white"
                    : "text-[#242424] hover:bg-[#E4DED7]/60"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Compact System Health Footer (zero repeated branding) */}
      <div className="border-t border-[#E4DED7] p-3">
        {collapsed ? (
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
    </aside>
  );
}
