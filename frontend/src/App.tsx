import { useState } from "react";
import { AlertCircle, BrainCircuit, Package, ShieldAlert, X } from "lucide-react";
import { AIAnalysisScreen } from "./components/AIAnalysisScreen";
import { AiConsentModal } from "./components/AiConsentModal";
import { AnalysisActivityPanel } from "./components/AnalysisActivityPanel";
import { BottomPanel } from "./components/BottomPanel";
import { CodeViewerPanel } from "./components/CodeViewerPanel";
import { ExecutionPermissionModal } from "./components/ExecutionPermissionModal";
import { FileExplorerPanel } from "./components/FileExplorerPanel";
import { FixVerificationScreen } from "./components/FixVerificationScreen";
import { ImportModal } from "./components/ImportModal";
import { IssuesPanel } from "./components/IssuesPanel";
import { LearningMemoryScreen } from "./components/LearningMemoryScreen";
import { MetricStrip } from "./components/MetricStrip";
import { OverviewScreen } from "./components/OverviewScreen";
import { QualityReportsScreen } from "./components/QualityReportsScreen";
import { Sidebar, type NavSection } from "./components/Sidebar";
import { TestRunnerScreen } from "./components/TestRunnerScreen";
import { TopBar } from "./components/TopBar";
import { useWorkspace } from "./hooks/useWorkspace";
import { api } from "./services/api";
import { SEVERITY_STYLES } from "./utils/severity";

type WorkspaceTab = "workspace" | "activity" | "findings" | "dependencies";

