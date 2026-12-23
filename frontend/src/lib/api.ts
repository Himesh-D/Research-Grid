import type {
  AgentId,
  AgentOutputResponse,
  AnalysisPlanConfig,
  ApiErrorEnvelope,
  DatasetPreviewResponse,
  HealthResponse,
  LiteratureScopeConfig,
  SessionDetail,
  SessionListResponse,
  SessionReportResponse,
  SessionStatisticsResponse,
  SessionStatus,
  StudyType,
  SyntheticDatasetConfig,
  VariableSelection,
} from "@/types/research";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8000/api/v1";

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    status = 0,
    code = "NETWORK_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const envelope = json as Partial<ApiErrorEnvelope> | null;
    if (envelope?.error?.message) {
      throw new ApiClientError(
        envelope.error.message,
        res.status,
        envelope.error.code || `HTTP_${res.status}`,
        envelope.error.details
      );
    }
    throw new ApiClientError(
      `Request failed with status ${res.status}.`,
      res.status,
      `HTTP_${res.status}`
    );
  }

  return json as T;
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  timeoutMs = 20000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
    return await parseResponse<T>(res);
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiClientError(
        "The request timed out while waiting for the research server.",
        0,
        "TIMEOUT"
      );
    }
    throw new ApiClientError(
      "Could not reach the research server. Please check that the service is running and try again.",
      0,
      "OFFLINE"
    );
  } finally {
    window.clearTimeout(timer);
  }
}

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const _getCache = new Map<string, CacheEntry>();
const _inFlight = new Map<string, Promise<unknown>>();

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    _getCache.clear();
    return;
  }
  for (const key of _getCache.keys()) {
    if (key.startsWith(prefix)) _getCache.delete(key);
  }
}

async function cachedGet<T>(
  path: string,
  ttlMs = 8000,
  timeoutMs = 20000
): Promise<T> {
  const now = Date.now();
  const hit = _getCache.get(path);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }
  const pending = _inFlight.get(path);
  if (pending) {
    return pending as Promise<T>;
  }
  const req = requestJson<T>(path, { method: "GET" }, timeoutMs)
    .then((data) => {
      _getCache.set(path, { data, expiresAt: Date.now() + ttlMs });
      return data;
    })
    .finally(() => {
      _inFlight.delete(path);
    });
  _inFlight.set(path, req);
  return req;
}

export interface DatasetUploadResponse {
  dataset_id: string;
  filename: string;
  size_bytes: number;
}

export interface ReferenceDocumentUploadResponse {
  document_id: string;
  filename: string;
  size_bytes: number;
}

export interface DatasetGenerateResponse {
  dataset_id: string;
  source_type: "SYNTHETIC";
}

export interface CreateSessionRequest {
  title: string;
  study_type: StudyType;
  research_question: string;
  domain: string;
  objectives: string[];
  user_context?: string | null;
  dataset_id?: string | null;
  selected_sheet?: string | null;
  reference_document_ids?: string[];
  variables?: {
    correlational_vars?: string[];
    outcome_var?: string | null;
    grouping_var?: string | null;
    predictor_vars?: string[];
    control_vars?: string[];
  } | null;
  literature_scope?: {
    keywords?: string[];
    year_from?: number | null;
    year_to?: number | null;
    excluded_sources?: string[];
  };
  analysis_plan?: {
    significance_level: number;
    tail_mode: AnalysisPlanConfig["tailMode"];
    missing_values: AnalysisPlanConfig["missingValues"];
    multiple_comparison: AnalysisPlanConfig["multipleComparison"];
  };
}

export interface CreateSessionResponse {
  session_id: string;
  status: SessionStatus;
}

export interface StartSessionResponse {
  session_id: string;
  status: SessionStatus;
}

export async function uploadTabularDataset(
  file: File,
  selectedSheet?: string | null
): Promise<DatasetUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (selectedSheet) {
    formData.append("sheet_name", selectedSheet);
  }

  return requestJson<DatasetUploadResponse>("/datasets/upload", {
    method: "POST",
    body: formData,
  });
}

export async function uploadReferenceDocument(
  file: File
): Promise<ReferenceDocumentUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  return requestJson<ReferenceDocumentUploadResponse>("/datasets/documents", {
    method: "POST",
    body: formData,
  });
}

export async function generateSyntheticDataset(
  config: SyntheticDatasetConfig
): Promise<DatasetGenerateResponse> {
  return requestJson<DatasetGenerateResponse>("/datasets/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      preset: config.preset,
      row_count: config.rowCount,
      noise_level: config.noiseLevel,
      random_seed: config.randomSeed,
    }),
  });
}

