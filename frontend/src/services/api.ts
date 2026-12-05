import type {
  AnalysisParams,
  AnalysisResults,
  AnalysisStatusResponse,
  Health,
  ModelStatus,
  Verification,
  Video,
} from "@/types/api";

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");

export const apiUrl = (path: string) => `${BASE_URL}${path}`;

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "request_failed") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    // Immutable resources (results, model info) may use the HTTP cache; live status must not.
    cache: /\/timeline$|\/model\/status$/.test(path) ? "default" : "no-store",
    ...init,
    headers: { Accept: "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code = "request_failed";
    try {
      const payload = await response.json();
      if (payload?.error?.message) message = payload.error.message;
      if (payload?.error?.code) code = payload.error.code;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, response.status, code);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  health: () => request<Health>("/api/health"),

  modelStatus: () => request<ModelStatus>("/api/model/status"),

  listVideos: (limit = 20) => request<{ items: Video[]; total: number }>(`/api/videos?limit=${limit}`),

  uploadVideo: (file: File, onProgress?: (percent: number) => void) =>
    new Promise<Video>((resolve, reject) => {
      const form = new FormData();
      form.append("file", file);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", apiUrl("/api/videos/upload"));
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) onProgress((event.loaded / event.total) * 100);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText) as Video);
          return;
        }
        try {
          const payload = JSON.parse(xhr.responseText);
          reject(new ApiError(payload?.error?.message ?? "Upload failed", xhr.status, payload?.error?.code));
        } catch {
          reject(new ApiError(`Upload failed (${xhr.status})`, xhr.status));
        }
      };
      xhr.onerror = () => reject(new ApiError("Network error while uploading", 0));
      xhr.send(form);
    }),

  startAnalysis: (videoId: string, params: AnalysisParams) =>
    request<AnalysisStatusResponse>(`/api/videos/${videoId}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    }),

  listAnalyses: (limit = 20) =>
    request<{ items: AnalysisStatusResponse[]; total: number }>(`/api/analyses?limit=${limit}`),

  analysis: (analysisId: string) => request<AnalysisStatusResponse>(`/api/analyses/${analysisId}`),

  results: (analysisId: string) => request<AnalysisResults>(`/api/analyses/${analysisId}/results`),

  verify: (analysisId: string, text: string) =>
    request<Verification>(`/api/analyses/${analysisId}/verification`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }),

  clearVerification: (analysisId: string) =>
    request<void>(`/api/analyses/${analysisId}/verification`, { method: "DELETE" }),

  video: (videoId: string) => request<Video>(`/api/videos/${videoId}`),

  streamUrl: (videoId: string) => apiUrl(`/api/videos/${videoId}/file`),

  thumbnailUrl: (analysisId: string, index: number) =>
    apiUrl(`/api/analyses/${analysisId}/frames/${index}.jpg`),

  exportUrl: (analysisId: string, format: "json" | "csv" | "pdf") =>
    apiUrl(`/api/analyses/${analysisId}/export?format=${format}`),
};
