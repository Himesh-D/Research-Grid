export type AgentId =
  | "research_lead"
  | "literature"
  | "data"
  | "hypothesis"
  | "experiment"
  | "critic"
  | "report";

export type AgentStatus =
  | "PENDING"
  | "RUNNING"
  | "DIAGNOSING"
  | "RECOVERING"
  | "RETRYING"
  | "COMPLETED"
  | "FAILED"
  | "REVISION_REQUIRED"
  | "SKIPPED";

export type SessionStatus =
  | "CREATED"
  | "QUEUED"
  | "PENDING"
  | "RUNNING"
  | "DIAGNOSING"
  | "RECOVERING"
  | "RETRYING"
  | "WAITING_FOR_USER"
  | "INTERRUPTED"
  | "COMPLETED"
  | "COMPLETED_WITH_LIMITATIONS"
  | "INSUFFICIENT_DATA"
  | "FAILED";

export type CriticDecision =
  | "APPROVED"
  | "REVISE_HYPOTHESIS"
  | "REVISE_EXPERIMENT"
  | "INSUFFICIENT_DATA"
  | "FAILED";

export type DatasetSourceType = "UPLOADED_CSV" | "SYNTHETIC";

export type StudyType =
  | "Correlational"
  | "Comparative"
  | "Predictive"
  | "Exploratory";

export type DetectedColumnType =
  | "numeric"
  | "categorical"
  | "boolean"
  | "date"
  | "text";

export interface DatasetColumnInfo {
  name: string;
  detectedType: DetectedColumnType;
  missingCount: number;
}

export interface TabularDatasetPreview {
  filename: string;
  sizeBytes: number;
  format: "csv" | "tsv" | "xlsx" | "json";
  sheetNames: string[];
  selectedSheet: string | null;
  columns: DatasetColumnInfo[];
  rows: string[][];
  rowCount: number;
  columnCount: number;
  missingValueCount: number;
}

export interface ReferenceDocumentItem {
  id: string;
  filename: string;
  sizeBytes: number;
  extension: "pdf" | "docx" | "txt";
}

export interface VariableSelection {
  correlationalVars: string[];
  outcomeVar: string;
  groupingVar: string;
  predictorVars: string[];
  controlVars: string[];
}

export interface LiteratureScopeConfig {
  keywords: string;
  yearFrom: string;
  yearTo: string;
  excludedSources: string;
}

export type TailMode = "two-tailed" | "one-tailed";
export type MissingValueStrategy = "drop rows" | "median/mode impute";
export type MultipleComparisonMethod =
  | "Benjamini-Hochberg"
  | "Bonferroni"
  | "Holm"
  | "none";

export interface AnalysisPlanConfig {
  significanceLevel: string;
  tailMode: TailMode;
  missingValues: MissingValueStrategy;
  multipleComparison: MultipleComparisonMethod;
}

export interface AgentDefinition {
  id: AgentId;
  name: string;
  shortName: string;
  role: string;
  description: string;
  owner: string;
  inputs: string[];
  outputs: string[];
  position: { x: number; y: number };
}

export interface CsvPreview {
  filename: string;
  sizeBytes: number;
  delimiter: "," | ";";
  headers: string[];
  rows: string[][];
  rowCount: number;
  columnCount: number;
  missingValueCount: number;
  columnsWithMissing: string[];
  truncated: boolean;
}

