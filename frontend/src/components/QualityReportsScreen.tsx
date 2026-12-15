import { Download, Loader2, Printer, RefreshCw, ShieldCheck } from "lucide-react";
import type { ConsolidatedQualityReport, Project } from "../types/api";
import { SEVERITY_ORDER, SEVERITY_STYLES } from "../utils/severity";

interface QualityReportsScreenProps {
  project: Project | null;
  qualityReport: ConsolidatedQualityReport | null;
  isLoadingReport: boolean;
  onRefreshReport: () => void;
  onExportReport: (format: "markdown" | "json") => void;
}

export function QualityReportsScreen({
  project,
  qualityReport,
  isLoadingReport,
  onRefreshReport,
  onExportReport,
}: QualityReportsScreenProps) {
  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#FAF8F5] p-6 text-center text-sm text-[#686868]">
        Import or load a project to view and export its consolidated SQLite quality report.
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6 print:bg-white print:p-0">
      <div className="mx-auto max-w-5xl space-y-5">
        <section className="no-print flex flex-col gap-3 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between shadow-card">
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-[22px] font-semibold text-[#242424]">Quality Reports</h1>
            <p className="mt-1 text-xs text-[#686868]">
              Evidence-based report assembled from persisted SQLite analysis, testing, and
              verification tables for <strong>{project.name}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoadingReport}
              onClick={onRefreshReport}
              className="flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED] disabled:opacity-50"
            >
              {isLoadingReport ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#A34E2C]" />
              )}
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onExportReport("markdown")}
              className="flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED]"
            >
              <Download className="h-3.5 w-3.5 text-[#A34E2C]" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => onExportReport("json")}
              className="flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED]"
            >
              <Download className="h-3.5 w-3.5 text-[#A34E2C]" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#8D4023]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        </section>

        {!qualityReport ? (
          isLoadingReport ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-44 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5" />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="h-36 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5" />
                <div className="h-36 rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-5" />
              </div>
            </div>
          ) : (
            <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-8 text-center text-xs text-[#686868]">
              Click Refresh to compile report.
            </div>
          )
        ) : (
          <div className="space-y-4 text-xs">
            {/* Print-only Header */}
            <div className="hidden border-b border-[#E4DED7] pb-3 print:block">
              <h1 className="text-xl font-bold text-[#242424]">
                TestPilot AI — Software Quality Report
              </h1>
              <p className="text-xs text-[#686868]">
                Project: {qualityReport.project_overview.project_name} · Generated{" "}
                {new Date(qualityReport.report_generated_at).toLocaleString()}
              </p>
            </div>

            <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card">
              <h2 className="border-b border-[#E4DED7] pb-2 text-[16px] font-semibold text-[#242424]">
                Executive Summary &amp; Project Overview
              </h2>
              <p className="mt-2.5 leading-relaxed text-[#242424]">
                {qualityReport.final_conclusion.evidence_based_summary}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="min-w-0">
                  <span className="text-[#686868]">Project</span>
                  <div className="truncate font-semibold text-[#242424]">
                    {qualityReport.project_overview.project_name}
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="text-[#686868]">Source &amp; Timestamp</span>
                  <div className="font-mono text-[#242424]">
                    {qualityReport.project_overview.source_type} ·{" "}
                    {qualityReport.project_overview.analysis_date
                      ? new Date(qualityReport.project_overview.analysis_date).toLocaleDateString()
                      : "Pending"}
                  </div>
                </div>
                <div>
                  <span className="text-[#686868]">Files &amp; Code Lines</span>
                  <div className="font-mono font-semibold text-[#242424]">
                    {qualityReport.project_overview.analyzed_files} py ·{" "}
                    {qualityReport.project_overview.code_lines} LOC
                  </div>
                </div>
                <div>
                  <span className="text-[#686868]">Dependencies</span>
                  <div className="font-mono font-semibold text-[#242424]">
                    {qualityReport.project_overview.dependencies.length} entries
                  </div>
                </div>
              </div>
              <p className="mt-3 rounded border border-[#E4DED7] bg-[#FAF8F5] px-3 py-2 text-[11px] text-[#686868]">
                {qualityReport.finding_overlap_note}
              </p>
            </section>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card">
                <h2 className="border-b border-[#E4DED7] pb-2 text-[16px] font-semibold text-[#242424]">
                  Static &amp; Security Analysis ({qualityReport.static_analysis.total_findings})
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {SEVERITY_ORDER.map((sev) => (
                    <span
                      key={sev}
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${SEVERITY_STYLES[sev].badge}`}
                    >
                      {sev}: {qualityReport.static_analysis.severity_distribution[sev] ?? 0}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                  {Object.entries(qualityReport.static_analysis.tool_counts).map(([tool, cnt]) => (
                    <span
                      key={tool}
                      className="rounded border border-[#E4DED7] bg-[#FAF8F5] px-2 py-0.5 font-mono text-[#242424]"
                    >
                      {tool}: {cnt}
                    </span>
                  ))}
                </div>
              </section>

              <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card">
                <h2 className="border-b border-[#E4DED7] pb-2 text-[16px] font-semibold text-[#242424]">
                  AI Analysis ({qualityReport.ai_analysis.total_findings})
                </h2>
                <div className="mt-3 space-y-1.5">
                  <div className="break-words">
                    Model:{" "}
                    <code className="font-mono font-semibold text-[#A34E2C]">
                      {qualityReport.ai_analysis.model_used ?? "Not executed"}
                    </code>
                  </div>
                  <div className="text-[#686868]">
                    Logical/Edge/Validation: {qualityReport.ai_analysis.logical_defects_count} ·
                    Security: {qualityReport.ai_analysis.security_weaknesses_count} · Tokens:{" "}
                    {qualityReport.ai_analysis.prompt_tokens +
                      qualityReport.ai_analysis.completion_tokens}
                  </div>
                  {qualityReport.ai_analysis.summary_text && (
                    <p className="mt-2 leading-relaxed text-[#242424]">
                      {qualityReport.ai_analysis.summary_text}
                    </p>
                  )}
                </div>
              </section>
            </div>

            <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card space-y-3">
              <h2 className="border-b border-[#E4DED7] pb-2 text-[16px] font-semibold text-[#242424]">
                Testing, Coverage &amp; Sandbox Verification
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="text-[#686868]">Executed Tests</div>
                  <div className="mt-0.5 font-mono font-bold text-[#242424]">
                    {qualityReport.automated_testing.passed}/
                    {qualityReport.automated_testing.executed_total} passed
                  </div>
                  <div className="text-[10.5px] text-[#686868]">
                    {qualityReport.automated_testing.ai_generated_suites_count} AI suites generated
                  </div>
                </div>
                <div className="rounded border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="text-[#686868]">Baseline Coverage</div>
                  <div className="mt-0.5 font-mono font-bold text-[#A34E2C]">
                    {qualityReport.coverage.available &&
                    qualityReport.coverage.total_percentage !== null
                      ? `${qualityReport.coverage.total_percentage.toFixed(2)}%`
                      : "Unavailable"}
                  </div>
                </div>
                <div className="rounded border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="text-[#686868]">Sandbox Status</div>
                  <div className="mt-0.5 font-semibold text-[#242424]">
                    {qualityReport.fix_verification.verification_status ?? "Not verified"}
                  </div>
                  {qualityReport.fix_verification.available && (
                    <div className="text-[10.5px] text-[#686868]">
                      +{qualityReport.fix_verification.newly_passing_tests.length} passing ·{" "}
                      {qualityReport.fix_verification.regressed_tests.length} regressions
                    </div>
                  )}
                </div>
                <div className="rounded border border-[#E4DED7] bg-[#FAF8F5] p-3">
                  <div className="text-[#686868]">Source Integrity</div>
                  <div className="mt-0.5 flex items-center gap-1 font-semibold text-[#237A45]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">{qualityReport.security_and_integrity.original_source_integrity}</span>
                  </div>
                </div>
              </div>

              {qualityReport.fix_verification.available && qualityReport.fix_verification.unified_diff && (
                <pre className="max-h-56 max-w-full overflow-auto rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-3 font-mono text-[11px] text-[#242424]">
                  {qualityReport.fix_verification.unified_diff}
                </pre>
              )}
            </section>

            <section className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card space-y-3">
              <h2 className="border-b border-[#E4DED7] pb-2 text-[16px] font-semibold text-[#242424]">
                Remaining Risks &amp; Recommended Next Actions
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <div className="font-semibold text-[#242424]">Verified Corrections</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#237A45]">
                    {qualityReport.final_conclusion.verified_corrections.length > 0 ? (
                      qualityReport.final_conclusion.verified_corrections.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))
                    ) : (
                      <li className="text-[#686868]">None recorded yet.</li>
                    )}
                  </ul>
                  <div className="mt-3 font-semibold text-[#242424]">Remaining Open Failures</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#B42318]">
                    {qualityReport.final_conclusion.remaining_unresolved_defects.length > 0 ? (
                      qualityReport.final_conclusion.remaining_unresolved_defects.map((u, i) => (
                        <li key={i} className="font-mono text-[11px] break-all">
                          {u}
                        </li>
                      ))
                    ) : (
                      <li className="text-[#686868]">None recorded.</li>
                    )}
                  </ul>
                </div>

                <div>
                  <div className="font-semibold text-[#242424]">Recommended Next Actions</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#242424]">
                    {qualityReport.final_conclusion.recommended_next_actions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                  <div className="mt-3 font-semibold text-[#242424]">Known Limitations</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#686868]">
                    {qualityReport.final_conclusion.known_limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
