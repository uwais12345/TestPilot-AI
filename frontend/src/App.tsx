import { useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { BottomPanel } from "./components/BottomPanel";
import { CodeViewerPanel } from "./components/CodeViewerPanel";
import { FileExplorerPanel } from "./components/FileExplorerPanel";
import { ImportModal } from "./components/ImportModal";
import { IssuesPanel } from "./components/IssuesPanel";
import { TopBar } from "./components/TopBar";
import { useWorkspace } from "./hooks/useWorkspace";

export function App() {
  const {
    projects,
    activeProject,
    filesData,
    selectedFilePath,
    sourceFile,
    findings,
    summary,
    selectedFinding,
    aiStatus,
    aiAnalysis,
    selectedAiFinding,
    generatedTests,
    issueMode,
    setIssueMode,
    isImporting,
    isAnalyzing,
    isAiAnalyzing,
    isGeneratingTests,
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
    handleSelectFinding,
    handleSelectAiFinding,
  } = useWorkspace();

  const [importModalOpen, setImportModalOpen] = useState(false);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-charcoal-950 text-slate-200">
      <TopBar
        projects={projects}
        activeProject={activeProject}
        aiStatus={aiStatus}
        isImporting={isImporting}
        isAnalyzing={isAnalyzing}
        isAiAnalyzing={isAiAnalyzing}
        isGeneratingTests={isGeneratingTests}
        onSelectProject={(p) => void loadProjectWorkspace(p)}
        onOpenImportModal={() => setImportModalOpen(true)}
        onLoadDemo={() => void handleLoadDemo()}
        onRunAnalysis={() => void handleRunAnalysis()}
        onRunAiAnalysis={() => void handleRunAiAnalysis()}
        onGenerateTests={() => void handleGenerateTests(null)}
      />

      {error && (
        <div className="flex shrink-0 items-center justify-between border-b border-rose-500/40 bg-rose-500/15 px-4 py-1.5 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-0.5 text-rose-300 hover:bg-rose-500/20"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <FileExplorerPanel
          tree={filesData?.tree ?? []}
          totalFiles={filesData?.total_files ?? 0}
          pythonFiles={filesData?.python_files ?? 0}
          selectedFilePath={selectedFilePath}
          findings={findings}
          dependencies={summary?.dependencies ?? []}
          onSelectFile={(path) => {
            if (activeProject) {
              void openFile(activeProject.id, path);
            }
          }}
        />

        <CodeViewerPanel
          activeProject={activeProject}
          sourceFile={sourceFile}
          findings={findings}
          aiFindings={aiAnalysis?.findings ?? []}
          selectedFinding={selectedFinding}
          selectedAiFinding={selectedAiFinding}
          isLoadingFile={isLoadingFile}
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
        />
      </div>

      <BottomPanel
        summary={summary}
        generatedTests={generatedTests}
        selectedFilePath={selectedFilePath}
        isGeneratingTests={isGeneratingTests}
        hasActiveProject={Boolean(activeProject)}
        onGenerateTests={(target) => void handleGenerateTests(target)}
      />

      <ImportModal
        open={importModalOpen}
        isImporting={isImporting}
        onClose={() => setImportModalOpen(false)}
        onUploadZip={handleUploadZip}
        onImportGitHub={handleImportGitHub}
        onLoadDemo={handleLoadDemo}
      />
    </div>
  );
}

export default App;
