import { useEffect } from "react";
import {
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Container,
  Cpu,
  Database,
  FileBarChart2,
  Home,
  Play,
  Server,
  X,
} from "lucide-react";
import type { AIStatusResponse, RunnerStatusResponse } from "../types/api";
import { BrandLogo } from "./BrandLogo";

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
  aiRateLimitedUntil?: number | null;
}

interface NavGroup {
  heading: string;
  items: { id: NavSection; label: string; icon: typeof Home; requiresProject?: boolean }[];
}

type ServiceStateLabel =
  | "Checking"
  | "Online"
  | "Connected"
  | "Rate limited"
  | "Ready"
  | "Degraded"
  | "Offline"
  | "Unavailable";

interface ServiceRow {
  id: string;
  label: string;
  icon: typeof Server;
  statusLabel: ServiceStateLabel;
  dotClass: string;
  textClass: string;
  tooltip: string;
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

function buildServiceRows(
  backendStatus: "checking" | "connected" | "unavailable",
  aiStatus: AIStatusResponse | null,
  runnerStatus: RunnerStatusResponse | null,
  aiRateLimitedUntil?: number | null
): { rows: ServiceRow[]; allOperational: boolean; summaryText: string } {
  const apiRow: ServiceRow =
    backendStatus === "connected"
      ? {
          id: "api",
          label: "Backend API",
          icon: Server,
          statusLabel: "Online",
          dotClass: "bg-[#15803D]",
          textClass: "text-[#181715]",
          tooltip: "Backend API — Online (FastAPI & SQLite service reachable)",
        }
      : backendStatus === "checking"
        ? {
            id: "api",
            label: "Backend API",
            icon: Server,
            statusLabel: "Checking",
            dotClass: "bg-[#B54708]",
            textClass: "text-[#5C5852]",
            tooltip: "Backend API — Checking health endpoint...",
          }
        : {
            id: "api",
            label: "Backend API",
            icon: Server,
            statusLabel: "Offline",
            dotClass: "bg-[#B42318]",
            textClass: "text-[#B42318]",
            tooltip: "Backend API — Offline (unable to reach FastAPI server)",
          };

  let aiRow: ServiceRow;
  if (backendStatus === "checking" && !aiStatus) {
    aiRow = {
      id: "ai",
      label: "AI Engine",
      icon: Cpu,
      statusLabel: "Checking",
      dotClass: "bg-[#B54708]",
      textClass: "text-[#5C5852]",
      tooltip: "AI Engine — Checking Groq API connectivity...",
    };
  } else if (backendStatus === "unavailable" || !aiStatus) {
    aiRow = {
      id: "ai",
      label: "AI Engine",
      icon: Cpu,
      statusLabel: "Unavailable",
      dotClass: "bg-[#B42318]",
      textClass: "text-[#5C5852]",
      tooltip: "AI Engine — Unavailable (backend API is offline)",
    };
  } else if (aiStatus.configured && aiStatus.connected) {
    const isRateLimited = Boolean(aiRateLimitedUntil && aiRateLimitedUntil > Date.now());
    aiRow = isRateLimited
      ? {
          id: "ai",
          label: "AI Engine",
          icon: Cpu,
          statusLabel: "Rate limited",
          dotClass: "bg-[#B54708]",
          textClass: "text-[#B54708]",
          tooltip: `Groq AI Engine — Connected, temporary 8,000 TPM rate limit cooldown (${aiStatus.primary_model} / ${aiStatus.fallback_model})`,
        }
      : {
          id: "ai",
          label: "AI Engine",
          icon: Cpu,
          statusLabel: "Connected",
          dotClass: "bg-[#15803D]",
          textClass: "text-[#181715]",
          tooltip: `Groq AI Engine — Connected · Primary: ${aiStatus.primary_model} · Fallback: ${aiStatus.fallback_model}`,
        };
  } else if (aiStatus.configured && !aiStatus.connected) {
    aiRow = {
      id: "ai",
      label: "AI Engine",
      icon: Cpu,
      statusLabel: "Degraded",
      dotClass: "bg-[#B54708]",
      textClass: "text-[#B54708]",
      tooltip: `Groq AI Engine — Degraded (${aiStatus.error || "API connectivity check failed"})`,
    };
  } else {
    aiRow = {
      id: "ai",
      label: "AI Engine",
      icon: Cpu,
      statusLabel: "Unavailable",
      dotClass: "bg-[#B54708]",
      textClass: "text-[#5C5852]",
      tooltip: `Groq AI Engine — Unavailable (${aiStatus.error || "GROQ_API_KEY not configured"})`,
    };
  }

  let dockerRow: ServiceRow;
  if (backendStatus === "checking" && !runnerStatus) {
    dockerRow = {
      id: "docker",
      label: "Docker Sandbox",
      icon: Container,
      statusLabel: "Checking",
      dotClass: "bg-[#B54708]",
      textClass: "text-[#5C5852]",
      tooltip: "Docker Sandbox — Checking engine and runner image...",
    };
  } else if (backendStatus === "unavailable" || !runnerStatus) {
    dockerRow = {
      id: "docker",
      label: "Docker Sandbox",
      icon: Container,
      statusLabel: "Unavailable",
      dotClass: "bg-[#B42318]",
      textClass: "text-[#5C5852]",
      tooltip: "Docker Sandbox — Unavailable (backend API is offline)",
    };
  } else if (runnerStatus.docker_available && runnerStatus.image_ready) {
    dockerRow = {
      id: "docker",
      label: "Docker Sandbox",
      icon: Container,
      statusLabel: "Ready",
      dotClass: "bg-[#15803D]",
      textClass: "text-[#181715]",
      tooltip: `Docker Sandbox — Ready (${runnerStatus.runner_image}${
        runnerStatus.docker_version ? `, v${runnerStatus.docker_version}` : ""
      } · --network none, 512m RAM, 1 CPU, read-only rootfs)`,
    };
  } else if (runnerStatus.docker_available && !runnerStatus.image_ready) {
    dockerRow = {
      id: "docker",
      label: "Docker Sandbox",
      icon: Container,
      statusLabel: "Degraded",
      dotClass: "bg-[#B54708]",
      textClass: "text-[#B54708]",
      tooltip: `Docker Sandbox — Degraded (${runnerStatus.error || "Runner image not built"})`,
    };
  } else {
    dockerRow = {
      id: "docker",
      label: "Docker Sandbox",
      icon: Container,
      statusLabel: "Unavailable",
      dotClass: "bg-[#B42318]",
      textClass: "text-[#B42318]",
      tooltip: `Docker Sandbox — Unavailable (${runnerStatus.error || "Docker Engine unreachable; host execution disabled"})`,
    };
  }

  const allOperational =
    apiRow.statusLabel === "Online" &&
    aiRow.statusLabel === "Connected" &&
    dockerRow.statusLabel === "Ready";

  const summaryText = allOperational
    ? "All systems operational"
    : backendStatus === "checking"
      ? "Checking system status"
      : backendStatus === "unavailable"
        ? "Backend service offline"
        : aiRow.statusLabel === "Rate limited"
          ? "AI rate-limited · Core ready"
          : "Limited service availability";

  return { rows: [apiRow, aiRow, dockerRow], allOperational, summaryText };
}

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
  aiRateLimitedUntil,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onCloseMobile]);

  const { rows: serviceRows, allOperational, summaryText } = buildServiceRows(
    backendStatus,
    aiStatus,
    runnerStatus,
    aiRateLimitedUntil
  );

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
                      aria-label={item.label}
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
                            ? "bg-[#EAE5DD]/90 font-semibold text-[#181715]"
                            : "font-medium text-[#5C5852] hover:bg-[#EAE5DD]/50 hover:text-[#181715]"
                      }`}
                    >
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

        {/* Enterprise Minimal System Status Panel Fixed at Sidebar Bottom */}
        <div className="mt-auto shrink-0 border-t border-[#E6E2DC] px-2.5 py-3 font-sans">
          {!compact ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-medium text-[#857F77]">System status</span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    allOperational
                      ? "bg-[#15803D]"
                      : backendStatus === "unavailable"
                        ? "bg-[#B42318]"
                        : "bg-[#B54708]"
                  }`}
                  aria-hidden="true"
                />
              </div>

              <ul className="space-y-2 text-[12px]" aria-label="Service health indicators">
                {serviceRows.map((svc) => {
                  const SvcIcon = svc.icon;
                  return (
                    <li
                      key={svc.id}
                      title={svc.tooltip}
                      aria-label={svc.tooltip}
                      className="flex items-center justify-between gap-2 px-0.5 leading-none"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-[#5C5852]">
                        <SvcIcon className="h-3.5 w-3.5 shrink-0 text-[#857F77]" />
                        <span className="truncate">{svc.label}</span>
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium ${svc.textClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${svc.dotClass}`} />
                        {svc.statusLabel}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div
                className={`border-t border-[#E6E2DC] pt-2 px-0.5 text-[11px] ${
                  allOperational ? "text-[#15803D] font-medium" : "text-[#857F77]"
                }`}
              >
                {summaryText}
              </div>
            </div>
          ) : (
            <div
              className="flex flex-col items-center gap-2.5 py-0.5"
              aria-label="System status indicators"
            >
              {serviceRows.map((svc) => {
                const SvcIcon = svc.icon;
                return (
                  <div
                    key={svc.id}
                    title={svc.tooltip}
                    aria-label={svc.tooltip}
                    className="relative flex h-6 w-6 items-center justify-center rounded-[5px] text-[#5C5852] hover:bg-[#ECE8E1]/70"
                  >
                    <SvcIcon className="h-3.5 w-3.5" />
                    <span
                      className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#F4F2EE] ${svc.dotClass}`}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="mt-3 flex min-h-[30px] w-full items-center justify-center rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] transition-colors hover:bg-[#FAF9F7] hover:text-[#181715]"
            >
              {collapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" />
              )}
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
        <div
          className="no-print fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#181715]/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[82vw] flex-col border-r border-[#E6E2DC] bg-[#F4F2EE] shadow-modal">
            <div className="flex h-14 items-center justify-between border-b border-[#EAE6DF] bg-[#FFFFFF] px-3.5">
              <div className="flex items-center gap-2">
                <BrandLogo size={20} />
                <span className="text-[14px] font-semibold tracking-tight text-[#181715]">
                  TestPilot <span className="text-[#B84A24]">AI</span>
                </span>
              </div>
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
