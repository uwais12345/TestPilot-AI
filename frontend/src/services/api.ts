import type {
  AIAnalysisRunResponse,
  AIStatusResponse,
  AnalysisSummary,
  AnalyzeRunResponse,
  ConsolidatedQualityReport,
  DebugAnalysisResponse,
  FindingsListResponse,
  FixVerificationResponse,
  GeneratedTestsListResponse,
  LearningPattern,
  LearningStats,
  Project,
  ProjectFilesResponse,
  RunnerStatusResponse,
  SourceFileResponse,
  TestRunResponse,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export class ApiRateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = "ApiRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * Deduplicate repeated retry clauses (e.g. backend "... Please wait ~15s and retry. Wait ~15s and retry.")
 * into a single concise user-facing waiting notice.
 */
function formatRateLimitMessage(rawDetail: string, retryHeader: string | null): string {
  const headerSecs = retryHeader ? Math.max(1, Math.round(Number(retryHeader) || 0)) : 0;
  const match = rawDetail.match(/~?(\d+)\s*s/i);
  const secs = match ? Number(match[1]) : headerSecs;
  const cleaned = rawDetail
    .replace(/(?:please\s+)?wait\s*~?\d+\s*s\s*(?:before\s+retrying|and\s+retry(?:ing)?|and\s+try\s+again)\.?\s*/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const base = cleaned || "Groq rate limit reached.";
  const waitSentence = secs > 0 ? `Please retry in ~${secs}s.` : "Please wait a moment and retry.";
  return base.endsWith(".") ? `${base} ${waitSentence}` : `${base}. ${waitSentence}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload?.detail) {
        detail = payload.detail;
      }
    } catch {
      // Ignore non-JSON error body
    }
    if (response.status === 429) {
      const retryAfter = response.headers.get("Retry-After");
      const match = detail.match(/~?(\d+)\s*s/i);
      const secs = match ? Number(match[1]) : Math.max(1, Math.round(Number(retryAfter) || 15));
      throw new ApiRateLimitError(formatRateLimitMessage(detail, retryAfter), secs);
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export const api = {
  health: () => requestJson<{ status: string; service: string; phase: string }>("/api/health"),

  aiStatus: () => requestJson<AIStatusResponse>("/api/ai/status"),

  runnerStatus: () => requestJson<RunnerStatusResponse>("/api/runner/status"),

  listProjects: () => requestJson<Project[]>("/api/projects"),

  loadDemoProject: (reuseExisting = true) =>
    requestJson<Project>(`/api/projects/demo?reuse_existing=${reuseExisting ? "true" : "false"}`, {
      method: "POST",
    }),

  renameProject: (projectId: string, name: string) =>
    requestJson<Project>(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }),

  deleteProject: (projectId: string) =>
    requestJson<{ deleted: boolean; project_id: string }>(
      `/api/projects/${encodeURIComponent(projectId)}`,
      {
        method: "DELETE",
      }
    ),

  importGitHubRepo: (repoUrl: string) =>
    requestJson<Project>("/api/projects/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo_url: repoUrl }),
    }),

  uploadProjectZip: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return requestJson<Project>("/api/projects/upload", {
      method: "POST",
      body: form,
    });
  },

  getProjectFiles: (projectId: string) =>
    requestJson<ProjectFilesResponse>(`/api/projects/${encodeURIComponent(projectId)}/files`),

  getSourceFile: (projectId: string, relativePath: string) =>
    requestJson<SourceFileResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/source?path=${encodeURIComponent(relativePath)}`
    ),

  analyzeProject: (projectId: string) =>
    requestJson<AnalyzeRunResponse>(`/api/projects/${encodeURIComponent(projectId)}/analyze`, {
      method: "POST",
    }),

  getFindings: (projectId: string) =>
    requestJson<FindingsListResponse>(`/api/projects/${encodeURIComponent(projectId)}/findings`),

  getSummary: (projectId: string) =>
    requestJson<AnalysisSummary>(`/api/projects/${encodeURIComponent(projectId)}/summary`),

  runAiAnalysis: (projectId: string, sourceSharingConsent: boolean) =>
    requestJson<AIAnalysisRunResponse>(`/api/projects/${encodeURIComponent(projectId)}/ai-analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_sharing_consent: sourceSharingConsent }),
    }),

  getAiFindings: (projectId: string) =>
    requestJson<AIAnalysisRunResponse>(`/api/projects/${encodeURIComponent(projectId)}/ai-findings`),

  generateTests: (
    projectId: string,
    targetFile?: string | null,
    sourceSharingConsent = false
  ) =>
    requestJson<GeneratedTestsListResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/tests/generate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          targetFile
            ? { target_file: targetFile, source_sharing_consent: sourceSharingConsent }
            : { source_sharing_consent: sourceSharingConsent }
        ),
      }
    ),

  listGeneratedTests: (projectId: string) =>
    requestJson<GeneratedTestsListResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/tests`
    ),

  runTestsInSandbox: (
    projectId: string,
    selectedTestIds: string[],
    includeExistingTests: boolean,
    permissionGranted: boolean
  ) =>
    requestJson<TestRunResponse>(`/api/projects/${encodeURIComponent(projectId)}/tests/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        selected_test_ids: selectedTestIds,
        include_existing_tests: includeExistingTests,
        permission_granted: permissionGranted,
      }),
    }),

  listTestRuns: (projectId: string) =>
    requestJson<TestRunResponse[]>(`/api/projects/${encodeURIComponent(projectId)}/test-runs`),

  getTestRun: (runId: string) =>
    requestJson<TestRunResponse>(`/api/test-runs/${encodeURIComponent(runId)}`),

  debugTestRun: (runId: string, sourceSharingConsent: boolean, testResultId?: string | null) =>
    requestJson<DebugAnalysisResponse>(`/api/test-runs/${encodeURIComponent(runId)}/debug`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source_sharing_consent: sourceSharingConsent,
        test_result_id: testResultId ?? null,
      }),
    }),

  getDebugAnalysis: (runId: string) =>
    requestJson<DebugAnalysisResponse | null>(`/api/test-runs/${encodeURIComponent(runId)}/debug`),

  verifyFixInSandbox: (
    projectId: string,
    payload: {
      approval_granted: boolean;
      baseline_run_id: string;
      target_file: string;
      original_snippet: string;
      replacement_snippet: string;
      finding_id?: string | null;
      bug_category?: string;
      root_cause?: string | null;
      correction_strategy?: string | null;
      save_to_learning_memory?: boolean;
    }
  ) =>
    requestJson<FixVerificationResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/verify-fix`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  listFixVerifications: (projectId: string) =>
    requestJson<FixVerificationResponse[]>(
      `/api/projects/${encodeURIComponent(projectId)}/fix-verifications`
    ),

  listLearningPatterns: () => requestJson<LearningPattern[]>("/api/learning/patterns"),

  getLearningStats: (projectId?: string) =>
    requestJson<LearningStats>(
      projectId
        ? `/api/learning/stats?project_id=${encodeURIComponent(projectId)}`
        : "/api/learning/stats"
    ),

  submitLearningFeedback: (patternId: string, feedback: "accepted" | "rejected") =>
    requestJson<LearningPattern>(
      `/api/learning/${encodeURIComponent(patternId)}/feedback`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback }),
      }
    ),

  getQualityReport: (projectId: string) =>
    requestJson<ConsolidatedQualityReport>(
      `/api/projects/${encodeURIComponent(projectId)}/report`
    ),

  getReportExportUrl: (projectId: string, format: "markdown" | "json") =>
    `${API_BASE}/api/projects/${encodeURIComponent(projectId)}/report/export?format=${format}`,
};
