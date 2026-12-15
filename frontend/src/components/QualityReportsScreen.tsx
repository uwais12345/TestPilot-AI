import { Download, FileBarChart2, FolderOpen, Loader2, Printer, RefreshCw, ShieldCheck } from "lucide-react";
import type { ConsolidatedQualityReport, Project, SeverityLevel } from "../types/api";
import { SEVERITY_ORDER, SEVERITY_STYLES } from "../utils/severity";
import {
  EmptyState,
  LoadingState,
  PageContainer,
  PageHeader,
  ResponsiveGrid,
  SectionCard,
} from "./layout";

interface QualityReportsScreenProps {
  project: Project | null;
  qualityReport: ConsolidatedQualityReport | null;
  isLoadingReport: boolean;
  onRefreshReport: () => void;
  onExportReport: (format: "markdown" | "json") => void;
  onNavigateOverview: () => void;
}

const SEVERITY_BAR_BG: Record<SeverityLevel, string> = {
  Critical: "bg-[#B42318]",
  High: "bg-[#B54708]",
  Medium: "bg-[#D97706]",
  Low: "bg-[#1D4ED8]",
  Info: "bg-[#857F77]",
};

export function QualityReportsScreen({
  project,
  qualityReport,
  isLoadingReport,
  onRefreshReport,
  onExportReport,
  onNavigateOverview,
}: QualityReportsScreenProps) {
  if (!project) {
    return (
      <PageContainer
        header={
          <PageHeader
            title="Consolidated Quality Report"
            description="Persisted software quality report assembled from SQLite analysis, test execution, and verification records."
          />
        }
      >
        <EmptyState
          icon={FileBarChart2}
          title="No project selected"
          description="Import or select a Python project from Overview to compile and export its consolidated quality report."
          action={{
            label: "Go to Overview",
            icon: FolderOpen,
            onClick: onNavigateOverview,
          }}
        />
      </PageContainer>
    );
  }

  const staticTotal = qualityReport?.static_analysis.total_findings ?? 0;

  return (
    <PageContainer
      header={
        <PageHeader
          title="Consolidated Quality Report"
          description={
            <>
              Compiled directly from persisted SQLite analysis, testing, and verification records for{" "}
              <strong className="font-medium text-[#181715]">{project.name}</strong>.
            </>
          }
          actions={
            <>
              <button
                type="button"
                disabled={isLoadingReport}
                onClick={onRefreshReport}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
              >
                {isLoadingReport ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 text-[#5C5852]" />
                )}
                Refresh
              </button>
              <button
                type="button"
                disabled={!qualityReport}
                onClick={() => onExportReport("markdown")}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#B84A24]" />
                Markdown
              </button>
              <button
                type="button"
                disabled={!qualityReport}
                onClick={() => onExportReport("json")}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#E6E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#181715] hover:bg-[#F4F2EE] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#B84A24]" />
                JSON
              </button>
              <button
                type="button"
                disabled={!qualityReport}
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#B84A24] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#9C3C1B] disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </button>
            </>
          }
        />
      }
    >
      {!qualityReport ? (
        isLoadingReport ? (
          <LoadingState variant="report" message="Compiling consolidated SQLite report..." />
        ) : (
          <EmptyState
            icon={FileBarChart2}
            title="Report not compiled yet"
            description="Click Compile Report to assemble the latest static, AI, Docker execution, coverage, and fix verification records from SQLite."
            action={{
              label: "Compile Report",
              icon: RefreshCw,
              onClick: onRefreshReport,
            }}
          />
        )
      ) : (
        <SectionCard flush className="print:border-0 print:shadow-none">
          <div className="divide-y divide-[#EFECE7] text-xs">
            <div className="hidden px-6 py-4 print:block">
              <h1 className="text-xl font-bold text-[#181715]">
                TestPilot AI — Software Quality Report
              </h1>
              <p className="mt-0.5 text-xs text-[#5C5852]">
                Project: {qualityReport.project_overview.project_name} · Generated{" "}
                {new Date(qualityReport.report_generated_at).toLocaleString()}
              </p>
            </div>

            <section className="space-y-4 p-5 sm:p-6">
              <div>
                <h2 className="text-[15px] font-semibold text-[#181715]">
                  Executive Summary &amp; Overview
                </h2>
                <p className="mt-2 leading-relaxed text-[#5C5852]">
                  {qualityReport.final_conclusion.evidence_based_summary}
                </p>
              </div>

              <ResponsiveGrid
                cols={4}
                className="rounded-[6px] border border-[#EFECE7] bg-[#FAF9F7] p-3.5"
              >
                <div className="min-w-0">
                  <span className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Project
                  </span>
                  <div className="mt-0.5 truncate font-semibold text-[#181715]">
                    {qualityReport.project_overview.project_name}
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Source
                  </span>
                  <div className="mt-0.5 font-mono text-[#181715]">
                    {qualityReport.project_overview.source_type} ·{" "}
                    {qualityReport.project_overview.analysis_date
                      ? new Date(qualityReport.project_overview.analysis_date).toLocaleDateString()
                      : "Pending"}
                  </div>
                </div>
                <div>
                  <span className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Code Size
                  </span>
                  <div className="mt-0.5 font-mono font-semibold text-[#181715]">
                    {qualityReport.project_overview.analyzed_files > 0
                      ? `${qualityReport.project_overview.analyzed_files} py · ${qualityReport.project_overview.code_lines} LOC`
                      : "Pending scan"}
                  </div>
                </div>
                <div>
                  <span className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Dependencies
                  </span>
                  <div className="mt-0.5 font-mono font-semibold text-[#181715]">
                    {qualityReport.project_overview.dependencies.length} entries
                  </div>
                </div>
              </ResponsiveGrid>

              <p className="text-[11px] text-[#857F77]">{qualityReport.finding_overlap_note}</p>
            </section>

            {/* Static vs AI Findings with Compact Real Severity Bar */}
            <ResponsiveGrid cols={2} divided>
              <div className="space-y-3 p-5 sm:p-6">
                <h2 className="text-[14px] font-semibold text-[#181715]">
                  Static &amp; Security Findings ({staticTotal})
                </h2>

                {staticTotal > 0 && (
                  <div
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE7]"
                    aria-label="Static findings severity distribution"
                  >
                    {SEVERITY_ORDER.map((sev) => {
                      const cnt = qualityReport.static_analysis.severity_distribution[sev] ?? 0;
                      if (cnt <= 0) return null;
                      return (
                        <div
                          key={sev}
                          title={`${sev}: ${cnt}`}
                          className={`h-full ${SEVERITY_BAR_BG[sev]}`}
                          style={{ width: `${(cnt / staticTotal) * 100}%` }}
                        />
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {SEVERITY_ORDER.map((sev) => (
                    <span
                      key={sev}
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium ${SEVERITY_STYLES[sev].badge}`}
                    >
                      {sev}: {qualityReport.static_analysis.severity_distribution[sev] ?? 0}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {Object.entries(qualityReport.static_analysis.tool_counts).map(([tool, cnt]) => (
                    <span
                      key={tool}
                      className="rounded border border-[#E6E2DC] bg-[#FAF9F7] px-2 py-0.5 font-mono text-[#181715]"
                    >
                      {tool}: {cnt}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <h2 className="text-[14px] font-semibold text-[#181715]">
                  AI Reasoning ({qualityReport.ai_analysis.total_findings})
                </h2>
                <div className="mt-2.5 space-y-1.5">
                  <div className="break-words text-[#5C5852]">
                    Model:{" "}
                    <code className="font-mono font-semibold text-[#B84A24]">
                      {qualityReport.ai_analysis.model_used ?? "Not executed"}
                    </code>
                  </div>
                  <div className="font-mono text-[11px] text-[#857F77]">
                    Logic/Edge/Val: {qualityReport.ai_analysis.logical_defects_count} · Security:{" "}
                    {qualityReport.ai_analysis.security_weaknesses_count} · Tokens:{" "}
                    {qualityReport.ai_analysis.prompt_tokens +
                      qualityReport.ai_analysis.completion_tokens}
                  </div>
                  {qualityReport.ai_analysis.summary_text && (
                    <p className="mt-2 leading-relaxed text-[#5C5852]">
                      {qualityReport.ai_analysis.summary_text}
                    </p>
                  )}
                </div>
              </div>
            </ResponsiveGrid>

            <section className="space-y-4 p-5 sm:p-6">
              <h2 className="text-[14px] font-semibold text-[#181715]">
                Execution, Coverage &amp; Sandbox Verification
              </h2>
              <ResponsiveGrid cols={4} divided className="rounded-[6px] border border-[#E6E2DC]">
                <div className="p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Executed Tests
                  </div>
                  <div className="mt-1 font-mono font-semibold text-[#181715]">
                    {qualityReport.automated_testing.executed_total > 0
                      ? `${qualityReport.automated_testing.passed}/${qualityReport.automated_testing.executed_total} passed`
                      : "Not executed"}
                  </div>
                  <div className="text-[10.5px] text-[#857F77]">
                    {qualityReport.automated_testing.ai_generated_suites_count} AI suites
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Measured Coverage
                  </div>
                  <div className="mt-1 font-mono font-semibold text-[#B84A24]">
                    {qualityReport.coverage.available &&
                    qualityReport.coverage.total_percentage !== null
                      ? `${qualityReport.coverage.total_percentage.toFixed(2)}%`
                      : "Unavailable"}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Fix Status
                  </div>
                  <div className="mt-1 font-semibold text-[#181715]">
                    {qualityReport.fix_verification.verification_status ?? "Not verified"}
                  </div>
                  {qualityReport.fix_verification.available && (
                    <div className="text-[10.5px] text-[#5C5852]">
                      +{qualityReport.fix_verification.newly_passing_tests.length} passing ·{" "}
                      {qualityReport.fix_verification.regressed_tests.length} regressions
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[#857F77]">
                    Source Integrity
                  </div>
                  <div className="mt-1 flex items-center gap-1 font-medium text-[#15803D]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">
                      {qualityReport.security_and_integrity.original_source_integrity}
                    </span>
                  </div>
                </div>
              </ResponsiveGrid>

              {/* Baseline vs Corrected Test Comparison Visualization (Real Persisted Counts Only) */}
              {qualityReport.fix_verification.available &&
                qualityReport.fix_verification.baseline_passed !== null &&
                qualityReport.fix_verification.baseline_failed !== null &&
                qualityReport.fix_verification.corrected_passed !== null &&
                qualityReport.fix_verification.corrected_failed !== null && (
                  <div className="space-y-2.5 rounded-[6px] border border-[#EFECE7] bg-[#FAF9F7] p-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#857F77]">
                      Before vs. After Sandbox Test Comparison
                    </div>
                    {[
                      {
                        label: "Baseline Run",
                        passed: qualityReport.fix_verification.baseline_passed,
                        failed: qualityReport.fix_verification.baseline_failed,
                      },
                      {
                        label: "Corrected Sandbox",
                        passed: qualityReport.fix_verification.corrected_passed,
                        failed: qualityReport.fix_verification.corrected_failed,
                      },
                    ].map((row) => {
                      const tot = Math.max(1, row.passed + row.failed);
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="font-medium text-[#181715]">{row.label}</span>
                            <span className="text-[#5C5852]">
                              {row.passed} passed · {row.failed} failed
                            </span>
                          </div>
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EFECE7]">
                            <div
                              className="h-full bg-[#15803D]"
                              style={{ width: `${(row.passed / tot) * 100}%` }}
                            />
                            <div
                              className="h-full bg-[#B42318]"
                              style={{ width: `${(row.failed / tot) * 100}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

              {qualityReport.fix_verification.available &&
                qualityReport.fix_verification.unified_diff && (
                  <pre className="max-h-56 max-w-full overflow-auto rounded-[6px] border border-[#E6E2DC] bg-[#FAF9F7] p-3 font-mono text-[11px] text-[#181715]">
                    {qualityReport.fix_verification.unified_diff}
                  </pre>
                )}
            </section>

            <ResponsiveGrid cols={2} className="gap-6 p-5 sm:p-6">
              <div>
                <h3 className="font-semibold text-[#181715]">Verified Corrections</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#15803D]">
                  {qualityReport.final_conclusion.verified_corrections.length > 0 ? (
                    qualityReport.final_conclusion.verified_corrections.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))
                  ) : (
                    <li className="text-[#857F77]">None recorded yet.</li>
                  )}
                </ul>
                <h3 className="mt-4 font-semibold text-[#181715]">Remaining Open Failures</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#B42318]">
                  {qualityReport.final_conclusion.remaining_unresolved_defects.length > 0 ? (
                    qualityReport.final_conclusion.remaining_unresolved_defects.map((u, i) => (
                      <li key={i} className="break-all font-mono text-[11px]">
                        {u}
                      </li>
                    ))
                  ) : (
                    <li className="text-[#857F77]">None recorded.</li>
                  )}
                </ul>
              </div>

              <div>
                <h3 className="font-semibold text-[#181715]">Recommended Next Actions</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#5C5852]">
                  {qualityReport.final_conclusion.recommended_next_actions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
                <h3 className="mt-4 font-semibold text-[#181715]">Known Limitations</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#857F77]">
                  {qualityReport.final_conclusion.known_limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            </ResponsiveGrid>
          </div>
        </SectionCard>
      )}
    </PageContainer>
  );
}
