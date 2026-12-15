import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  FolderOpen,
  GitCompare,
  Loader2,
  Play,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  DebugAnalysisResponse,
  DebugProposal,
  FixVerificationResponse,
  Project,
} from "../types/api";
import {
  EmptyState,
  LoadingState,
  PageContainer,
  PageHeader,
  ResponsiveGrid,
  SectionCard,
} from "./layout";

interface FixVerificationScreenProps {
  project: Project | null;
  debugAnalysis: DebugAnalysisResponse | null;
  fixVerification: FixVerificationResponse | null;
  isVerifyingFix: boolean;
  onVerifyFix: (proposal: DebugProposal, approvalGranted: boolean) => Promise<void> | void;
  onNavigateTestRunner: () => void;
  onNavigateOverview: () => void;
}

export function FixVerificationScreen({
  project,
  debugAnalysis,
  fixVerification,
  isVerifyingFix,
  onVerifyFix,
  onNavigateTestRunner,
  onNavigateOverview,
}: FixVerificationScreenProps) {
  const proposals = debugAnalysis?.proposals ?? [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [diffMode, setDiffMode] = useState<"split" | "unified">("split");
  const [mobileTab, setMobileTab] = useState<"original" | "proposed" | "diff">("diff");
  const [patchApproval, setPatchApproval] = useState(false);

  useEffect(() => {
    setPatchApproval(false);
  }, [selectedIdx, debugAnalysis?.id]);

  if (!project) {
    return (
      <PageContainer
        header={
          <PageHeader
            title="Fix Verification & Sandbox Diff Review"
            description="Review proposed code fixes and verify them against the identical Pytest suite inside an isolated sandbox copy."
          />
        }
      >
        <EmptyState
          icon={ClipboardCheck}
          title="No project selected"
          description="Import or select a Python project from Overview before reviewing patches or running sandbox verification."
          action={{
            label: "Go to Overview",
            icon: FolderOpen,
            onClick: onNavigateOverview,
          }}
        />
      </PageContainer>
    );
  }

  const activeProposal = proposals[selectedIdx] ?? null;

  const renderUnifiedDiff = (diff: string) => (
    <div className="max-h-80 overflow-auto py-1 font-mono text-[11.5px] leading-[1.6]">
      {diff.split(/\r?\n/).map((line, i) => {
        const isAdd = line.startsWith("+") && !line.startsWith("+++");
        const isDel = line.startsWith("-") && !line.startsWith("---");
        const isHunk = line.startsWith("@@");
        const cls = isAdd
          ? "bg-[#F0FDF4] text-[#15803D]"
          : isDel
            ? "bg-[#FEF3F2] text-[#B42318]"
            : isHunk
              ? "bg-[#F4F2EE] text-[#B84A24] font-medium"
              : "text-[#181715]";
        return (
          <div key={i} className={`flex whitespace-pre px-3 ${cls}`}>
            <span className="w-8 shrink-0 select-none pr-3 text-right text-[#857F77]">
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">{line || " "}</span>
          </div>
        );
      })}
    </div>
  );

  return (
    <PageContainer
      header={
        <PageHeader
          title="Fix Verification & Sandbox Diff Review"
          description="Approved patches execute only inside a temporary Docker copy while original source files stay SHA-256 unchanged."
          actions={
            proposals.length > 0 ? (
              <div className="hidden items-center rounded-[7px] border border-[#E6E2DC] bg-[#F4F2EE] p-0.5 text-xs md:flex">
                <button
                  type="button"
                  onClick={() => setDiffMode("split")}
                  className={`rounded-[5px] px-3 py-1 font-medium transition-colors ${
                    diffMode === "split"
                      ? "bg-[#FFFFFF] text-[#181715] shadow-card"
                      : "text-[#5C5852] hover:text-[#181715]"
                  }`}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setDiffMode("unified")}
                  className={`rounded-[5px] px-3 py-1 font-medium transition-colors ${
                    diffMode === "unified"
                      ? "bg-[#FFFFFF] text-[#181715] shadow-card"
                      : "text-[#5C5852] hover:text-[#181715]"
                  }`}
                >
                  Unified Diff
                </button>
              </div>
            ) : undefined
          }
        />
      }
      notices={
        isVerifyingFix ? (
          <LoadingState
            variant="cards"
            message="Applying patch to temporary sandbox copy and re-running identical Pytest suite inside Docker..."
          />
        ) : undefined
      }
    >
      {proposals.length > 0 && activeProposal ? (
        <SectionCard flush>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE7] bg-[#FAF9F7] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {proposals.map((p, idx) => (
                <button
                  key={`${p.target_file}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`min-h-[34px] rounded-[6px] border px-2.5 py-1 font-mono text-[11.5px] font-medium transition-colors ${
                    idx === selectedIdx
                      ? "border-[#B84A24] bg-[#FDF3EF] text-[#B84A24]"
                      : "border-[#E6E2DC] bg-[#FFFFFF] text-[#5C5852] hover:text-[#181715]"
                  }`}
                >
                  {p.target_file}
                </button>
              ))}
            </div>
            <span
              className={`rounded-[5px] border px-2 py-0.5 text-[10.5px] font-medium ${
                activeProposal.patch_syntax_valid
                  ? "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]"
                  : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
              }`}
            >
              {activeProposal.patch_syntax_valid
                ? "Syntax Valid (Unverified at Runtime)"
                : "Patch Syntax Error"}
            </span>
          </div>

          <ResponsiveGrid cols={2} divided className="border-b border-[#EFECE7] text-xs">
            <div className="p-4">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                Root Cause
              </div>
              <p className="mt-1 leading-relaxed text-[#181715]">{activeProposal.root_cause}</p>
            </div>
            <div className="p-4">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                Correction Strategy
              </div>
              <p className="mt-1 leading-relaxed text-[#181715]">
                {activeProposal.correction_strategy}
              </p>
            </div>
          </ResponsiveGrid>

          {/* Mobile Tabbed Diff */}
          <div className="p-3 md:hidden space-y-2">
            <div className="grid grid-cols-3 gap-1 rounded-[6px] border border-[#E6E2DC] bg-[#F4F2EE] p-1 text-xs">
              {(
                [
                  { id: "diff", label: "Diff" },
                  { id: "original", label: "Original" },
                  { id: "proposed", label: "Proposed" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMobileTab(t.id)}
                  className={`min-h-[36px] rounded-[5px] font-medium ${
                    mobileTab === t.id ? "bg-[#FFFFFF] text-[#181715] shadow-card" : "text-[#5C5852]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {mobileTab === "original" && (
              <pre className="max-h-64 overflow-auto rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2]/40 p-3 font-mono text-[11px] text-[#181715]">
                {activeProposal.original_snippet || "(empty)"}
              </pre>
            )}
            {mobileTab === "proposed" && (
              <pre className="max-h-64 overflow-auto rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4]/40 p-3 font-mono text-[11px] text-[#181715]">
                {activeProposal.replacement_snippet}
              </pre>
            )}
            {mobileTab === "diff" && (
              <div className="overflow-hidden rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF]">
                {renderUnifiedDiff(activeProposal.unified_diff || "No unified diff available.")}
              </div>
            )}
          </div>

          {/* Desktop Split / Unified Diff */}
          <div className="hidden md:block">
            {diffMode === "split" ? (
              <ResponsiveGrid cols={2} divided className="text-xs">
                <div>
                  <div className="border-b border-[#EFECE7] bg-[#FEF3F2]/70 px-4 py-1.5 font-mono text-[11px] font-medium text-[#B42318]">
                    − Original ({activeProposal.target_file})
                  </div>
                  <pre className="max-h-72 overflow-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-[#181715]">
                    {activeProposal.original_snippet || "(empty)"}
                  </pre>
                </div>
                <div>
                  <div className="border-b border-[#EFECE7] bg-[#F0FDF4]/70 px-4 py-1.5 font-mono text-[11px] font-medium text-[#15803D]">
                    + Proposed ({activeProposal.target_file})
                  </div>
                  <pre className="max-h-72 overflow-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-[#181715]">
                    {activeProposal.replacement_snippet}
                  </pre>
                </div>
              </ResponsiveGrid>
            ) : (
              <div className="text-xs">
                <div className="flex items-center gap-1.5 border-b border-[#EFECE7] bg-[#FAF9F7] px-4 py-1.5 font-mono text-[11px] font-medium text-[#5C5852]">
                  <GitCompare className="h-3.5 w-3.5 text-[#B84A24]" />
                  Unified Diff ({activeProposal.target_file})
                </div>
                {renderUnifiedDiff(activeProposal.unified_diff || "No unified diff available.")}
              </div>
            )}
          </div>

          {/* Explicit Sandbox Approval Footer */}
          <div className="flex flex-col justify-between gap-3 border-t border-[#E6E2DC] bg-[#FAF9F7] px-4 py-3 text-xs sm:flex-row sm:items-center">
            <label className="flex cursor-pointer items-start gap-2 font-medium text-[#181715]">
              <input
                type="checkbox"
                checked={patchApproval}
                onChange={(e) => setPatchApproval(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#B84A24]"
              />
              <span>
                I approve applying this patch ONLY inside a temporary Docker sandbox copy and re-running the identical suite.
              </span>
            </label>
            <button
              type="button"
              disabled={!patchApproval || isVerifyingFix || !activeProposal.patch_syntax_valid}
              onClick={() => void onVerifyFix(activeProposal, patchApproval)}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#B84A24] px-4 py-1.5 font-medium text-white hover:bg-[#9C3C1B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isVerifyingFix && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Verify Fix in Sandbox
            </button>
          </div>
        </SectionCard>
      ) : (
        !fixVerification && (
          <EmptyState
            icon={GitCompare}
            title="No fix proposals yet"
            description="Execute tests inside the Docker sandbox, then run AI Debug Failures on any failing test to generate reviewable diffs and sandbox verification runs."
            action={{
              label: "Go to Test Runner",
              icon: Play,
              onClick: onNavigateTestRunner,
            }}
          />
        )
      )}

      {/* Before/After Verification Evidence */}
      {fixVerification && (
        <SectionCard
          title={
            <span>
              Sandbox Verification Evidence ·{" "}
              <span className="font-mono">{fixVerification.target_file}</span>
            </span>
          }
          description={new Date(fixVerification.created_at).toLocaleString()}
          headerRight={
            <>
              <span
                className={`rounded-[5px] border px-2.5 py-0.5 text-[11px] font-medium ${
                  fixVerification.verification_status === "Verified for Tested Behaviour"
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : fixVerification.verification_status === "Partially Verified"
                      ? "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]"
                      : "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]"
                }`}
              >
                {fixVerification.verification_status}
              </span>
              <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-medium text-[#15803D]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {fixVerification.source_integrity_verified
                  ? "Original SHA-256 Unchanged"
                  : "Integrity Unconfirmed"}
              </span>
            </>
          }
          flush
        >
          {fixVerification.decision_reason && (
            <div className="border-b border-[#EFECE7] bg-[#FAF9F7] px-4 py-2 text-xs text-[#181715]">
              {fixVerification.decision_reason}
            </div>
          )}

          <ResponsiveGrid cols={3} divided className="text-xs">
            <div className="p-4">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                Baseline Suite
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#181715]">
                {fixVerification.baseline_passed} passed / {fixVerification.baseline_failed} failed
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#5C5852]">
                Coverage:{" "}
                {fixVerification.baseline_coverage !== null
                  ? `${fixVerification.baseline_coverage.toFixed(2)}%`
                  : "Unavailable"}
              </div>
            </div>

            <div className="bg-[#F0FDF4]/50 p-4">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#15803D]">
                Corrected Sandbox
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#15803D]">
                {fixVerification.corrected_passed} passed / {fixVerification.corrected_failed} failed
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#15803D]">
                Coverage:{" "}
                {fixVerification.corrected_coverage !== null
                  ? `${fixVerification.corrected_coverage.toFixed(2)}%`
                  : "Unavailable"}{" "}
                {fixVerification.coverage_delta !== null &&
                  `(${fixVerification.coverage_delta >= 0 ? "+" : ""}${fixVerification.coverage_delta.toFixed(2)} pp)`}
              </div>
            </div>

            <div className="p-4">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#857F77]">
                Regression Check
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-medium text-[#15803D]">
                <CheckCircle2 className="h-4 w-4" />+{fixVerification.newly_passing_tests.length}{" "}
                newly passing
              </div>
              <div
                className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${
                  fixVerification.regressed_tests.length > 0
                    ? "font-semibold text-[#B42318]"
                    : "text-[#5C5852]"
                }`}
              >
                {fixVerification.regressed_tests.length > 0 && <XCircle className="h-3.5 w-3.5" />}
                {fixVerification.regressed_tests.length} observed regression(s)
              </div>
            </div>
          </ResponsiveGrid>

          {(fixVerification.newly_passing_tests.length > 0 ||
            fixVerification.regressed_tests.length > 0) && (
            <div className="space-y-2 border-t border-[#EFECE7] px-4 py-3 text-xs">
              {fixVerification.newly_passing_tests.length > 0 && (
                <div>
                  <div className="text-[11px] font-medium text-[#15803D]">Newly Passing</div>
                  <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px]">
                    {fixVerification.newly_passing_tests.map((t) => (
                      <span
                        key={t}
                        className="break-all rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[#181715]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {fixVerification.regressed_tests.length > 0 && (
                <div>
                  <div className="text-[11px] font-medium text-[#B42318]">
                    Observed Regressions (Excluded from Learning Memory)
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px]">
                    {fixVerification.regressed_tests.map((t) => (
                      <span
                        key={t}
                        className="break-all rounded border border-[#FECDCA] bg-[#FEF3F2] px-2 py-0.5 text-[#B42318]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      )}
    </PageContainer>
  );
}
