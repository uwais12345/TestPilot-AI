import type {
  AIAnalysisRunResponse,
  AIStatusResponse,
  AnalysisSummary,
  AnalyzeRunResponse,
  FindingsListResponse,
  GeneratedTestsListResponse,
  Project,
  ProjectFilesResponse,
  SourceFileResponse,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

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
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export const api = {
  health: () => requestJson<{ status: string; service: string; phase: string }>("/api/health"),

  aiStatus: () => requestJson<AIStatusResponse>("/api/ai/status"),

  listProjects: () => requestJson<Project[]>("/api/projects"),

  loadDemoProject: () =>
    requestJson<Project>("/api/projects/demo", {
      method: "POST",
    }),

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

  runAiAnalysis: (projectId: string) =>
    requestJson<AIAnalysisRunResponse>(`/api/projects/${encodeURIComponent(projectId)}/ai-analyze`, {
      method: "POST",
    }),

  getAiFindings: (projectId: string) =>
    requestJson<AIAnalysisRunResponse>(`/api/projects/${encodeURIComponent(projectId)}/ai-findings`),

  generateTests: (projectId: string, targetFile?: string | null) =>
    requestJson<GeneratedTestsListResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/tests/generate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetFile ? { target_file: targetFile } : {}),
      }
    ),

  listGeneratedTests: (projectId: string) =>
    requestJson<GeneratedTestsListResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/tests`
    ),
};