export interface SyntheticDatasetConfig {
  preset: "education" | "environment" | "food_science" | "custom";
  rowCount: number;
  noiseLevel: "low" | "medium" | "high";
  randomSeed: number;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export type SseEventType =
  | "research_started"
  | "agent_started"
  | "agent_progress"
  | "agent_completed"
  | "agent_failed"
  | "revision_requested"
  | "research_completed"
  | "research_completed_with_limitations"
  | "research_failed"
  | "research_resumed"
  | "research_waiting_for_user"
  | "operation_started"
  | "operation_completed"
  | "operation_failed"
  | "method_validation_failed"
  | "method_execution_failed"
  | "failure_detected"
  | "diagnosis_started"
  | "diagnosis_completed"
  | "recovery_started"
  | "recovery_action_selected"
  | "upstream_agent_reactivated"
  | "dataset_revalidated"
  | "hypothesis_revision_requested"
  | "retry_scheduled"
  | "retry_started"
  | "retry_completed"
  | "retry_failed"
  | "recovery_succeeded"
  | "recovery_exhausted";

export interface FailureRecord {
  failure_id: string;
  session_id: string;
  agent_id: AgentId | null;
  operation_id: string;
  category: string;
  error_code: string;
  exception_type: string | null;
  message: string;
  root_cause: string;
  affected_method: string | null;
  affected_columns: string[];
  expected_input: string | null;
  actual_input: string | null;
  retryable: boolean;
  severity: string;
  attempt_number: number;
  recommended_action: string;
  recovery_outcome: string | null;
  related_dependencies: string[];
  timestamp: string;
}

export interface RecoveryAttempt {
  attempt_id: string;
  session_id: string;
  failure_id: string | null;
  agent_id: AgentId | null;
  target_agent: AgentId | null;
  action: string;
  reason: string;
  attempt_number: number;
  input_changes: Record<string, unknown>;
  outcome: string;
  duration_ms: number | null;
  timestamp: string;
}

export interface SseWorkflowEvent {
  event_id: string;
  seq: number;
  session_id: string;
  agent_id: AgentId | null;
  event_type: SseEventType;
  status: AgentStatus | string;
  timestamp: string;
  summary: string;
  error: string | null;
  payload: Record<string, unknown>;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  db_ok: boolean;
  providers: Record<string, Record<string, unknown>>;
}

export interface SessionSummary {
  session_id: string;
  research_question: string;
  user_context: string | null;
  domain: string | null;
  status: SessionStatus;
  revision_count: number;
  max_revisions: number;
  created_at: string;
  updated_at: string;
}

export interface AgentExecutionRecord {
  agent_id: AgentId;
  status: AgentStatus;
  revision_number: number;
  provider: string | null;
  model: string | null;
  error_message: string | null;
  latency_ms: number | null;
  started_at: string;
  completed_at: string | null;
}

export interface SessionDatasetMeta {
  dataset_id: string;
  filename: string;
  source_type: DatasetSourceType;
  row_count: number;
  col_count: number;
  original_row_count?: number;
  original_col_count?: number;
  rows_removed?: number;
  cols_removed?: number;
  dataset_version?: number;
  decimal_separator?: string | null;
  delimiter?: string | null;
  sentinel_codes_detected?: string[];
  cleaned_storage_path?: string | null;
  sha256_hash: string;
  columns: string[];
  warnings: string[];
}

export interface SessionDetail extends SessionSummary {
  research_plan: Record<string, unknown> | null;
  reproducibility: Record<string, unknown> | null;
  dataset_id: string | null;
  dataset_source_type: DatasetSourceType | null;
  dataset?: SessionDatasetMeta | null;
  agent_statuses: Partial<Record<AgentId, AgentStatus>>;
  agent_executions?: AgentExecutionRecord[];
  events?: SseWorkflowEvent[];
  failure_records?: FailureRecord[];
  recovery_attempts?: RecoveryAttempt[];
  latest_critic_decision?: CriticDecision | null;
  critic_reviews_count?: number;
  failure_summary?: string | null;
  has_report: boolean;
}

export interface SessionListResponse {
  items: SessionSummary[];
  total: number;
}

export interface AgentOutputResponse {
  agent_id: AgentId;
  status: AgentStatus;
  revisions: Array<Record<string, unknown>>;
}

export interface SessionStatisticsResponse {
  session_id: string;
  experiments: Array<Record<string, unknown>>;
  chart_data: Record<string, Record<string, unknown>>;
}

export interface SessionReportResponse {
  report_id: string;
  session_id: string;
  title: string;
  is_limited: boolean;
  markdown: string;
  sections: Array<Record<string, unknown>>;
  citations_used: string[];
  created_at: string;
}

export interface DatasetPreviewResponse {
  dataset_id: string;
  filename: string;
  source_type: DatasetSourceType;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  row_count: number;
  col_count: number;
  warnings: string[];
  profile: Record<string, unknown>;
}
