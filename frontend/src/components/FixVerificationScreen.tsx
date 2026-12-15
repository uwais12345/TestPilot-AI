import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  GitCompare,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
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
  const [patchApproval, setPatchApproval] = useState(false);

  useEffect(() => {
    setPatchApproval(false);
  }, [selectedIdx, debugAnalysis?.id]);

  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#FFF1E8] p-8 text-sm text-[#756159]">
        Import or load a project to review and verify code corrections in a temporary sandbox.
      </div>
    );
  }

  const activeProposal = proposals[selectedIdx] ?? null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-[#BF5428]" />
              <h1 className="text-[20px] font-semibold text-[#2A1A14]">Fix Verification</h1>
            </div>
            <p className="mt-1 text-xs text-[#756159]">
              Review AI-proposed corrections before testing them in an ephemeral Docker sandbox copy.
              Original imported files remain untouched and SHA-256 verified.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-1 text-xs">
            <button
              type="button"
              onClick={() => setDiffMode("split")}
              className={`rounded px-2.5 py-1 font-medium ${
                diffMode === "split"
                  ? "bg-[#BF5428] text-white"
                  : "text-[#756159] hover:text-[#2A1A14]"
              }`}
            >
              Side-by-Side
            </button>
            <button
              type="button"
              onClick={() => setDiffMode("unified")}
              className={`rounded px-2.5 py-1 font-medium ${
                diffMode === "unified"
                  ? "bg-[#BF5428] text-white"
                  : "text-[#756159] hover:text-[#2A1A14]"
              }`}
            >
              Unified Diff
            </button>
          </div>
        </section>

        {/* Proposal Selector + Review */}
        {proposals.length > 0 && activeProposal ? (
          <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0DDD1] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                {proposals.map((prop, idx) => (
                  <button
                    key={`${prop.test_name}-${idx}`}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-[6px] border px-3 py-1.5 text-xs font-medium ${
                      idx === selectedIdx
                        ? "border-[#BF5428] bg-[#FBE2D0] font-semibold text-[#9A4A2A]"
                        : "border-[#F0DDD1] bg-[#FFFCF9] text-[#756159] hover:bg-[#FCE8DB]"
                    }`}
                  >
                    {prop.target_file} · {prop.test_name}
                  </button>
                ))}
              </div>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  activeProposal.patch_syntax_valid
                    ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                    : "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                }`}
              >
                {activeProposal.patch_syntax_valid
                  ? "Replacement AST Valid"
                  : "Replacement Syntax Invalid"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
              <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                  Root Cause Explanation
                </div>
                <p className="mt-1 leading-relaxed text-[#2A1A14]">{activeProposal.root_cause}</p>
              </div>
              <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#756159]">
                  Correction Strategy
                </div>
                <p className="mt-1 leading-relaxed text-[#2A1A14]">
                  {activeProposal.correction_strategy}
                </p>
              </div>
            </div>

            {/* Code Comparison */}
            {diffMode === "split" ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 text-xs">
                <div className="overflow-hidden rounded-[8px] border border-[#FCA5A5] bg-[#FFFCF9]">
                  <div className="border-b border-[#FCA5A5] bg-[#FEE2E2] px-3 py-1.5 font-semibold text-[#B91C1C]">
                    Original Code ({activeProposal.target_file})
                  </div>
                  <pre className="max-h-72 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-[#2A1A14]">
                    {activeProposal.original_snippet}
                  </pre>
                </div>
                <div className="overflow-hidden rounded-[8px] border border-[#C7DEC7] bg-[#FFFCF9]">
                  <div className="border-b border-[#C7DEC7] bg-[#E8F4E8] px-3 py-1.5 font-semibold text-[#166534]">
                    Proposed Correction ({activeProposal.target_file})
                  </div>
                  <pre className="max-h-72 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-[#2A1A14]">
                    {activeProposal.replacement_snippet}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-[8px] border border-[#F0DDD1] bg-[#FFFCF9] text-xs">
                <div className="flex items-center gap-1.5 border-b border-[#F0DDD1] bg-[#FFF1E8] px-3 py-1.5 font-semibold text-[#2A1A14]">
                  <GitCompare className="h-3.5 w-3.5 text-[#BF5428]" />
                  Unified Diff ({activeProposal.target_file})
                </div>
                <div className="max-h-80 overflow-auto p-2 font-mono text-[11.5px] leading-relaxed">
                  {activeProposal.unified_diff.split(/\r?\n/).map((line, i) => {
                    const cls =
                      line.startsWith("+") && !line.startsWith("+++")
                        ? "bg-[#E8F4E8] text-[#166534]"
                        : line.startsWith("-") && !line.startsWith("---")
                          ? "bg-[#FEE2E2] text-[#B91C1C]"
                          : line.startsWith("@@")
                            ? "bg-[#FBE2D0] text-[#9A4A2A]"
                            : "text-[#2A1A14]";
                    return (
                      <div key={i} className={`whitespace-pre px-2 ${cls}`}>
                        {line || " "}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Explicit Temporary Sandbox Patch Approval */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#F0DDD1] bg-[#FFF1E8] p-3 text-xs">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-[#2A1A14]">
                <input
                  type="checkbox"
                  checked={patchApproval}
                  onChange={(e) => setPatchApproval(e.target.checked)}
                  className="accent-[#BF5428]"
                />
                I approve applying this proposed correction ONLY to a temporary sandbox copy and
                re-running the identical test suite.
              </label>
              <button
                type="button"
                disabled={!patchApproval || isVerifyingFix || !activeProposal.patch_syntax_valid}
                onClick={() => void onVerifyFix(activeProposal, patchApproval)}
                className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-4 py-2 font-semibold text-white hover:bg-[#A94420] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isVerifyingFix && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Verify Fix in Sandbox
              </button>
            </div>
          </section>
        ) : (
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-6 text-center text-xs text-[#756159] shadow-card">
            No new AI debug proposals loaded in session yet. Run tests in{" "}
            <strong>Test Runner</strong> and click <strong>AI Debug Failure</strong> to generate a
            proposed patch.
          </div>
        )}

        {/* Latest Persisted Fix Verification Evidence */}
        {fixVerification && (
          <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0DDD1] pb-3">
              <div>
                <h2 className="text-[15px] font-semibold text-[#2A1A14]">
                  Verification Evidence ({fixVerification.target_file})
                </h2>
                <p className="text-xs text-[#756159]">
                  Executed {new Date(fixVerification.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                    fixVerification.verification_status === "Verified for Tested Behaviour"
                      ? "border-[#C7DEC7] bg-[#E8F4E8] text-[#166534]"
                      : fixVerification.verification_status === "Partially Verified"
                        ? "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
                        : "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]"
                  }`}
                >
                  {fixVerification.verification_status}
                </span>
                <span className="flex items-center gap-1 rounded border border-[#C7DEC7] bg-[#E8F4E8] px-2.5 py-1 text-xs font-semibold text-[#166534]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {fixVerification.source_integrity_verified
                    ? "Original Source SHA-256 Unchanged"
                    : "Integrity Check Pending"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                <div className="text-[#756159]">Baseline Run</div>
                <div className="mt-1 font-mono text-sm font-bold text-[#2A1A14]">
                  {fixVerification.baseline_passed} passed / {fixVerification.baseline_failed} failed
                </div>
                <div className="mt-0.5 text-[11px] text-[#756159]">
                  Coverage:{" "}
                  {fixVerification.baseline_coverage !== null
                    ? `${fixVerification.baseline_coverage.toFixed(2)}%`
                    : "N/A"}
                </div>
              </div>

              <div className="rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8] p-3 text-[#166534]">
                <div>Corrected Sandbox Run</div>
                <div className="mt-1 font-mono text-sm font-bold">
                  {fixVerification.corrected_passed} passed / {fixVerification.corrected_failed}{" "}
                  failed
                </div>
                <div className="mt-0.5 text-[11px]">
                  Coverage:{" "}
                  {fixVerification.corrected_coverage !== null
                    ? `${fixVerification.corrected_coverage.toFixed(2)}%`
                    : "N/A"}{" "}
                  {fixVerification.coverage_delta !== null &&
                    `(${fixVerification.coverage_delta >= 0 ? "+" : ""}${fixVerification.coverage_delta.toFixed(2)} pp)`}
                </div>
              </div>

              <div className="rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                <div className="text-[#756159]">Regression Check</div>
                <div className="mt-1 flex items-center gap-1.5 font-semibold text-[#166534]">
                  <CheckCircle2 className="h-4 w-4" />
                  +{fixVerification.newly_passing_tests.length} newly passing
                </div>
                <div
                  className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${
                    fixVerification.regressed_tests.length > 0
                      ? "font-semibold text-[#B91C1C]"
                      : "text-[#756159]"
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
              <div className="rounded-[6px] border border-[#C7DEC7] bg-[#E8F4E8]/60 p-3 text-xs">
                <div className="font-semibold text-[#166534]">Newly Passing Tests</div>
                <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px] text-[#2A1A14]">
                  {fixVerification.newly_passing_tests.map((t) => (
                    <span key={t} className="rounded bg-white px-2 py-0.5 border border-[#C7DEC7]">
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
