import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiRateLimitError } from "../services/api";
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

  const [aiStatus, setAiStatus] = useState<AIStatusResponse | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisRunResponse | null>(null);
  const [selectedAiFinding, setSelectedAiFinding] = useState<AIFinding | null>(null);
  const [generatedTests, setGeneratedTests] = useState<GeneratedTest[]>([]);
  const [issueMode, setIssueMode] = useState<"static" | "ai">("static");

  const [backendStatus, setBackendStatus] = useState<"checking" | "connected" | "unavailable">(
    "checking"
  );
  const [runnerStatus, setRunnerStatus] = useState<RunnerStatusResponse | null>(null);
  const [testRuns, setTestRuns] = useState<TestRunResponse[]>([]);
  const [activeTestRun, setActiveTestRun] = useState<TestRunResponse | null>(null);
  const [debugAnalysis, setDebugAnalysis] = useState<DebugAnalysisResponse | null>(null);
  const [fixVerification, setFixVerification] = useState<FixVerificationResponse | null>(null);
  const [learningPatterns, setLearningPatterns] = useState<LearningPattern[]>([]);
  const [learningStats, setLearningStats] = useState<LearningStats | null>(null);
  const [qualityReport, setQualityReport] = useState<ConsolidatedQualityReport | null>(null);

  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false);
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
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [aiRateLimitedUntil, setAiRateLimitedUntil] = useState<number | null>(null);

  const inFlightLocks = useRef<Set<string>>(new Set());
  const activeProjectIdRef = useRef<string | null>(null);
  const workspaceRequestSeqRef = useRef<number>(0);

  useEffect(() => {
    activeProjectIdRef.current = activeProject?.id ?? null;
  }, [activeProject]);

  useEffect(() => {
    if (!aiRateLimitedUntil) return;
    const ms = Math.max(0, aiRateLimitedUntil - Date.now());
    if (ms === 0) {
      setAiRateLimitedUntil(null);
      return;
    }
    const t = window.setTimeout(() => setAiRateLimitedUntil(null), ms);
    return () => window.clearTimeout(t);
  }, [aiRateLimitedUntil]);

  const handleRequestError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiRateLimitError) {
      setAiRateLimitedUntil(Date.now() + err.retryAfterSeconds * 1000);
    }
    setError(err instanceof Error ? err.message : fallback);
  }, []);

  const notifySuccess = useCallback((msg: string) => {
    setSuccessMessage(msg);
  }, []);

  useEffect(() => {
    if (!successMessage) return;
    const t = window.setTimeout(() => setSuccessMessage(null), 5000);
    return () => window.clearTimeout(t);
  }, [successMessage]);

  const refreshLearning = useCallback(async (projectId?: string) => {
    try {
      const targetId = projectId ?? activeProjectIdRef.current ?? undefined;
      const [patterns, stats] = await Promise.all([
        api.listLearningPatterns(),
        api.getLearningStats(targetId),
      ]);
      setLearningPatterns(patterns);
      setLearningStats(stats);
    } catch {
      // Non-fatal
    }
  }, []);

  const syncProjectsList = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
      setActiveProject((prev) => (prev ? list.find((p) => p.id === prev.id) ?? prev : null));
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
      if (activeProjectIdRef.current !== projectId) return;
      setSourceFile(data);
    } catch (err) {
      if (activeProjectIdRef.current !== projectId) return;
      setError(err instanceof Error ? err.message : "Failed to load source file.");
    } finally {
      if (activeProjectIdRef.current === projectId) {
        setIsLoadingFile(false);
      }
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
      if (activeProjectIdRef.current !== run.project_id) return;
      setDebugAnalysis(dbg);
    } catch {
      if (activeProjectIdRef.current !== run.project_id) return;
      setDebugAnalysis(null);
    }
  }, []);

  const refreshQualityReport = useCallback(async (projectId: string) => {
    setIsLoadingReport(true);
    try {
      const rep = await api.getQualityReport(projectId);
      if (activeProjectIdRef.current !== projectId) return;
      setQualityReport(rep);
    } catch {
      // Non-fatal
    } finally {
      if (activeProjectIdRef.current === projectId) {
        setIsLoadingReport(false);
      }
    }
  }, []);

  const loadProjectWorkspace = useCallback(
    async (project: Project) => {
      const reqSeq = ++workspaceRequestSeqRef.current;
      activeProjectIdRef.current = project.id;
      setActiveProject(project);
      setIsLoadingWorkspace(true);
      setFilesData(null);
      setFindings([]);
      setSummary(null);
      setAiAnalysis(null);
      setGeneratedTests([]);
      setTestRuns([]);
      setActiveTestRun(null);
      setQualityReport(null);
      setSelectedFinding(null);
      setSelectedAiFinding(null);
      setSourceFile(null);
      setSelectedFilePath(null);
      setOpenTabs([]);
      setDebugAnalysis(null);
      setFixVerification(null);
      setError(null);

      try {
        const [treeResp, findingsResp, summaryResp, aiResp, testsResp, runsResp, verificationsResp] =
          await Promise.all([
            api.getProjectFiles(project.id),
            api.getFindings(project.id),
            api.getSummary(project.id),
            api.getAiFindings(project.id),
            api.listGeneratedTests(project.id),
            api.listTestRuns(project.id),
            api.listFixVerifications(project.id).catch(() => []),
          ]);
        if (workspaceRequestSeqRef.current !== reqSeq || activeProjectIdRef.current !== project.id) {
          return;
        }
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
        if (activeProjectIdRef.current !== project.id) return;
        setFixVerification(verificationsResp[0] ?? null);
        await refreshLearning(project.id);
        await refreshQualityReport(project.id);
        if (workspaceRequestSeqRef.current !== reqSeq || activeProjectIdRef.current !== project.id) {
          return;
        }

        const defaultFile = findFirstPythonFile(treeResp.tree);
        if (defaultFile) {
          await openFile(project.id, defaultFile);
        }
      } catch (err) {
        if (workspaceRequestSeqRef.current === reqSeq && activeProjectIdRef.current === project.id) {
          setError(err instanceof Error ? err.message : "Failed to load project workspace.");
        }
      } finally {
        if (workspaceRequestSeqRef.current === reqSeq) {
          setIsLoadingWorkspace(false);
        }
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

  const handleLoadDemo = useCallback(
    async (options?: { forceNew?: boolean }) => {
      if (inFlightLocks.current.has("import")) return null;
      inFlightLocks.current.add("import");
      setIsImporting(true);
      setError(null);
      try {
        const reuseExisting = !(options?.forceNew ?? false);
        const alreadyExisted =
          reuseExisting && projects.some((p) => p.source_type === "demo");
        const project = await api.loadDemoProject(reuseExisting);
        await syncProjectsList();
        await loadProjectWorkspace(project);
        notifySuccess(
          alreadyExisted
            ? `Opened existing demo session "${project.name}".`
            : `Created isolated demo session "${project.name}".`
        );
        return project;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load demo project.");
        return null;
      } finally {
        inFlightLocks.current.delete("import");
        setIsImporting(false);
      }
    },
    [loadProjectWorkspace, notifySuccess, projects, syncProjectsList]
  );

  const handleRenameProject = useCallback(
    async (projectId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed || inFlightLocks.current.has(`rename-${projectId}`)) return false;
      inFlightLocks.current.add(`rename-${projectId}`);
      setError(null);
      try {
        const updated = await api.renameProject(projectId, trimmed);
        setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
        setActiveProject((prev) => (prev?.id === projectId ? updated : prev));
        notifySuccess(`Renamed project to "${updated.name}".`);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to rename project.");
        return false;
      } finally {
        inFlightLocks.current.delete(`rename-${projectId}`);
      }
    },
    [notifySuccess]
  );

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      if (inFlightLocks.current.has(`delete-${projectId}`)) return false;
      inFlightLocks.current.add(`delete-${projectId}`);
      setError(null);
      try {
        await api.deleteProject(projectId);
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
        if (activeProject?.id === projectId) {
          setActiveProject(null);
          setFilesData(null);
          setSelectedFilePath(null);
          setOpenTabs([]);
          setSourceFile(null);
          setFindings([]);
          setSummary(null);
          setSelectedFinding(null);
          setAiAnalysis(null);
          setSelectedAiFinding(null);
          setGeneratedTests([]);
          setTestRuns([]);
          setActiveTestRun(null);
          setDebugAnalysis(null);
          setFixVerification(null);
          setQualityReport(null);
        }
        notifySuccess("Project and its isolated workspace deleted.");
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete project.");
        return false;
      } finally {
        inFlightLocks.current.delete(`delete-${projectId}`);
      }
    },
    [activeProject, notifySuccess]
  );

  const handleUploadZip = useCallback(
    async (file: File) => {
      if (inFlightLocks.current.has("import")) return false;
      inFlightLocks.current.add("import");
      setIsImporting(true);
      setError(null);
      try {
        const project = await api.uploadProjectZip(file);
        setProjects((prev) => [project, ...prev]);
        await loadProjectWorkspace(project);
        notifySuccess(`Imported "${project.name}" from ZIP archive.`);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "ZIP upload failed.");
        return false;
      } finally {
        inFlightLocks.current.delete("import");
        setIsImporting(false);
      }
    },
    [loadProjectWorkspace, notifySuccess]
  );

  const handleImportGitHub = useCallback(
    async (repoUrl: string) => {
      if (inFlightLocks.current.has("import")) return false;
      inFlightLocks.current.add("import");
      setIsImporting(true);
      setError(null);
      try {
        const project = await api.importGitHubRepo(repoUrl);
        setProjects((prev) => [project, ...prev]);
        await loadProjectWorkspace(project);
        notifySuccess(`Cloned "${project.name}" from GitHub.`);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "GitHub import failed.");
        return false;
      } finally {
        inFlightLocks.current.delete("import");
        setIsImporting(false);
      }
    },
    [loadProjectWorkspace, notifySuccess]
  );

  const handleRunAnalysis = useCallback(async () => {
    if (!activeProject || inFlightLocks.current.has("static")) return;
    const targetProjectId = activeProject.id;
    inFlightLocks.current.add("static");
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await api.analyzeProject(targetProjectId);
      setProjects((prev) =>
        prev.map((p) => (p.id === targetProjectId ? { ...p, status: "analyzed" } : p))
      );
      await syncProjectsList();
      if (activeProjectIdRef.current !== targetProjectId) return;
      setFindings(result.findings);
      setSummary(result.summary);
      setIssueMode("static");
      setActiveProject((prev) => (prev && prev.id === targetProjectId ? { ...prev, status: "analyzed" } : prev));
      await refreshQualityReport(targetProjectId);
      if (result.findings.length > 0) {
        const first = result.findings[0];
        setSelectedFinding(first);
        setSelectedAiFinding(null);
        await openFile(targetProjectId, first.file_path);
      }
      notifySuccess(`Static scan finished with ${result.findings.length} finding(s).`);
    } catch (err) {
      if (activeProjectIdRef.current === targetProjectId) {
        setError(err instanceof Error ? err.message : "Static analysis failed.");
        try {
          const failedSummary = await api.getSummary(targetProjectId);
          if (activeProjectIdRef.current === targetProjectId) {
            setSummary(failedSummary);
          }
        } catch {
          // Preserve prior state
        }
      }
    } finally {
      inFlightLocks.current.delete("static");
      setIsAnalyzing(false);
    }
  }, [activeProject, notifySuccess, openFile, refreshQualityReport]);

  const handleRunAiAnalysis = useCallback(async (sourceSharingConsent = false) => {
    if (!activeProject || inFlightLocks.current.has("ai")) return;
    if (!sourceSharingConsent) {
      setError("Explicit source-sharing consent is required before sending code snippets to Groq AI.");
      return;
    }
    const targetProjectId = activeProject.id;
    inFlightLocks.current.add("ai");
    setIsAiAnalyzing(true);
    setError(null);
    try {
      const result = await api.runAiAnalysis(targetProjectId, sourceSharingConsent);
      setAiRateLimitedUntil(null);
      await refreshLearning();
      await syncProjectsList();
      if (activeProjectIdRef.current !== targetProjectId) return;
      setAiAnalysis(result);
      setIssueMode("ai");
      await refreshQualityReport(targetProjectId);
      if (result.findings.length > 0) {
        const first = result.findings[0];
        setSelectedAiFinding(first);
        setSelectedFinding(null);
        await openFile(targetProjectId, first.file_path);
      }
      notifySuccess(`AI analysis completed (${result.findings.length} findings).`);
    } catch (err) {
      if (activeProjectIdRef.current === targetProjectId) {
        handleRequestError(err, "Groq AI analysis failed.");
      }
    } finally {
      inFlightLocks.current.delete("ai");
      setIsAiAnalyzing(false);
    }
  }, [activeProject, handleRequestError, notifySuccess, openFile, refreshLearning, refreshQualityReport, syncProjectsList]);

  const handleGenerateTests = useCallback(
    async (targetFile?: string | null, sourceSharingConsent = false) => {
      if (!activeProject || inFlightLocks.current.has("gentests")) return;
      if (!sourceSharingConsent) {
        setError(
          "Explicit source-sharing consent is required before sending code snippets to Groq AI for test generation."
        );
        return;
      }
      const targetProjectId = activeProject.id;
      inFlightLocks.current.add("gentests");
      setIsGeneratingTests(true);
      setError(null);
      try {
        const created = await api.generateTests(
          targetProjectId,
          targetFile,
          sourceSharingConsent
        );
        setAiRateLimitedUntil(null);
        const listResp = await api.listGeneratedTests(targetProjectId);
        if (activeProjectIdRef.current !== targetProjectId) return;
        setGeneratedTests(listResp.tests);
        await refreshQualityReport(targetProjectId);
        notifySuccess(`Generated ${created.total_tests} Pytest suite(s).`);
      } catch (err) {
        if (activeProjectIdRef.current === targetProjectId) {
          handleRequestError(err, "Pytest generation failed.");
        }
      } finally {
        inFlightLocks.current.delete("gentests");
        setIsGeneratingTests(false);
      }
    },
    [activeProject, notifySuccess, refreshQualityReport]
  );

  const handleRunTestsInSandbox = useCallback(
    async (selectedTestIds: string[], includeExistingTests: boolean, permissionGranted: boolean) => {
      if (!activeProject || inFlightLocks.current.has("runtests")) return false;
      const targetProjectId = activeProject.id;
      inFlightLocks.current.add("runtests");
      setIsRunningTests(true);
      setError(null);
      setFixVerification(null);
      setDebugAnalysis(null);
      try {
        const run = await api.runTestsInSandbox(
          targetProjectId,
          selectedTestIds,
          includeExistingTests,
          permissionGranted
        );
        await syncProjectsList();
        if (activeProjectIdRef.current !== targetProjectId) return true;
        setTestRuns((prev) => [run, ...prev]);
        setActiveTestRun(run);
        await refreshQualityReport(targetProjectId);
        notifySuccess(`Docker run finished: ${run.passed}/${run.total_tests} passed.`);
        return true;
      } catch (err) {
        if (activeProjectIdRef.current === targetProjectId) {
          setError(err instanceof Error ? err.message : "Docker test execution failed.");
        }
        return false;
      } finally {
        inFlightLocks.current.delete("runtests");
        setIsRunningTests(false);
      }
    },
    [activeProject, notifySuccess, refreshQualityReport, syncProjectsList]
  );

  const handleDebugTestRun = useCallback(
    async (runId: string, sourceSharingConsent: boolean, testResultId?: string | null) => {
      if (inFlightLocks.current.has("debug")) return;
      inFlightLocks.current.add("debug");
      setIsDebugging(true);
      setError(null);
      try {
        const res = await api.debugTestRun(runId, sourceSharingConsent, testResultId);
        setAiRateLimitedUntil(null);
        setDebugAnalysis(res);
        await refreshLearning();
        notifySuccess(`Generated ${res.proposals.length} debugging fix proposal(s).`);
      } catch (err) {
        handleRequestError(err, "AI failure debugging failed.");
      } finally {
        inFlightLocks.current.delete("debug");
        setIsDebugging(false);
      }
    },
    [notifySuccess, refreshLearning]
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
          bug_category: proposal.category || "Logic Bug",
          root_cause: proposal.root_cause,
          correction_strategy: proposal.correction_strategy,
          save_to_learning_memory: true,
        });
        setFixVerification(res);
        const runs = await api.listTestRuns(activeProject.id);
        setTestRuns(runs);
        await refreshLearning();
        await refreshQualityReport(activeProject.id);
        await syncProjectsList();
        notifySuccess(`Sandbox verification: ${res.verification_status}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sandbox fix verification failed.");
      } finally {
        inFlightLocks.current.delete("verify");
        setIsVerifyingFix(false);
      }
    },
    [activeProject, activeTestRun, notifySuccess, refreshLearning, refreshQualityReport]
  );

  const handleLearningFeedback = useCallback(
    async (patternId: string, feedback: "accepted" | "rejected") => {
      if (inFlightLocks.current.has(`fb-${patternId}`)) return;
      inFlightLocks.current.add(`fb-${patternId}`);
      setError(null);
      try {
        await api.submitLearningFeedback(patternId, feedback);
        await refreshLearning();
        notifySuccess(`Marked learning pattern as ${feedback}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save pattern feedback.");
      } finally {
        inFlightLocks.current.delete(`fb-${patternId}`);
      }
    },
    [notifySuccess, refreshLearning]
  );

  const handleSelectFinding = useCallback(
    async (finding: Finding) => {
      setSelectedFinding(finding);
      setSelectedAiFinding(null);
      if (activeProject && finding.file_path !== selectedFilePath) {
        await openFile(activeProject.id, finding.file_path);
      }
    },
    [activeProject, openFile, selectedFilePath]
  );

  const handleSelectAiFinding = useCallback(
    async (finding: AIFinding) => {
      setSelectedAiFinding(finding);
      setSelectedFinding(null);
      if (activeProject && finding.file_path !== selectedFilePath) {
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
    aiRateLimitedUntil,
    successMessage,
    setSuccessMessage,
    loadProjectWorkspace,
    openFile,
    handleLoadDemo,
    handleRenameProject,
    handleDeleteProject,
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
    syncProjectsList,
  };
}
