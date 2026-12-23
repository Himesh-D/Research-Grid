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
  | "COMPLETED"
  | "FAILED"
  | "REVISION_REQUIRED"
  | "SKIPPED";

export type SessionStatus =
  | "CREATED"
  | "PENDING"
  | "RUNNING"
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