function buildUserContext(payload: CreateSessionRequest): string | null {
  const parts: string[] = [];
  if (payload.title?.trim()) parts.push(`Title: ${payload.title.trim()}`);
  if (payload.study_type) parts.push(`Study Type: ${payload.study_type}`);
  if (payload.domain?.trim()) parts.push(`Domain: ${payload.domain.trim()}`);
  if (payload.objectives?.length) {
    parts.push(`Objectives: ${payload.objectives.join("; ")}`);
  }
  if (payload.analysis_plan) {
    parts.push(
      `Analysis Plan: alpha=${payload.analysis_plan.significance_level}, tail=${payload.analysis_plan.tail_mode}, missing=${payload.analysis_plan.missing_values}, correction=${payload.analysis_plan.multiple_comparison}`
    );
  }
  if (payload.user_context?.trim()) {
    parts.push(`Additional Context: ${payload.user_context.trim()}`);
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

export async function createResearchSession(
  payload: CreateSessionRequest
): Promise<CreateSessionResponse> {
  const created = await requestJson<CreateSessionResponse>("/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      research_question: payload.research_question,
      user_context: buildUserContext(payload),
      dataset_id: payload.dataset_id ?? null,
    }),
  });
  clearApiCache("/sessions");
  return created;
}

export async function startResearchSession(
  sessionId: string
): Promise<StartSessionResponse> {
  const started = await requestJson<StartSessionResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/start`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }
  );
  clearApiCache("/sessions");
  return started;
}

export function serializeVariablesForApi(
  studyType: StudyType,
  variables: VariableSelection
): CreateSessionRequest["variables"] {
  if (studyType === "Correlational") {
    return {
      correlational_vars: variables.correlationalVars,
      control_vars: variables.controlVars,
    };
  }
  if (studyType === "Comparative") {
    return {
      outcome_var: variables.outcomeVar || null,
      grouping_var: variables.groupingVar || null,
      control_vars: variables.controlVars,
    };
  }
  if (studyType === "Predictive") {
    return {
      outcome_var: variables.outcomeVar || null,
      predictor_vars: variables.predictorVars,
      control_vars: variables.controlVars,
    };
  }
  return {
    control_vars: variables.controlVars,
  };
}

export function serializeLiteratureScopeForApi(
  scope: LiteratureScopeConfig
): CreateSessionRequest["literature_scope"] {
  const keywords = scope.keywords
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const excluded = scope.excludedSources
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const yearFrom = scope.yearFrom.trim()
    ? Number.parseInt(scope.yearFrom.trim(), 10)
    : null;
  const yearTo = scope.yearTo.trim()
    ? Number.parseInt(scope.yearTo.trim(), 10)
    : null;

  return {
    keywords,
    year_from: Number.isFinite(yearFrom) ? yearFrom : null,
    year_to: Number.isFinite(yearTo) ? yearTo : null,
    excluded_sources: excluded,
  };
}

export async function checkBackendHealth(): Promise<HealthResponse> {
  return cachedGet<HealthResponse>("/health", 10000, 5000);
}

export async function previewDataset(
  datasetId: string
): Promise<DatasetPreviewResponse> {
  return cachedGet<DatasetPreviewResponse>(
    `/datasets/${encodeURIComponent(datasetId)}/preview`,
    20000
  );
}

export async function listResearchSessions(params?: {
  limit?: number;
  offset?: number;
  status?: SessionStatus;
}): Promise<SessionListResponse> {
  const query = new URLSearchParams();
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.offset !== undefined) query.set("offset", String(params.offset));
  if (params?.status) query.set("status", params.status);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return cachedGet<SessionListResponse>(`/sessions${suffix}`, 8000);
}

export async function getResearchSession(
  sessionId: string
): Promise<SessionDetail> {
  return cachedGet<SessionDetail>(
    `/sessions/${encodeURIComponent(sessionId)}`,
    6000
  );
}

export async function getAgentOutput(
  sessionId: string,
  agentId: AgentId
): Promise<AgentOutputResponse> {
  return cachedGet<AgentOutputResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/outputs/${encodeURIComponent(agentId)}`,
    10000
  );
}

export async function getSessionStatistics(
  sessionId: string
): Promise<SessionStatisticsResponse> {
  return cachedGet<SessionStatisticsResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/statistics`,
    15000
  );
}

export async function getSessionReport(
  sessionId: string
): Promise<SessionReportResponse> {
  return cachedGet<SessionReportResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/report`,
    15000
  );
}

export async function deleteResearchSession(
  sessionId: string
): Promise<{ session_id: string; deleted: boolean }> {
  const deleted = await requestJson<{ session_id: string; deleted: boolean }>(
    `/sessions/${encodeURIComponent(sessionId)}`,
    { method: "DELETE" }
  );
  clearApiCache("/sessions");
  return deleted;
}

export function getReportExportUrl(sessionId: string): string {
  return `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/report/export?format=md`;
}

export function getSessionDiagnosticsUrl(sessionId: string): string {
  return `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/diagnostics`;
}

export async function retryResearchSession(
  sessionId: string
): Promise<StartSessionResponse> {
  const retried = await requestJson<StartSessionResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/retry`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }
  );
  clearApiCache("/sessions");
  return retried;
}

export function getSessionEventsUrl(sessionId: string): string {
  return `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/events`;
}
