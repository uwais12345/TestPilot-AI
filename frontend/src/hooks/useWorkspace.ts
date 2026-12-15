import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import type {
  AIAnalysisRunResponse,
  AIFinding,
  AIStatusResponse,
  AnalysisSummary,
  ConsolidatedQualityReport,
  DebugAnalysisResponse,
  DebugProposal,
  FileTreeNode,
  Finding,
  FixVerificationResponse,
  GeneratedTest,
  LearningPattern,
  LearningStats,
  Project,
  ProjectFilesResponse,
  RunnerStatusResponse,
  SourceFileResponse,
  TestRunResponse,
} from "../types/api";

function findFirstPythonFile(nodes: FileTreeNode[]): string | null {
  for (const node of nodes) {
    if (node.type === "file" && node.extension === ".py") {
      return node.path;
    }
    if (node.type === "directory") {
      const found = findFirstPythonFile(node.children);
      if (found) return found;
    }
  }
  for (const node of nodes) {
    if (node.type === "file") return node.path;
  }
  return null;
}

export function useWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [filesData, setFilesData] = useState<ProjectFilesResponse | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [sourceFile, setSourceFile] = useState<SourceFileResponse | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [summary, setSummary] = useState<AnalysisSummary | null>(null);
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);

  // Phase 2 state
  const [aiStatus, setAiStatus] = useState<AIStatusResponse | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisRunResponse | null>(null);
  const [selectedAiFinding, setSelectedAiFinding] = useState<AIFinding | null>(null);
  const [generatedTests, setGeneratedTests] = useState<GeneratedTest[]>([]);
  const [issueMode, setIssueMode] = useState<"static" | "ai">("static");

  // Phase 3 state
  const [backendStatus, setBackendStatus] = useState<"checking" | "connected" | "unavailable">("checking");
  const [runnerStatus, setRunnerStatus] = useState<RunnerStatusResponse | null>(null);
  const [testRuns, setTestRuns] = useState<TestRunResponse[]>([]);
  const [activeTestRun, setActiveTestRun] = useState<TestRunResponse | null>(null);
  const [debugAnalysis, setDebugAnalysis] = useState<DebugAnalysisResponse | null>(null);
  const [fixVerification, setFixVerification] = useState<FixVerificationResponse | null>(null);
  const [learningPatterns, setLearningPatterns] = useState<LearningPattern[]>([]);
  const [learningStats, setLearningStats] = useState<LearningStats | null>(null);
  const [qualityReport, setQualityReport] = useState<ConsolidatedQualityReport | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);

  const [isImporting, setIsImporting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
  const [isGeneratingTests, setIsGeneratingTests] = useState(false);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [isDebugging, setIsDebugging] = useState(false);
  const [isVerifyingFix, setIsVerifyingFix] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Synchronous in-flight locks prevent duplicate requests from rapid clicks
  const inFlightLocks = useRef<Set<string>>(new Set());

  const refreshLearning = useCallback(async () => {
    try {
      const [patterns, stats] = await Promise.all([
        api.listLearningPatterns(),
        api.getLearningStats(),
      ]);
      setLearningPatterns(patterns);
      setLearningStats(stats);
    } catch {
      // Non-fatal
    }
  }, []);

  const openFile = useCallback(async (projectId: string, filePath: string) => {
    setIsLoadingFile(true);
    setSelectedFilePath(filePath);
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
    try {
      const data = await api.getSourceFile(projectId, filePath);
      setSourceFile(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load source file.");
    } finally {
      setIsLoadingFile(false);
    }
  }, []);

  const closeTab = useCallback(
    (filePath: string) => {
      setOpenTabs((prev) => {
        const remaining = prev.filter((p) => p !== filePath);
        if (selectedFilePath === filePath && activeProject) {
          const next = remaining[remaining.length - 1] ?? null;
          if (next) {
            void openFile(activeProject.id, next);
          } else {
            setSelectedFilePath(null);
            setSourceFile(null);
          }
        }
        return remaining;
      });
    },
    [activeProject, openFile, selectedFilePath]
  );

  const selectTestRun = useCallback(async (run: TestRunResponse) => {
    setActiveTestRun(run);
    setFixVerification(null);
    try {
      const dbg = await api.getDebugAnalysis(run.id);
      setDebugAnalysis(dbg);
    } catch {
      setDebugAnalysis(null);
    }
  }, []);

  const refreshQualityReport = useCallback(async (projectId: string) => {
    setIsLoadingReport(true);
    try {
      const rep = await api.getQualityReport(projectId);
      setQualityReport(rep);
    } catch {
      // Non-fatal
    } finally {
      setIsLoadingReport(false);
    }
  }, []);

  const loadProjectWorkspace = useCallback(
    async (project: Project) => {
      setActiveProject(project);
      setSelectedFinding(null);
      setSelectedAiFinding(null);
      setSourceFile(null);
      setSelectedFilePath(null);
      setOpenTabs([]);
      setDebugAnalysis(null);
      setFixVerification(null);
      setError(null);

      try {
        const [treeResp, findingsResp, summaryResp, aiResp, testsResp, runsResp] =
          await Promise.all([
            api.getProjectFiles(project.id),
            api.getFindings(project.id),
            api.getSummary(project.id),
            api.getAiFindings(project.id),
            api.listGeneratedTests(project.id),
            api.listTestRuns(project.id),
          ]);
        setFilesData(treeResp);
        setFindings(findingsResp.findings);
        setSummary(summaryResp);
        setAiAnalysis(aiResp);
        setGeneratedTests(testsResp.tests);
        setTestRuns(runsResp);
        if (runsResp.length > 0) {
          await selectTestRun(runsResp[0]);
        } else {
          setActiveTestRun(null);
        }
        await refreshQualityReport(project.id);

        const defaultFile = findFirstPythonFile(treeResp.tree);
        if (defaultFile) {
          await openFile(project.id, defaultFile);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load project workspace.");
      }
    },
    [openFile, refreshQualityReport, selectTestRun]
  );

  const refreshInitialData = useCallback(async () => {
    setBackendStatus("checking");
    try {
      const [, list, groqStatus, dockerStatus] = await Promise.all([
        api.health(),
        api.listProjects(),
        api.aiStatus(),
        api.runnerStatus(),
      ]);
      setBackendStatus("connected");
      setProjects(list);
      setAiStatus(groqStatus);
      setRunnerStatus(dockerStatus);
      await refreshLearning();
    } catch {
      setBackendStatus("unavailable");
    }
  }, [refreshLearning]);

  useEffect(() => {
    void refreshInitialData();
  }, [refreshInitialData]);

  const handleLoadDemo = useCallback(async () => {
    setIsImporting(true);
    setError(null);
    try {
      const project = await api.loadDemoProject();
      setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
      await loadProjectWorkspace(project);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo project.");
    } finally {
      setIsImporting(false);
    }
  }, [loadProjectWorkspace]);

  const handleUploadZip = useCallback(
    async (file: File) => {
      setIsImporting(true);
      setError(null);
      try {
        const project = await api.uploadProjectZip(file);
        setProjects((prev) => [project, ...prev]);
        await loadProjectWorkspace(project);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "ZIP upload failed.");
        return false;
      } finally {
        setIsImporting(false);
      }
    },
    [loadProjectWorkspace]
  );

  const handleImportGitHub = useCallback(
    async (repoUrl: string) => {
      setIsImporting(true);
      setError(null);
      try {
        const project = await api.importGitHubRepo(repoUrl);
        setProjects((prev) => [project, ...prev]);
        await loadProjectWorkspace(project);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "GitHub import failed.");
        return false;
      } finally {
        setIsImporting(false);
      }
    },
    [loadProjectWorkspace]
  );

  const handleRunAnalysis = useCallback(async () => {
    if (!activeProject || inFlightLocks.current.has("static")) return;
    inFlightLocks.current.add("static");
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await api.analyzeProject(activeProject.id);
      setFindings(result.findings);
      setSummary(result.summary);
      setIssueMode("static");
      setActiveProject((prev) => (prev ? { ...prev, status: "analyzed" } : prev));
      setProjects((prev) =>
        prev.map((p) => (p.id === activeProject.id ? { ...p, status: "analyzed" } : p))
      );
      if (result.findings.length > 0) {
        const first = result.findings[0];
        setSelectedFinding(first);
        setSelectedAiFinding(null);
        await openFile(activeProject.id, first.file_path);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Static analysis failed.");
      try {
        const failedSummary = await api.getSummary(activeProject.id);
        setSummary(failedSummary);
      } catch {
        // Ignore
      }
    } finally {
      inFlightLocks.current.delete("static");
      setIsAnalyzing(false);
    }
  }, [activeProject, openFile]);

  const handleRunAiAnalysis = useCallback(async () => {
    if (!activeProject || inFlightLocks.current.has("ai")) return;
    inFlightLocks.current.add("ai");
    setIsAiAnalyzing(true);
    setError(null);
    try {
      const result = await api.runAiAnalysis(activeProject.id);
      setAiAnalysis(result);
      setIssueMode("ai");
      await refreshLearning();
      if (result.findings.length > 0) {
        const first = result.findings[0];
        setSelectedAiFinding(first);
        setSelectedFinding(null);
        await openFile(activeProject.id, first.file_path);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Groq AI analysis failed.");
    } finally {
      inFlightLocks.current.delete("ai");
      setIsAiAnalyzing(false);
    }
  }, [activeProject, openFile, refreshLearning]);

  const handleGenerateTests = useCallback(
    async (targetFile?: string | null) => {
      if (!activeProject || inFlightLocks.current.has("gentests")) return;
      inFlightLocks.current.add("gentests");
      setIsGeneratingTests(true);
      setError(null);
      try {
        await api.generateTests(activeProject.id, targetFile);
        const listResp = await api.listGeneratedTests(activeProject.id);
        setGeneratedTests(listResp.tests);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Pytest generation failed.");
      } finally {
        inFlightLocks.current.delete("gentests");
        setIsGeneratingTests(false);
      }
    },
    [activeProject]
  );

  const handleRunTestsInSandbox = useCallback(
    async (selectedTestIds: string[], includeExistingTests: boolean, permissionGranted: boolean) => {
      if (!activeProject) return false;
      setIsRunningTests(true);
      setError(null);
      setFixVerification(null);
      setDebugAnalysis(null);
      try {
        const run = await api.runTestsInSandbox(
          activeProject.id,
          selectedTestIds,
          includeExistingTests,
          permissionGranted
        );
        setTestRuns((prev) => [run, ...prev]);
        setActiveTestRun(run);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Docker test execution failed.");
        return false;
      } finally {
        setIsRunningTests(false);
      }
    },
    [activeProject]
  );

  const handleDebugTestRun = useCallback(
    async (runId: string, sourceSharingConsent: boolean) => {
      if (inFlightLocks.current.has("debug")) return;
      inFlightLocks.current.add("debug");
      setIsDebugging(true);
      setError(null);
      try {
        const res = await api.debugTestRun(runId, sourceSharingConsent);
        setDebugAnalysis(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "AI failure debugging failed.");
      } finally {
        inFlightLocks.current.delete("debug");
        setIsDebugging(false);
      }
    },
    []
  );

  const handleVerifyFixInSandbox = useCallback(
    async (proposal: DebugProposal, approvalGranted: boolean) => {
      if (!activeProject || !activeTestRun || inFlightLocks.current.has("verify")) return;
      inFlightLocks.current.add("verify");
      setIsVerifyingFix(true);
      setError(null);
      try {
        const res = await api.verifyFixInSandbox(activeProject.id, {
          approval_granted: approvalGranted,
          baseline_run_id: activeTestRun.id,
          target_file: proposal.target_file,
          original_snippet: proposal.original_snippet,
          replacement_snippet: proposal.replacement_snippet,
          bug_category: "Logic Bug",
          root_cause: proposal.root_cause,
          correction_strategy: proposal.correction_strategy,
          save_to_learning_memory: true,
        });
        setFixVerification(res);
        const runs = await api.listTestRuns(activeProject.id);
        setTestRuns(runs);
        await refreshLearning();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sandbox fix verification failed.");
      } finally {
        inFlightLocks.current.delete("verify");
        setIsVerifyingFix(false);
      }
    },
    [activeProject, activeTestRun, refreshLearning]
  );

  const handleLearningFeedback = useCallback(
    async (patternId: string, feedback: "accepted" | "rejected") => {
      setError(null);
      try {
        await api.submitLearningFeedback(patternId, feedback);
        await refreshLearning();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update learning feedback.");
      }
    },
    [refreshLearning]
  );

  const handleSelectFinding = useCallback(
    async (finding: Finding) => {
      setSelectedFinding(finding);
      setSelectedAiFinding(null);
      setIssueMode("static");
      if (activeProject && selectedFilePath !== finding.file_path) {
        await openFile(activeProject.id, finding.file_path);
      }
    },
    [activeProject, openFile, selectedFilePath]
  );

  const handleSelectAiFinding = useCallback(
    async (finding: AIFinding) => {
      setSelectedAiFinding(finding);
      setSelectedFinding(null);
      setIssueMode("ai");
      if (activeProject && selectedFilePath !== finding.file_path) {
        await openFile(activeProject.id, finding.file_path);
      }
    },
    [activeProject, openFile, selectedFilePath]
  );

  return {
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
  };
}
