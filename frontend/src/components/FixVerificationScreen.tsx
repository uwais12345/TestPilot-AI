import { useEffect, useState } from "react";
import { CheckCircle2, GitCompare, Loader2, ShieldCheck, XCircle } from "lucide-react";
import type {
  DebugAnalysisResponse,
  DebugProposal,
  FixVerificationResponse,
  Project,
} from "../types/api";

interface FixVerificationScreenProps {
  project: Project | null;
  debugAnalysis: DebugAnalysisResponse | null;
  fixVerification: FixVerificationResponse | null;
  isVerifyingFix: boolean;
  onVerifyFix: (proposal: DebugProposal, approvalGranted: boolean) => Promise<void> | void;
}

export function FixVerificationScreen({
  project,
  debugAnalysis,
  fixVerification,
  isVerifyingFix,
  onVerifyFix,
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
      <div className="flex flex-1 items-center justify-center bg-[#FAF8F5] p-6 text-center text-sm text-[#686868]">
        Import or load a project from Overview to review and verify proposed patches safely.
      </div>
    );
  }

  const activeProposal = proposals[selectedIdx] ?? null;

  const renderUnifiedDiff = (diff: string) => (
    <div className="max-h-80 overflow-auto p-2 font-mono text-[11.5px] leading-relaxed">
      {diff.split(/\r?\n/).map((line, i) => {
        const cls =
          line.startsWith("+") && !line.startsWith("+++")
            ? "bg-[#F0F9F2] text-[#237A45]"
            : line.startsWith("-") && !line.startsWith("---")
              ? "bg-[#FEF2F2] text-[#B42318]"
              : line.startsWith("@@")
                ? "bg-[#F4F1ED] text-[#A34E2C]"
                : "text-[#242424]";
        return (
          <div key={i} className={`whitespace-pre px-2 ${cls}`}>
            {line || " "}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <section className="flex flex-col justify-between gap-3 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:flex-row sm:items-center sm:p-5">
          <div>
            <h1 className="text-[20px] font-semibold text-[#242424] sm:text-[22px]">
              Fix Verification
            </h1>
            <p className="mt-1 text-xs text-[#686868]">
              Syntax validity does not equal verified behavior. Approved patches apply only inside a
              temporary Docker sandbox copy while keeping original files SHA-256 unchanged.
            </p>
          </div>

          <div className="hidden items-center gap-1 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] p-1 text-xs md:flex">
            <button
              type="button"
              onClick={() => setDiffMode("split")}
              className={`rounded px-2.5 py-1 font-medium ${
                diffMode === "split"
                  ? "bg-[#A34E2C] text-white"
                  : "text-[#686868] hover:text-[#242424]"
              }`}
            >
              Side-by-Side
            </button>
            <button
              type="button"
              onClick={() => setDiffMode("unified")}
              className={`rounded px-2.5 py-1 font-medium ${
                diffMode === "unified"
                  ? "bg-[#A34E2C] text-white"
                  : "text-[#686868] hover:text-[#242424]"
              }`}
            >
              Unified Diff
            </button>
          </div>
        </section>

        {isVerifyingFix && (
          <div className="flex items-center gap-2 rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs font-medium text-[#A66B12]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            Applying approved patch to temporary sandbox copy and re-running identical Docker test
            suite...
          </div>
        )}

        {proposals.length > 0 && activeProposal ? (
          <section className="space-y-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DED7] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                {proposals.map((prop, idx) => (
                  <button
                    key={`${prop.test_name}-${idx}`}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`min-h-[36px] rounded-[6px] border px-3 py-1 text-xs font-medium ${
                      idx === selectedIdx
                        ? "border-[#A34E2C] bg-[#F4F1ED] font-semibold text-[#A34E2C]"
                        : "border-[#E4DED7] bg-[#FFFFFF] text-[#686868] hover:bg-[#FAF8F5]"
                    }`}
                  >
                    {prop.target_file} · {prop.test_name}
                  </button>
                ))}
              </div>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  activeProposal.patch_syntax_valid
                    ? "border-[#FDE68A] bg-[#FFFBEB] text-[#A66B12]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                }`}
              >
                {activeProposal.patch_syntax_valid
                  ? "Syntax Valid (Unverified at Runtime)"
                  : activeProposal.patch_validation_error || "Patch Invalid"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
              <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#686868]">
                  Root Cause Explanation
                </div>
                <p className="mt-1 leading-relaxed text-[#242424]">{activeProposal.root_cause}</p>
              </div>
              <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#686868]">
                  Correction Strategy
                </div>
                <p className="mt-1 leading-relaxed text-[#242424]">
                  {activeProposal.correction_strategy}
                </p>
              </div>
            </div>

            {/* Mobile Tabbed Comparison */}
            <div className="md:hidden space-y-2">
              <div className="grid grid-cols-3 gap-1 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] p-1 text-xs">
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
                    className={`min-h-[36px] rounded font-medium ${
                      mobileTab === t.id ? "bg-[#A34E2C] text-white" : "text-[#686868]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {mobileTab === "original" && (
                <div className="overflow-hidden rounded-[6px] border border-[#FECACA] bg-[#FFFFFF]">
                  <pre className="max-h-64 overflow-auto p-3 font-mono text-[11px] text-[#242424]">
                    {activeProposal.original_snippet || "(empty)"}
                  </pre>
                </div>
              )}
              {mobileTab === "proposed" && (
                <div className="overflow-hidden rounded-[6px] border border-[#C7DEC7] bg-[#FFFFFF]">
                  <pre className="max-h-64 overflow-auto p-3 font-mono text-[11px] text-[#242424]">
                    {activeProposal.replacement_snippet}
                  </pre>
                </div>
              )}
              {mobileTab === "diff" && (
                <div className="overflow-hidden rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF]">
                  {renderUnifiedDiff(activeProposal.unified_diff || "No unified diff available.")}
                </div>
              )}
            </div>

            {/* Desktop Split / Unified Comparison */}
            <div className="hidden md:block">
              {diffMode === "split" ? (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="overflow-hidden rounded-[6px] border border-[#FECACA] bg-[#FFFFFF]">
                    <div className="border-b border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 font-semibold text-[#B42318]">
                      Original ({activeProposal.target_file})
                    </div>
                    <pre className="max-h-72 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-[#242424]">
                      {activeProposal.original_snippet || "(empty)"}
                    </pre>
                  </div>
                  <div className="overflow-hidden rounded-[6px] border border-[#C7DEC7] bg-[#FFFFFF]">
                    <div className="border-b border-[#C7DEC7] bg-[#F0F9F2] px-3 py-1.5 font-semibold text-[#237A45]">
                      Proposed ({activeProposal.target_file})
                    </div>
                    <pre className="max-h-72 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-[#242424]">
                      {activeProposal.replacement_snippet}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] text-xs">
                  <div className="flex items-center gap-1.5 border-b border-[#E4DED7] bg-[#FAF8F5] px-3 py-1.5 font-semibold text-[#242424]">
                    <GitCompare className="h-3.5 w-3.5 text-[#A34E2C]" />
                    Unified Diff ({activeProposal.target_file})
                  </div>
                  {renderUnifiedDiff(activeProposal.unified_diff || "No unified diff available.")}
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-[6px] border border-[#E4DED7] bg-[#F4F1ED] p-3 text-xs sm:flex-row sm:items-center">
              <label className="flex cursor-pointer items-start gap-2 font-medium text-[#242424]">
                <input
                  type="checkbox"
                  checked={patchApproval}
                  onChange={(e) => setPatchApproval(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#A34E2C]"
                />
                <span>
                  I approve applying this patch ONLY to a temporary sandbox copy and re-running the
                  identical test suite.
                </span>
              </label>
              <button
                type="button"
                disabled={!patchApproval || isVerifyingFix || !activeProposal.patch_syntax_valid}
                onClick={() => void onVerifyFix(activeProposal, patchApproval)}
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-4 py-2 font-semibold text-white hover:bg-[#8D4023] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isVerifyingFix && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Verify Fix in Sandbox
              </button>
            </div>
          </section>
        ) : (
          <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-6 text-center text-xs text-[#686868] shadow-card">
            No debug proposals loaded yet. Run tests in <strong>Test Runner</strong> and click{" "}
            <strong>AI Debug Failures</strong>.
          </div>
        )}

        {fixVerification && (
          <section className="space-y-4 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DED7] pb-3">
              <div>
                <h2 className="text-[15px] font-semibold text-[#242424]">
                  Verification Evidence ({fixVerification.target_file})
                </h2>
                <p className="text-xs text-[#686868]">
                  {new Date(fixVerification.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                    fixVerification.verification_status === "Verified for Tested Behaviour"
                      ? "border-[#C7DEC7] bg-[#F0F9F2] text-[#237A45]"
                      : fixVerification.verification_status === "Partially Verified"
                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#A66B12]"
                        : "border-[#FECACA] bg-[#FEF2F2] text-[#B42318]"
                  }`}
                >
                  {fixVerification.verification_status}
                </span>
                <span className="flex items-center gap-1 rounded border border-[#C7DEC7] bg-[#F0F9F2] px-2.5 py-1 text-xs font-semibold text-[#237A45]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {fixVerification.source_integrity_verified
                    ? "Original Source SHA-256 Unchanged"
                    : "Integrity Unconfirmed"}
                </span>
              </div>
            </div>

            {fixVerification.decision_reason && (
              <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 text-xs text-[#242424]">
                {fixVerification.decision_reason}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                <div className="text-[#686868]">Baseline Run</div>
                <div className="mt-1 font-mono text-sm font-bold text-[#242424]">
                  {fixVerification.baseline_passed} passed / {fixVerification.baseline_failed} failed
                </div>
                <div className="mt-0.5 text-[11px] text-[#686868]">
                  Coverage:{" "}
                  {fixVerification.baseline_coverage !== null
                    ? `${fixVerification.baseline_coverage.toFixed(2)}%`
                    : "Unavailable"}
                </div>
              </div>

              <div className="rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-3 text-[#237A45]">
                <div>Corrected Sandbox Run</div>
                <div className="mt-1 font-mono text-sm font-bold">
                  {fixVerification.corrected_passed} passed / {fixVerification.corrected_failed}{" "}
                  failed
                </div>
                <div className="mt-0.5 text-[11px]">
                  Coverage:{" "}
                  {fixVerification.corrected_coverage !== null
                    ? `${fixVerification.corrected_coverage.toFixed(2)}%`
                    : "Unavailable"}{" "}
                  {fixVerification.coverage_delta !== null &&
                    `(${fixVerification.coverage_delta >= 0 ? "+" : ""}${fixVerification.coverage_delta.toFixed(2)} pp)`}
                </div>
              </div>

              <div className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3">
                <div className="text-[#686868]">Regression Audit</div>
                <div className="mt-1 flex items-center gap-1.5 font-semibold text-[#237A45]">
                  <CheckCircle2 className="h-4 w-4" />+{fixVerification.newly_passing_tests.length}{" "}
                  newly passing
                </div>
                <div
                  className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${
                    fixVerification.regressed_tests.length > 0
                      ? "font-semibold text-[#B42318]"
                      : "text-[#686868]"
                  }`}
                >
                  {fixVerification.regressed_tests.length > 0 && (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  {fixVerification.regressed_tests.length} observed regression(s)
                </div>
              </div>
            </div>

            {fixVerification.newly_passing_tests.length > 0 && (
              <div className="rounded-[6px] border border-[#C7DEC7] bg-[#F0F9F2] p-3 text-xs">
                <div className="font-semibold text-[#237A45]">Newly Passing Tests</div>
                <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px] text-[#242424]">
                  {fixVerification.newly_passing_tests.map((t) => (
                    <span key={t} className="break-all rounded border border-[#C7DEC7] bg-white px-2 py-0.5">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {fixVerification.regressed_tests.length > 0 && (
              <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs">
                <div className="font-semibold text-[#B42318]">
                  Observed Regressions (Excluded from Learning Memory)
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px] text-[#B42318]">
                  {fixVerification.regressed_tests.map((t) => (
                    <span key={t} className="break-all rounded border border-[#FECACA] bg-white px-2 py-0.5">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
