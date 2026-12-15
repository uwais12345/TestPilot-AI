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
      <div className="flex flex-1 items-center justify-center bg-[#FFF1E8] p-8 text-sm text-[#756159]">
        Import or load a project to view and export its consolidated SQLite quality report.
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Action Header */}
        <section className="no-print flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
          <div>
            <h1 className="text-[20px] font-semibold text-[#2A1A14]">
              Consolidated Software Quality Report
            </h1>
            <p className="mt-1 text-xs text-[#756159]">
              Generated directly from persisted SQLite analysis, testing, debugging, and verification
              records for <strong className="text-[#2A1A14]">{project.name}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoadingReport}
              onClick={onRefreshReport}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 text-xs font-semibold text-[#2A1A14] hover:bg-[#FCE8DB] disabled:opacity-50"
            >
              {isLoadingReport ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#BF5428]" />
              )}
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onExportReport("markdown")}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 text-xs font-semibold text-[#2A1A14] hover:bg-[#FCE8DB]"
            >
              <Download className="h-3.5 w-3.5 text-[#BF5428]" />
              Export Markdown
            </button>
            <button
              type="button"
              onClick={() => onExportReport("json")}
              className="flex items-center gap-1.5 rounded-[6px] border border-[#F0DDD1] bg-[#FFFCF9] px-3 py-1.5 text-xs font-semibold text-[#2A1A14] hover:bg-[#FCE8DB]"
            >
              <Download className="h-3.5 w-3.5 text-[#BF5428]" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-[6px] bg-[#BF5428] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#A94420]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        </section>

        {!qualityReport ? (
          <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-8 text-center text-xs text-[#756159]">
            {isLoadingReport ? "Loading consolidated quality report..." : "Click Refresh to load report."}
          </div>
        ) : (
          <div className="space-y-5 text-xs">
            {/* Project Overview */}
            <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
              <h2 className="border-b border-[#F0DDD1] pb-2 text-[15px] font-semibold text-[#2A1A14]">
                1. Project Overview
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <span className="text-[#756159]">Project</span>
                  <div className="font-semibold text-[#2A1A14]">
                    {qualityReport.project_overview.project_name}
                  </div>
                </div>
                <div>
                  <span className="text-[#756159]">Source Type</span>
                  <div className="font-mono font-semibold text-[#2A1A14]">
                    {qualityReport.project_overview.source_type}
                  </div>
                </div>
                <div>
                  <span className="text-[#756159]">Analyzed Files / LOC</span>
                  <div className="font-mono font-semibold text-[#2A1A14]">
                    {qualityReport.project_overview.analyzed_files} py ·{" "}
                    {qualityReport.project_overview.code_lines} code lines
                  </div>
                </div>
                <div>
                  <span className="text-[#756159]">Symbols</span>
                  <div className="font-mono font-semibold text-[#2A1A14]">
                    {qualityReport.project_overview.functions_count} functions ·{" "}
                    {qualityReport.project_overview.classes_count} classes
                  </div>
                </div>
              </div>
              <p className="mt-3 rounded border border-[#F0DDD1] bg-[#FFF1E8] px-3 py-2 text-[11px] text-[#756159]">
                {qualityReport.finding_overlap_note}
              </p>
            </section>

            {/* Static vs AI Counts & Severity */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
                <h2 className="border-b border-[#F0DDD1] pb-2 text-[15px] font-semibold text-[#2A1A14]">
                  2. Static Analysis ({qualityReport.static_analysis.total_findings})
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
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#756159]">
                  {Object.entries(qualityReport.static_analysis.tool_counts).map(([tool, cnt]) => (
                    <span
                      key={tool}
                      className="rounded border border-[#F0DDD1] bg-[#FFFCF9] px-2 py-0.5 font-mono text-[#2A1A14]"
                    >
                      {tool}: {cnt}
                    </span>
                  ))}
                </div>
              </section>

              <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card">
                <h2 className="border-b border-[#F0DDD1] pb-2 text-[15px] font-semibold text-[#2A1A14]">
                  3. AI Analysis ({qualityReport.ai_analysis.total_findings})
                </h2>
                <div className="mt-3 space-y-1.5">
                  <div>
                    Model:{" "}
                    <code className="font-mono font-semibold text-[#9A4A2A]">
                      {qualityReport.ai_analysis.model_used ?? "Not executed"}
                    </code>
                  </div>
                  <div className="text-[#756159]">
                    Logical defects: {qualityReport.ai_analysis.logical_defects_count} · Security:{" "}
                    {qualityReport.ai_analysis.security_weaknesses_count} · Tokens:{" "}
                    {qualityReport.ai_analysis.prompt_tokens +
                      qualityReport.ai_analysis.completion_tokens}
                  </div>
                  {qualityReport.ai_analysis.summary_text && (
                    <p className="mt-2 line-clamp-3 text-[#2A1A14]">
                      {qualityReport.ai_analysis.summary_text}
                    </p>
                  )}
                </div>
              </section>
            </div>

            {/* Testing, Coverage & Fix Verification */}
            <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card space-y-3">
              <h2 className="border-b border-[#F0DDD1] pb-2 text-[15px] font-semibold text-[#2A1A14]">
                4. Automated Testing, Coverage &amp; Fix Verification
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="text-[#756159]">Executed Tests</div>
                  <div className="mt-0.5 font-mono font-bold text-[#2A1A14]">
                    {qualityReport.automated_testing.passed}/
                    {qualityReport.automated_testing.executed_total} passed
                  </div>
                </div>
                <div className="rounded border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="text-[#756159]">Line Coverage</div>
                  <div className="mt-0.5 font-mono font-bold text-[#9A4A2A]">
                    {qualityReport.coverage.available &&
                    qualityReport.coverage.total_percentage !== null
                      ? `${qualityReport.coverage.total_percentage.toFixed(2)}%`
                      : "Unavailable"}
                  </div>
                </div>
                <div className="rounded border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="text-[#756159]">Verification Status</div>
                  <div className="mt-0.5 font-semibold text-[#2A1A14]">
                    {qualityReport.fix_verification.verification_status ?? "Not verified"}
                  </div>
                </div>
                <div className="rounded border border-[#F0DDD1] bg-[#FFFCF9] p-3">
                  <div className="text-[#756159]">Source Integrity</div>
                  <div className="mt-0.5 flex items-center gap-1 font-semibold text-[#166534]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {qualityReport.security_and_integrity.original_source_integrity}
                  </div>
                </div>
              </div>
            </section>

            {/* Conclusion */}
            <section className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card space-y-3">
              <h2 className="border-b border-[#F0DDD1] pb-2 text-[15px] font-semibold text-[#2A1A14]">
                5. Evidence-Based Conclusion &amp; Known Limitations
              </h2>
              <p className="leading-relaxed text-[#2A1A14]">
                {qualityReport.final_conclusion.evidence_based_summary}
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <div className="font-semibold text-[#2A1A14]">Verified Corrections</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#166534]">
                    {qualityReport.final_conclusion.verified_corrections.length > 0 ? (
                      qualityReport.final_conclusion.verified_corrections.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))
                    ) : (
                      <li className="text-[#756159]">None recorded yet.</li>
                    )}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-[#2A1A14]">Known Limitations</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#756159]">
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
