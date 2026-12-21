import type { AgentDefinition, AgentId } from "@/types/research";

export const AGENT_DEFINITIONS: AgentDefinition[] = [
  {
    id: "research_lead",
    name: "Research Lead Agent",
    shortName: "Research Lead",
    role: "Planning & Coordination",
    description:
      "Validates the research question, identifies the domain, defines scope and objectives, and emits a structured research plan.",
    owner: "Member 1",
    inputs: ["Research question", "Optional user context", "Dataset metadata"],
    outputs: ["Research plan", "Research objectives", "Scope & validation findings"],
    position: { x: 250, y: 0 },
  },
  {
    id: "literature",
    name: "Literature Agent",
    shortName: "Literature",
    role: "Evidence & Citations",
    description:
      "Queries scientific research APIs, ranks and deduplicates papers, verifies DOI metadata, and identifies research gaps.",
    owner: "Member 3",
    inputs: ["Research question", "Research plan", "Search keywords"],
    outputs: ["Verified citations", "Structured literature summary", "Research gaps"],
    position: { x: 60, y: 120 },
  },
  {
    id: "data",
    name: "Data Agent",
    shortName: "Data",
    role: "Profiling & Preprocessing",
    description:
      "Validates CSV or synthetic datasets, detects missing values and outliers, logs preprocessing steps, and produces EDA summaries.",
    owner: "Member 2",
    inputs: ["Dataset reference", "Source type", "Research plan"],
    outputs: ["Dataset profile", "Cleaned dataset ref", "Preprocessing log & EDA"],
    position: { x: 440, y: 120 },
  },
  {
    id: "hypothesis",
    name: "Hypothesis Agent",
    shortName: "Hypothesis",
    role: "Testable Formulation",
    description:
      "Combines literature and dataset profile to generate null/alternative hypotheses, confounders, alpha threshold, and analysis plan.",
    owner: "Member 1",
    inputs: ["Research plan", "Literature findings", "Dataset profile"],
    outputs: ["H0 & H1 hypotheses", "Variables & confounders", "Statistical analysis plan"],
    position: { x: 250, y: 250 },
  },
  {
    id: "experiment",
    name: "Experiment Agent",
    shortName: "Experiment",
    role: "Deterministic Statistics",
    description:
      "Runs allowlisted pandas, NumPy, SciPy, and statsmodels computations including assumptions, effect sizes, and confidence intervals.",
    owner: "Member 2",
    inputs: ["Cleaned dataset ref", "Hypotheses", "Statistical analysis plan"],
    outputs: ["Numerical test results", "Assumption checks", "Chart-ready data"],
    position: { x: 250, y: 370 },
  },
  {
    id: "critic",
    name: "Critic Agent",
    shortName: "Critic",
    role: "Quality & Validity Audit",
    description:
      "Evaluates statistical rigor, literature alignment, causal claims, and citation integrity; issues bounded revision routing.",
    owner: "Member 1",
    inputs: ["Plan & literature", "Hypotheses", "Experiment results", "Citation registry"],
    outputs: ["Structured critique", "Limitations", "Routing decision (max 2 revisions)"],
    position: { x: 250, y: 490 },
  },
  {
    id: "report",
    name: "Report Agent",
    shortName: "Report",
    role: "Structured Synthesis",
    description:
      "Compiles the 16-section scientific report strictly from verified state, resolving [SRC_###] references and reproducibility metadata.",
    owner: "Member 3",
    inputs: ["All upstream outputs", "Revision history", "Verified citation registry"],
    outputs: ["16-section report", "Exportable Markdown file"],
    position: { x: 250, y: 615 },
  },
];

export const AGENT_MAP: Record<AgentId, AgentDefinition> = AGENT_DEFINITIONS.reduce(
  (acc, agent) => {
    acc[agent.id] = agent;
    return acc;
  },
  {} as Record<AgentId, AgentDefinition>
);

export const PLANNED_PROVIDERS = [
  {
    id: "groq",
    name: "Groq",
    role: "Preferred initial hosted provider",
    status: "Not Configured",
    note: "Configured via GROQ_API_KEY and GROQ_MODEL in backend environment variables.",
  },
  {
    id: "openai",
    name: "OpenAI",
    role: "Mandatory adapter",
    status: "Not Configured",
    note: "Configured via OPENAI_API_KEY and OPENAI_MODEL. Live testing requires authorized credits.",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    role: "Mandatory adapter",
    status: "Not Configured",
    note: "Configured via ANTHROPIC_API_KEY and ANTHROPIC_MODEL. Live testing requires authorized credits.",
  },
  {
    id: "ollama",
    name: "Ollama (Offline Fallback)",
    role: "Local inference fallback",
    status: "Not Configured",
    note: "Configured via OLLAMA_BASE_URL and OLLAMA_MODEL when local hardware and model are available.",
  },
] as const;
