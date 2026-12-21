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
  headers: string[];
  rows: string[][];
  totalLinesRead: number;
  truncated: boolean;
}

export interface SyntheticDatasetConfig {
  preset: "education" | "environment" | "food_science" | "custom";
  rowCount: number;
  noiseLevel: "low" | "medium" | "high";
  randomSeed: number;
}
