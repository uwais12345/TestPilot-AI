import { useEffect, useState } from "react";
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  FolderTree,
  Package,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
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
import { PipelineModal } from "./components/PipelineModal";
import { QualityReportsScreen } from "./components/QualityReportsScreen";
import { Sidebar, type NavSection } from "./components/Sidebar";
import { TestRunnerScreen } from "./components/TestRunnerScreen";
import { TopBar } from "./components/TopBar";
import { useViewport } from "./hooks/useViewport";
import { useWorkspace } from "./hooks/useWorkspace";
import { api } from "./services/api";
import { SEVERITY_STYLES } from "./utils/severity";

type WorkspaceTab = "workspace" | "activity" | "findings" | "dependencies";
type MobileWorkspacePane = "code" | "files" | "inspector" | "console";

function readStoredSize(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.min(max, Math.max(min, parsed));
    }
  } catch {
    // Ignore storage unavailability
  }
  return fallback;
}

export function App() {
  const { isMobile, isTablet, isDesktop } = useViewport();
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
    isLoadingWorkspace,
    isLoadingReport,
    refreshQualityReport,
    refreshInitialData,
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
    successMessage,
    setSuccessMessage,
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

  const [activeSection, setActiveSection] = useState<NavSection>("overview");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("workspace");
  const [mobileWorkspacePane, setMobileWorkspacePane] = useState<MobileWorkspacePane>("code");
  const [tabletDrawer, setTabletDrawer] = useState<"none" | "files" | "inspector">("none");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [runTestsModalOpen, setRunTestsModalOpen] = useState(false);
  const [aiConsentOpen, setAiConsentOpen] = useState(false);
  const [pipelineModalOpen, setPipelineModalOpen] = useState(false);
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);

  // Resizable & persisted IDE workspace panel sizes (Desktop)
  const [explorerWidth, setExplorerWidth] = useState(() =>
    readStoredSize("tp.layout.explorerWidth", 240, 170, 380)
  );
  const [inspectorWidth, setInspectorWidth] = useState(() =>
    readStoredSize("tp.layout.inspectorWidth", 340, 260, 480)
  );
  const [bottomHeight, setBottomHeight] = useState(() =>
    readStoredSize("tp.layout.bottomHeight", 240, 140, 420)
  );

  // Keep user on onboarding / overview when no active project is selected (except global learning memory)
  useEffect(() => {
    if (!activeProject && activeSection !== "overview" && activeSection !== "learning_memory") {
      setActiveSection("overview");
    }
  }, [activeProject, activeSection]);

  // Collapse sidebar cleanly when moving to tablet widths
  useEffect(() => {
    if (isTablet) {
      setSidebarCollapsed(true);
    }
  }, [isTablet]);

  // Auto-dismiss transient success feedback after 5 seconds
  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [successMessage, setSuccessMessage]);

  useEffect(() => {
    try {
      window.localStorage.setItem("tp.layout.explorerWidth", String(explorerWidth));
      window.localStorage.setItem("tp.layout.inspectorWidth", String(inspectorWidth));
      window.localStorage.setItem("tp.layout.bottomHeight", String(bottomHeight));
    } catch {
      // Ignore storage unavailability
    }
  }, [explorerWidth, inspectorWidth, bottomHeight]);

  const startHorizontalDrag = (
    initialSize: number,
    min: number,
    max: number,
    direction: 1 | -1,
    setter: (next: number) => void
  ) => {
    return (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const onMove = (ev: MouseEvent) => {
        const delta = (ev.clientX - startX) * direction;
        setter(Math.min(max, Math.max(min, initialSize + delta)));
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    };
  };

  const startVerticalDrag = (initialHeight: number) => {
    return (e: React.MouseEvent) => {
      e.preventDefault();
      const startY = e.clientY;
      const onMove = (ev: MouseEvent) => {
        const delta = startY - ev.clientY;
        setBottomHeight(Math.min(420, Math.max(140, initialHeight + delta)));
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    };
  };

  const exportReport = (format: "markdown" | "json") => {
    if (activeProject) {
      window.open(api.getReportExportUrl(activeProject.id, format), "_blank", "noopener");
    }
  };

  const totalFindingsCount = findings.length + (aiAnalysis?.findings.length ?? 0);

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#FAF8F5] text-[#242424]">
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
        isPipelineRunning={isPipelineRunning}
        onToggleMobileNav={() => setMobileNavOpen((v) => !v)}
        onSelectProject={(p) => {
          void loadProjectWorkspace(p);
          if (activeSection === "overview") setActiveSection("workspace");
        }}
        onOpenImportModal={() => setImportModalOpen(true)}
        onRunCompleteAnalysis={() => setPipelineModalOpen(true)}
        onRunStaticAnalysis={() => void handleRunAnalysis()}
        onRunAiAnalysis={() => setAiConsentOpen(true)}
      />

      {backendStatus === "unavailable" && (
        <div
          role="alert"
          className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs text-[#B42318]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Backend API is unreachable. Start FastAPI on port 8000 and retry connecting.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void refreshInitialData()}
            className="flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#FECACA] bg-[#FFFFFF] px-3 py-1 font-semibold text-[#B42318] hover:bg-[#FEF2F2]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Connection
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="no-print flex shrink-0 items-center justify-between gap-2 border-b border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs text-[#B42318]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded p-1 hover:bg-[#FECACA]/40"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="no-print flex shrink-0 items-center justify-between gap-2 border-b border-[#C7DEC7] bg-[#F0F9F2] px-4 py-2 text-xs text-[#237A45]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="break-words">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded p-1 hover:bg-[#C7DEC7]/40"
            aria-label="Dismiss status message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeSection={activeSection}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileNavOpen}
          hasActiveProject={Boolean(activeProject)}
          onSelectSection={(sec) => {
            setActiveSection(sec);
            setMobileNavOpen(false);
          }}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          onCloseMobile={() => setMobileNavOpen(false)}
          backendStatus={backendStatus}
          aiStatus={aiStatus}
          runnerStatus={runnerStatus}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {activeProject && activeSection !== "overview" && (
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
              filesData={filesData}
              summary={summary}
              findings={findings}
              aiAnalysis={aiAnalysis}
              generatedTests={generatedTests}
              activeTestRun={activeTestRun}
              fixVerification={fixVerification}
              learningStats={learningStats}
              isLoadingWorkspace={isLoadingWorkspace}
              isImporting={isImporting}
              backendUnavailable={backendStatus === "unavailable"}
              onLoadDemo={async () => {
                await handleLoadDemo();
                setActiveSection("workspace");
                setWorkspaceTab("workspace");
              }}
              onOpenImportModal={() => setImportModalOpen(true)}
              onSelectProject={(p) => {
                void loadProjectWorkspace(p);
                setActiveSection("workspace");
                setWorkspaceTab("workspace");
              }}
              onRunCompleteAnalysis={() => setPipelineModalOpen(true)}
              onNavigateWorkspace={() => setActiveSection("workspace")}
              onNavigateTestRunner={() => setActiveSection("test_runner")}
              onNavigateFixVerification={() => setActiveSection("fix_verification")}
              onNavigateLearning={() => setActiveSection("learning_memory")}
              onNavigateReports={() => setActiveSection("quality_reports")}
            />
          )}

          {activeSection === "workspace" && !activeProject && (
            <div className="flex flex-1 flex-col items-center justify-center bg-[#FAF8F5] p-6 text-center">
              <div className="max-w-md rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-6 shadow-card">
                <h2 className="text-base font-semibold text-[#242424]">No Project Loaded</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#686868]">
                  Import a Python ZIP archive, clone a public GitHub repository, or load the built-in Buggy Store demo project to inspect code and findings.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => setImportModalOpen(true)}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#A34E2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8D4023]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import Project
                  </button>
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => void handleLoadDemo()}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#242424] hover:bg-[#F4F1ED]"
                  >
                    <Play className="h-3.5 w-3.5 text-[#A34E2C]" />
                    Load Demo
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSection === "workspace" && activeProject && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Top Workspace Tab Strip + Tablet/Mobile Context Switchers */}
              <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E4DED7] bg-[#FFFFFF] px-3 py-1.5">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: "workspace", label: "Workspace" },
                      { id: "activity", label: "Analysis Activity" },
                      { id: "findings", label: `Findings (${totalFindingsCount})` },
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
                      className={`shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
                        workspaceTab === tab.id
                          ? "bg-[#F4F1ED] font-semibold text-[#A34E2C]"
                          : "text-[#686868] hover:bg-[#FAF8F5] hover:text-[#242424]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {workspaceTab === "workspace" && isTablet && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setTabletDrawer((d) => (d === "files" ? "none" : "files"))
                      }
                      className={`flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                        tabletDrawer === "files"
                          ? "border-[#A34E2C] bg-[#FAF8F5] text-[#A34E2C]"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#242424]"
                      }`}
                    >
                      <FolderTree className="h-3.5 w-3.5" />
                      Files
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTabletDrawer((d) => (d === "inspector" ? "none" : "inspector"))
                      }
                      className={`flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                        tabletDrawer === "inspector"
                          ? "border-[#A34E2C] bg-[#FAF8F5] text-[#A34E2C]"
                          : "border-[#E4DED7] bg-[#FFFFFF] text-[#242424]"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Inspector ({totalFindingsCount})
                    </button>
                  </div>
                )}

                {isDesktop && (
                  <span className="text-[11px] text-[#686868]">
                    {filesData?.python_files ?? 0} Python files ·{" "}
                    {summary?.measured_metrics.code_lines ?? 0} code lines
                  </span>
                )}
              </div>

              {/* Mobile Single-Column Sub-Pane Switcher */}
              {workspaceTab === "workspace" && isMobile && (
                <div className="no-print grid shrink-0 grid-cols-4 border-b border-[#E4DED7] bg-[#FAF8F5] p-1 gap-1 text-[11px] font-medium">
                  {(
                    [
                      { id: "code", label: "Code" },
                      { id: "files", label: "Files" },
                      { id: "inspector", label: `Issues (${totalFindingsCount})` },
                      { id: "console", label: "Tests & Cov" },
                    ] as const
                  ).map((pane) => (
                    <button
                      key={pane.id}
                      type="button"
                      onClick={() => setMobileWorkspacePane(pane.id)}
                      className={`min-h-[38px] rounded-[6px] px-1.5 py-1 truncate transition-colors ${
                        mobileWorkspacePane === pane.id
                          ? "bg-[#A34E2C] text-white font-semibold"
                          : "bg-[#FFFFFF] text-[#686868] border border-[#E4DED7]"
                      }`}
                    >
                      {pane.label}
                    </button>
                  ))}
                </div>
              )}

              {/* DESKTOP IDE LAYOUT */}
              {workspaceTab === "workspace" && isDesktop && (
                <>
                  <div className="flex min-h-0 flex-1 overflow-hidden">
                    <FileExplorerPanel
                      width={explorerWidth}
                      tree={filesData?.tree ?? []}
                      totalFiles={filesData?.total_files ?? 0}
                      pythonFiles={filesData?.python_files ?? 0}
                      selectedFilePath={selectedFilePath}
                      findings={findings}
                      dependencies={summary?.dependencies ?? []}
                      onSelectFile={(path) => void openFile(activeProject.id, path)}
                    />

                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label="Resize file explorer"
                      onMouseDown={startHorizontalDrag(explorerWidth, 170, 380, 1, setExplorerWidth)}
                      className="w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-[#A34E2C]/40"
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
                      onSelectTab={(path) => void openFile(activeProject.id, path)}
                      onCloseTab={closeTab}
                      onLoadDemo={() => void handleLoadDemo()}
                      onOpenImportModal={() => setImportModalOpen(true)}
                      onSelectFinding={(f) => void handleSelectFinding(f)}
                    />

                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label="Resize findings inspector"
                      onMouseDown={startHorizontalDrag(inspectorWidth, 260, 480, -1, setInspectorWidth)}
                      className="w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-[#A34E2C]/40"
                    />

                    <IssuesPanel
                      width={inspectorWidth}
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

                  <div
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label="Resize bottom console"
                    onMouseDown={startVerticalDrag(bottomHeight)}
                    className="no-print h-1 shrink-0 cursor-row-resize bg-transparent transition-colors hover:bg-[#A34E2C]/40"
                  />

                  <BottomPanel
                    height={bottomHeight}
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

              {/* TABLET ADAPTIVE LAYOUT (CodeViewer + Slide-over Explorer/Inspector Drawers + Bottom Console) */}
              {workspaceTab === "workspace" && isTablet && (
                <>
                  <div className="relative flex min-h-0 flex-1 overflow-hidden">
                    <CodeViewerPanel
                      activeProject={activeProject}
                      sourceFile={sourceFile}
                      openTabs={openTabs}
                      findings={findings}
                      aiFindings={aiAnalysis?.findings ?? []}
                      selectedFinding={selectedFinding}
                      selectedAiFinding={selectedAiFinding}
                      isLoadingFile={isLoadingFile}
                      onSelectTab={(path) => void openFile(activeProject.id, path)}
                      onCloseTab={closeTab}
                      onLoadDemo={() => void handleLoadDemo()}
                      onOpenImportModal={() => setImportModalOpen(true)}
                      onSelectFinding={(f) => {
                        void handleSelectFinding(f);
                        setTabletDrawer("inspector");
                      }}
                    />

                    {tabletDrawer === "files" && (
                      <div className="absolute inset-y-0 left-0 z-30 flex w-72 border-r border-[#E4DED7] bg-[#F4F1ED] shadow-modal">
                        <FileExplorerPanel
                          fullWidth
                          tree={filesData?.tree ?? []}
                          totalFiles={filesData?.total_files ?? 0}
                          pythonFiles={filesData?.python_files ?? 0}
                          selectedFilePath={selectedFilePath}
                          findings={findings}
                          dependencies={summary?.dependencies ?? []}
                          onSelectFile={(path) => {
                            void openFile(activeProject.id, path);
                            setTabletDrawer("none");
                          }}
                        />
                      </div>
                    )}

                    {tabletDrawer === "inspector" && (
                      <div className="absolute inset-y-0 right-0 z-30 flex w-80 border-l border-[#E4DED7] bg-[#FFFFFF] shadow-modal">
                        <IssuesPanel
                          fullWidth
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
                    )}
                  </div>

                  <BottomPanel
                    height={bottomHeight}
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

              {/* MOBILE SINGLE-COLUMN LAYOUT */}
              {workspaceTab === "workspace" && isMobile && (
                <div className="flex min-h-0 flex-1 overflow-hidden">
                  {mobileWorkspacePane === "code" && (
                    <CodeViewerPanel
                      activeProject={activeProject}
                      sourceFile={sourceFile}
                      openTabs={openTabs}
                      findings={findings}
                      aiFindings={aiAnalysis?.findings ?? []}
                      selectedFinding={selectedFinding}
                      selectedAiFinding={selectedAiFinding}
                      isLoadingFile={isLoadingFile}
                      onSelectTab={(path) => void openFile(activeProject.id, path)}
                      onCloseTab={closeTab}
                      onLoadDemo={() => void handleLoadDemo()}
                      onOpenImportModal={() => setImportModalOpen(true)}
                      onSelectFinding={(f) => {
                        void handleSelectFinding(f);
                        setMobileWorkspacePane("inspector");
                      }}
                    />
                  )}
                  {mobileWorkspacePane === "files" && (
                    <FileExplorerPanel
                      fullWidth
                      tree={filesData?.tree ?? []}
                      totalFiles={filesData?.total_files ?? 0}
                      pythonFiles={filesData?.python_files ?? 0}
                      selectedFilePath={selectedFilePath}
                      findings={findings}
                      dependencies={summary?.dependencies ?? []}
                      onSelectFile={(path) => {
                        void openFile(activeProject.id, path);
                        setMobileWorkspacePane("code");
                      }}
                    />
                  )}
                  {mobileWorkspacePane === "inspector" && (
                    <IssuesPanel
                      fullWidth
                      issueMode={issueMode}
                      onChangeIssueMode={setIssueMode}
                      findings={findings}
                      severityCounts={summary?.severity_counts ?? {}}
                      selectedFinding={selectedFinding}
                      hasAnalyzed={summary?.status === "completed"}
                      onSelectFinding={(f) => {
                        void handleSelectFinding(f);
                        setMobileWorkspacePane("code");
                      }}
                      aiAnalysis={aiAnalysis}
                      selectedAiFinding={selectedAiFinding}
                      onSelectAiFinding={(f) => {
                        void handleSelectAiFinding(f);
                        setMobileWorkspacePane("code");
                      }}
                      isGeneratingTests={isGeneratingTests}
                      onGenerateTestsForFile={(fp) => void handleGenerateTests(fp)}
                      onViewDiffInVerifier={() => setActiveSection("fix_verification")}
                      onVerifyFixInVerifier={() => setActiveSection("fix_verification")}
                    />
                  )}
                  {mobileWorkspacePane === "console" && (
                    <BottomPanel
                      fullHeight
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
                  )}
                </div>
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
                <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6">
                  <div className="mx-auto max-w-5xl space-y-5 text-xs">
                    <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#242424]">
                        <BrainCircuit className="h-4 w-4 text-[#A34E2C]" />
                        AI Hypotheses &amp; Findings ({aiAnalysis?.findings.length ?? 0})
                      </div>
                      <p className="mt-0.5 text-[#686868]">
                        Displayed separately from static findings to avoid double-counting.
                      </p>
                      <div className="mt-3 divide-y divide-[#E4DED7]">
                        {(aiAnalysis?.findings ?? []).length === 0 ? (
                          <p className="py-3 text-[#686868]">No AI findings recorded yet.</p>
                        ) : (
                          (aiAnalysis?.findings ?? []).map((af) => (
                            <button
                              key={af.id}
                              type="button"
                              onClick={() => {
                                void handleSelectAiFinding(af);
                                setWorkspaceTab("workspace");
                                setMobileWorkspacePane("code");
                              }}
                              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded px-2 py-2 text-left hover:bg-[#FAF8F5]"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[#242424]">{af.title}</span>
                                <div className="truncate font-mono text-[11px] text-[#686868]">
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
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 shadow-card">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#242424]">
                        <ShieldAlert className="h-4 w-4 text-[#A34E2C]" />
                        Static Analysis Findings ({findings.length})
                      </div>
                      <div className="mt-3 divide-y divide-[#E4DED7]">
                        {findings.length === 0 ? (
                          <p className="py-3 text-[#686868]">No static findings recorded yet.</p>
                        ) : (
                          findings.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                void handleSelectFinding(f);
                                setWorkspaceTab("workspace");
                                setMobileWorkspacePane("code");
                              }}
                              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded px-2 py-2 text-left hover:bg-[#FAF8F5]"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[#242424]">{f.title}</span>
                                <div className="truncate font-mono text-[11px] text-[#686868]">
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
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {workspaceTab === "dependencies" && (
                <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAF8F5] p-4 sm:p-6">
                  <div className="mx-auto max-w-4xl rounded-[8px] border border-[#E4DED7] bg-[#FFFFFF] p-4 sm:p-5 shadow-card text-xs">
                    <div className="flex items-center gap-2 border-b border-[#E4DED7] pb-3 text-sm font-semibold text-[#242424]">
                      <Package className="h-4 w-4 text-[#A34E2C]" />
                      Parsed Dependencies ({summary?.dependencies.length ?? 0})
                    </div>
                    {!summary || summary.dependencies.length === 0 ? (
                      <p className="mt-4 text-[#686868]">
                        Run Static Scan or Complete Analysis to inspect dependencies.
                      </p>
                    ) : (
                      <>
                        <div className="mt-3 space-y-2 md:hidden">
                          {summary.dependencies.map((dep, i) => (
                            <div
                              key={`${dep.name}-${dep.source}-${i}`}
                              className="rounded-[6px] border border-[#E4DED7] bg-[#FAF8F5] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-[#242424]">
                                  {dep.name}
                                </span>
                                <span className="text-[10px] font-semibold uppercase text-[#A34E2C]">
                                  {dep.category}
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[11px] text-[#686868]">
                                Source: {dep.source} {dep.spec ? `· Spec: ${dep.spec}` : ""}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="hidden overflow-x-auto md:block">
                          <table className="mt-3 w-full text-left">
                            <thead className="border-b border-[#E4DED7] text-[#686868]">
                              <tr>
                                <th className="py-2 pr-3">Name</th>
                                <th className="py-2 pr-3">Category</th>
                                <th className="py-2 pr-3">Source</th>
                                <th className="py-2">Spec</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E4DED7]">
                              {summary.dependencies.map((dep, i) => (
                                <tr key={`${dep.name}-${dep.source}-${i}`}>
                                  <td className="py-1.5 pr-3 font-mono font-semibold text-[#242424]">
                                    {dep.name}
                                  </td>
                                  <td className="py-1.5 pr-3 text-[10.5px] font-semibold uppercase text-[#A34E2C]">
                                    {dep.category}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono text-[#686868]">{dep.source}</td>
                                  <td className="py-1.5 font-mono text-[#686868]">
                                    {dep.spec ?? "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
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
                setMobileWorkspacePane("code");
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
              onDebugTestRun={(runId, consent, testResultId) =>
                void handleDebugTestRun(runId, consent, testResultId)
              }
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

      <PipelineModal
        open={pipelineModalOpen}
        project={activeProject}
        aiStatus={aiStatus}
        runnerStatus={runnerStatus}
        hasExistingStatic={summary?.status === "completed"}
        hasExistingAi={aiAnalysis?.status === "completed"}
        hasExistingTests={generatedTests.length > 0}
        onClose={() => setPipelineModalOpen(false)}
        onSyncProject={loadProjectWorkspace}
        onRunningChange={setIsPipelineRunning}
      />
    </div>
  );
}

export default App;
