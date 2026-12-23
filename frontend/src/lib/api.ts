import type {
  AnalysisPlanConfig,
  ApiErrorEnvelope,
  LiteratureScopeConfig,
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

export async function createResearchSession(
  payload: CreateSessionRequest
): Promise<CreateSessionResponse> {
  return requestJson<CreateSessionResponse>("/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function startResearchSession(
  sessionId: string
): Promise<StartSessionResponse> {
  return requestJson<StartSessionResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/start`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }
  );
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