export function App() {
  const {
    projects,
    activeProject,
    filesData,
    selectedFilePath,
    openTabs,
    closeTab,
    sourceFile,
    findings,
    summary,
    selectedFinding,
    backendStatus,
    aiStatus,
    aiAnalysis,
    selectedAiFinding,
    generatedTests,
    issueMode,
    setIssueMode,
    runnerStatus,
    testRuns,
    activeTestRun,
    selectTestRun,
    debugAnalysis,
    fixVerification,
    learningPatterns,
    learningStats,
    qualityReport,
    isLoadingReport,
    refreshQualityReport,
    isImporting,
    isAnalyzing,
    isAiAnalyzing,
    isGeneratingTests,
    isRunningTests,
    isDebugging,
    isVerifyingFix,
    isLoadingFile,
    error,
    setError,
    loadProjectWorkspace,
    openFile,
    handleLoadDemo,
    handleUploadZip,
    handleImportGitHub,
    handleRunAnalysis,
    handleRunAiAnalysis,
    handleGenerateTests,
    handleRunTestsInSandbox,
    handleDebugTestRun,
    handleVerifyFixInSandbox,
    handleLearningFeedback,
    handleSelectFinding,
    handleSelectAiFinding,
  } = useWorkspace();

  const [activeSection, setActiveSection] = useState<NavSection>("workspace");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("workspace");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [runTestsModalOpen, setRunTestsModalOpen] = useState(false);
  const [aiConsentOpen, setAiConsentOpen] = useState(false);

  const exportReport = (format: "markdown" | "json") => {
    if (activeProject) {
      window.open(api.getReportExportUrl(activeProject.id, format), "_blank", "noopener");
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#FFF1E8] text-[#2A1A14]">
      <TopBar
        projects={projects}
        activeProject={activeProject}
        backendStatus={backendStatus}
        aiStatus={aiStatus}
        runnerStatus={runnerStatus}
        isImporting={isImporting}
        isAnalyzing={isAnalyzing}
        isAiAnalyzing={isAiAnalyzing}
        isGeneratingTests={isGeneratingTests}
        isRunningTests={isRunningTests}
        isDebugging={isDebugging}
        isVerifyingFix={isVerifyingFix}
        onSelectProject={(p) => {
          void loadProjectWorkspace(p);
          if (activeSection === "overview") setActiveSection("workspace");
        }}
        onOpenImportModal={() => setImportModalOpen(true)}
        onRunStaticAnalysis={() => void handleRunAnalysis()}
        onRunAiAnalysis={() => setAiConsentOpen(true)}
      />

      {error && (
        <div className="no-print flex shrink-0 items-center justify-between border-b border-[#FCA5A5] bg-[#FEE2E2] px-4 py-2 text-xs text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-0.5 hover:bg-[#FCA5A5]/40"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeSection={activeSection}
          collapsed={sidebarCollapsed}
          onSelectSection={setActiveSection}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          backendStatus={backendStatus}
          aiStatus={aiStatus}
          runnerStatus={runnerStatus}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {activeSection !== "overview" && (
            <MetricStrip
              summary={summary}
              findings={findings}
              aiAnalysis={aiAnalysis}
              activeTestRun={activeTestRun}
              fixVerification={fixVerification}
              learningStats={learningStats}
            />
          )}

          {activeSection === "overview" && (
            <OverviewScreen
              projects={projects}
              activeProject={activeProject}
              backendStatus={backendStatus}
              aiStatus={aiStatus}
              runnerStatus={runnerStatus}
              isImporting={isImporting}
              onLoadDemo={async () => {
                await handleLoadDemo();
                setActiveSection("workspace");
              }}
              onOpenImportModal={() => setImportModalOpen(true)}
              onSelectProject={(p) => {
                void loadProjectWorkspace(p);
                setActiveSection("workspace");
              }}
            />
          )}

          {activeSection === "workspace" && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Code Workspace Sub-tabs */}
              <div className="no-print flex shrink-0 items-center justify-between border-b border-[#F0DDD1] bg-[#FFF8F3] px-3 py-1.5">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: "workspace", label: "Workspace" },
                      { id: "activity", label: "Analysis Activity" },
                      {
                        id: "findings",
                        label: `Findings (${findings.length + (aiAnalysis?.findings.length ?? 0)})`,
                      },
                      {
                        id: "dependencies",
                        label: `Dependencies (${summary?.dependencies.length ?? 0})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorkspaceTab(tab.id)}
                      className={`rounded-[6px] px-3 py-1 text-xs font-medium transition-colors ${
                        workspaceTab === tab.id
                          ? "bg-[#FBE2D0] font-semibold text-[#9A4A2A]"
                          : "text-[#756159] hover:bg-[#FCE8DB] hover:text-[#2A1A14]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {activeProject && (
                  <span className="hidden text-[11px] text-[#756159] sm:inline">
                    {filesData?.python_files ?? 0} Python files · {summary?.measured_metrics.code_lines ?? 0}{" "}
                    code lines
                  </span>
                )}
              </div>

              {workspaceTab === "workspace" && (
                <>
                  <div className="flex min-h-0 flex-1 overflow-hidden">
                    <FileExplorerPanel
                      tree={filesData?.tree ?? []}
                      totalFiles={filesData?.total_files ?? 0}
                      pythonFiles={filesData?.python_files ?? 0}
                      selectedFilePath={selectedFilePath}
                      findings={findings}
                      dependencies={summary?.dependencies ?? []}
                      onSelectFile={(path) => {
                        if (activeProject) void openFile(activeProject.id, path);
                      }}
                    />

                    <CodeViewerPanel
                      activeProject={activeProject}
                      sourceFile={sourceFile}
                      openTabs={openTabs}
                      findings={findings}
                      aiFindings={aiAnalysis?.findings ?? []}
                      selectedFinding={selectedFinding}
                      selectedAiFinding={selectedAiFinding}
                      isLoadingFile={isLoadingFile}
                      onSelectTab={(path) => {
                        if (activeProject) void openFile(activeProject.id, path);
                      }}
                      onCloseTab={closeTab}
                      onLoadDemo={() => void handleLoadDemo()}
                      onOpenImportModal={() => setImportModalOpen(true)}
                      onSelectFinding={(f) => void handleSelectFinding(f)}
                    />

                    <IssuesPanel
                      issueMode={issueMode}
                      onChangeIssueMode={setIssueMode}
                      findings={findings}
                      severityCounts={summary?.severity_counts ?? {}}
                      selectedFinding={selectedFinding}
                      hasAnalyzed={summary?.status === "completed"}
                      onSelectFinding={(f) => void handleSelectFinding(f)}
                      aiAnalysis={aiAnalysis}
                      selectedAiFinding={selectedAiFinding}
                      onSelectAiFinding={(f) => void handleSelectAiFinding(f)}
                      isGeneratingTests={isGeneratingTests}
                      onGenerateTestsForFile={(fp) => void handleGenerateTests(fp)}
                      onViewDiffInVerifier={() => setActiveSection("fix_verification")}
                      onVerifyFixInVerifier={() => setActiveSection("fix_verification")}
                    />
                  </div>

                  <BottomPanel
                    summary={summary}
                    generatedTests={generatedTests}
                    selectedFilePath={selectedFilePath}
                    isGeneratingTests={isGeneratingTests}
                    hasActiveProject={Boolean(activeProject)}
                    onGenerateTests={(target) => void handleGenerateTests(target)}
                    runnerStatus={runnerStatus}
                    testRuns={testRuns}
                    activeTestRun={activeTestRun}
                    onSelectTestRun={(run) => void selectTestRun(run)}
                    onOpenRunTestsModal={() => setRunTestsModalOpen(true)}
                    debugAnalysis={debugAnalysis}
                    isDebugging={isDebugging}
                    onDebugTestRun={(runId, consent) => void handleDebugTestRun(runId, consent)}
                    fixVerification={fixVerification}
                    qualityReport={qualityReport}
                    onOpenQualityReports={() => setActiveSection("quality_reports")}
                    onOpenFixVerification={() => setActiveSection("fix_verification")}
                    onExportReport={exportReport}
                  />
                </>
              )}

              {workspaceTab === "activity" && (
                <AnalysisActivityPanel
                  project={activeProject}
                  summary={summary}
                  aiAnalysis={aiAnalysis}
                  generatedTests={generatedTests}
                  activeTestRun={activeTestRun}
                  debugAnalysis={debugAnalysis}
                  fixVerification={fixVerification}
                  learningPatterns={learningPatterns}
                  qualityReport={qualityReport}
                  isAnalyzing={isAnalyzing}
                  isAiAnalyzing={isAiAnalyzing}
                  isGeneratingTests={isGeneratingTests}
                  isRunningTests={isRunningTests}
                  isDebugging={isDebugging}
                  isVerifyingFix={isVerifyingFix}
                />
              )}

              {workspaceTab === "findings" && (
                <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
                  <div className="mx-auto max-w-5xl space-y-5 text-xs">
                    <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#2A1A14]">
                        <BrainCircuit className="h-4 w-4 text-[#BF5428]" />
                        AI Findings ({aiAnalysis?.findings.length ?? 0})
                      </div>
                      <p className="mt-0.5 text-[#756159]">
                        Kept separate from static findings to avoid double-counting overlapping defects.
                      </p>
                      <div className="mt-3 divide-y divide-[#F0DDD1]">
                        {(aiAnalysis?.findings ?? []).map((af) => (
                          <button
                            key={af.id}
                            type="button"
                            onClick={() => {
                              void handleSelectAiFinding(af);
                              setWorkspaceTab("workspace");
                            }}
                            className="flex w-full items-center justify-between gap-3 py-2 text-left hover:bg-[#FCE8DB] px-2 rounded"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[#2A1A14]">{af.title}</span>
                              <div className="font-mono text-[11px] text-[#756159]">
                                {af.file_path}:{af.line_number} · {af.issue_type}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                                SEVERITY_STYLES[af.severity].badge
                              }`}
                            >
                              {af.severity}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-4 shadow-card">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#2A1A14]">
                        <ShieldAlert className="h-4 w-4 text-[#BF5428]" />
                        Static Analysis Findings ({findings.length})
                      </div>
                      <div className="mt-3 divide-y divide-[#F0DDD1]">
                        {findings.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              void handleSelectFinding(f);
                              setWorkspaceTab("workspace");
                            }}
                            className="flex w-full items-center justify-between gap-3 py-2 text-left hover:bg-[#FCE8DB] px-2 rounded"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[#2A1A14]">{f.title}</span>
                              <div className="font-mono text-[11px] text-[#756159]">
                                {f.file_path}:{f.line_number} · {f.detected_by} ({f.rule_id})
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                                SEVERITY_STYLES[f.severity].badge
                              }`}
                            >
                              {f.severity}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {workspaceTab === "dependencies" && (
                <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFF1E8] p-6">
                  <div className="mx-auto max-w-4xl rounded-[8px] border border-[#F0DDD1] bg-[#FFF8F3] p-5 shadow-card text-xs">
                    <div className="flex items-center gap-2 border-b border-[#F0DDD1] pb-3 text-sm font-semibold text-[#2A1A14]">
                      <Package className="h-4 w-4 text-[#BF5428]" />
                      Parsed Dependencies ({summary?.dependencies.length ?? 0})
                    </div>
                    {!summary || summary.dependencies.length === 0 ? (
                      <p className="mt-4 text-[#756159]">
                        Run Static Scan or open a parsed project to inspect internal, external,
                        declared, and stdlib dependencies.
                      </p>
                    ) : (
                      <table className="mt-3 w-full text-left">
                        <thead className="border-b border-[#F0DDD1] text-[#756159]">
                          <tr>
                            <th className="py-2 pr-3">Name</th>
                            <th className="py-2 pr-3">Category</th>
                            <th className="py-2 pr-3">Source</th>
                            <th className="py-2">Spec</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0DDD1]">
                          {summary.dependencies.map((dep, i) => (
                            <tr key={`${dep.name}-${dep.source}-${i}`}>
                              <td className="py-1.5 pr-3 font-mono font-semibold text-[#2A1A14]">
                                {dep.name}
                              </td>
                              <td className="py-1.5 pr-3 uppercase text-[10.5px] font-semibold text-[#9A4A2A]">
                                {dep.category}
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-[#756159]">{dep.source}</td>
                              <td className="py-1.5 font-mono text-[#756159]">
                                {dep.spec ?? "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeSection === "ai_analysis" && (
            <AIAnalysisScreen
              project={activeProject}
              aiStatus={aiStatus}
              aiAnalysis={aiAnalysis}
              isAiAnalyzing={isAiAnalyzing}
              onRequestAiAnalysis={() => setAiConsentOpen(true)}
              onInspectFindingInCode={(f) => {
                void handleSelectAiFinding(f);
                setActiveSection("workspace");
                setWorkspaceTab("workspace");
              }}
            />
          )}

          {activeSection === "test_runner" && (
            <TestRunnerScreen
              project={activeProject}
              summary={summary}
              generatedTests={generatedTests}
              runnerStatus={runnerStatus}
              testRuns={testRuns}
              activeTestRun={activeTestRun}
              isGeneratingTests={isGeneratingTests}
              isRunningTests={isRunningTests}
              isDebugging={isDebugging}
              debugAnalysis={debugAnalysis}
              onGenerateTests={(target) => void handleGenerateTests(target)}
              onOpenExecutionModal={() => setRunTestsModalOpen(true)}
              onSelectTestRun={(run) => void selectTestRun(run)}
              onDebugTestRun={(runId, consent) => void handleDebugTestRun(runId, consent)}
              onNavigateFixVerification={() => setActiveSection("fix_verification")}
            />
          )}

          {activeSection === "fix_verification" && (
            <FixVerificationScreen
              project={activeProject}
              debugAnalysis={debugAnalysis}
              fixVerification={fixVerification}
              isVerifyingFix={isVerifyingFix}
              onVerifyFix={(proposal, approval) =>
                void handleVerifyFixInSandbox(proposal, approval)
              }
            />
          )}

          {activeSection === "learning_memory" && (
            <LearningMemoryScreen
              learningPatterns={learningPatterns}
              learningStats={learningStats}
              onSubmitFeedback={(id, fb) => void handleLearningFeedback(id, fb)}
            />
          )}

          {activeSection === "quality_reports" && (
            <QualityReportsScreen
              project={activeProject}
              qualityReport={qualityReport}
              isLoadingReport={isLoadingReport}
              onRefreshReport={() => {
                if (activeProject) void refreshQualityReport(activeProject.id);
              }}
              onExportReport={exportReport}
            />
          )}
        </div>
      </div>

      <ImportModal
        open={importModalOpen}
        isImporting={isImporting}
        onClose={() => setImportModalOpen(false)}
        onUploadZip={async (file) => {
          const ok = await handleUploadZip(file);
          if (ok) {
            setActiveSection("workspace");
            setWorkspaceTab("workspace");
          }
          return ok;
        }}
        onImportGitHub={async (url) => {
          const ok = await handleImportGitHub(url);
          if (ok) {
            setActiveSection("workspace");
            setWorkspaceTab("workspace");
          }
          return ok;
        }}
        onLoadDemo={async () => {
          await handleLoadDemo();
          setActiveSection("workspace");
          setWorkspaceTab("workspace");
        }}
      />

      <ExecutionPermissionModal
        open={runTestsModalOpen}
        project={activeProject}
        generatedTests={generatedTests}
        runnerStatus={runnerStatus}
        isRunningTests={isRunningTests}
        onClose={() => setRunTestsModalOpen(false)}
        onConfirmRun={handleRunTestsInSandbox}
      />

      <AiConsentModal
        open={aiConsentOpen}
        project={activeProject}
        aiStatus={aiStatus}
        isAiAnalyzing={isAiAnalyzing}
        onClose={() => setAiConsentOpen(false)}
        onConfirm={handleRunAiAnalysis}
      />
    </div>
  );
}

export default App;
