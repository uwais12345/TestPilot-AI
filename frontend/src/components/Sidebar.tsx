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
      className={`no-print flex shrink-0 flex-col justify-between border-r border-[#843D21] bg-[#9A4A2A] text-[#FFF8F3] transition-all duration-150 ${
        collapsed ? "w-[60px]" : "w-[230px]"
      }`}
    >
      <div className="p-2.5">
        <div className={`mb-2 flex items-center ${collapsed ? "justify-center" : "justify-between px-1.5"}`}>
          {!collapsed && (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FCE8DB]/75">
              Navigation
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-[6px] p-1.5 text-[#FCE8DB]/85 transition hover:bg-[#BF5428]/70 hover:text-white"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Primary Navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={item.label}
                className={`flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13.5px] font-medium transition duration-150 ${
                  collapsed ? "justify-center" : ""
                } ${
                  active
                    ? "bg-[#BF5428] text-white shadow-sm"
                    : "text-[#FFF8F3]/90 hover:bg-[#BF5428]/50 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom System Status */}
      <div className="border-t border-[#FFF8F3]/15 p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2" title={`Groq: ${groqState} | Docker: ${dockerState} | API: ${apiState}`}>
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                groqState === "Connected" ? "bg-[#86EFAC]" : "bg-[#EE8654]"
              }`}
            />
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                dockerState === "Ready" ? "bg-[#86EFAC]" : "bg-[#EE8654]"
              }`}
            />
            <span className="text-[10px] font-mono text-[#FCE8DB]/75">v1.0</span>
          </div>
        ) : (
          <div className="space-y-2 text-[12px]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FCE8DB]/75">
              System Status
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#FCE8DB]/90">Groq AI</span>
              <span className="flex items-center gap-1.5 font-medium text-[#FFF8F3]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    groqState === "Connected"
                      ? "bg-[#86EFAC]"
                      : groqState === "Checking"
                        ? "bg-[#FEF3C7]"
                        : "bg-[#FCA5A5]"
                  }`}
                />
                {groqState}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#FCE8DB]/90">Docker Runner</span>
              <span className="flex items-center gap-1.5 font-medium text-[#FFF8F3]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    dockerState === "Ready"
                      ? "bg-[#86EFAC]"
                      : dockerState === "Checking"
                        ? "bg-[#FEF3C7]"
                        : "bg-[#FCA5A5]"
                  }`}
                />
                {dockerState}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#FCE8DB]/90">Backend API</span>
              <span className="flex items-center gap-1.5 font-medium text-[#FFF8F3]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    apiState === "Connected"
                      ? "bg-[#86EFAC]"
                      : apiState === "Checking"
                        ? "bg-[#FEF3C7]"
                        : "bg-[#FCA5A5]"
                  }`}
                />
                {apiState}
              </span>
            </div>
            <div className="border-t border-[#FFF8F3]/15 pt-1.5 flex items-center justify-between text-[11px] text-[#FCE8DB]/80">
              <span>TestPilot AI</span>
              <span className="font-mono">v1.0.0</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
