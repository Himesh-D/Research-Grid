import type { AgentDefinition, AgentId } from "@/types/research";

export interface ExtendedAgentDefinition extends AgentDefinition {
  nickname: string;
  accentColor: string;
  avatarPath: string;
  altText: string;
  shortRole: string;
  personality: string;
}

export const AGENT_DEFINITIONS: ExtendedAgentDefinition[] = [
  {
    id: "research_lead",
    name: "Research Lead Agent",
    shortName: "Research Lead",
    nickname: "The Director",
    role: "Planning & Coordination",
    shortRole: "Defines scope, objectives & plan",
    personality: "Confident, organized, and composed.",
    accentColor: "#4F46E5",
    avatarPath: "/agents/research-lead.jpg",
    altText: "Research Lead Agent avatar: The Director in an indigo research jacket holding a planning tablet",
    description:
      "Validates the research question, identifies the domain, defines scope and objectives, and emits a structured research plan.",
    owner: "Orchestration Lead",
    inputs: ["Research question", "Optional user context", "Dataset metadata"],
    outputs: ["Research plan", "Research objectives", "Scope & validation findings"],
    position: { x: 250, y: 0 },
  },
  {
    id: "literature",
    name: "Literature Agent",
    shortName: "Literature",
    nickname: "The Scholar",
    role: "Evidence & Citations",
    shortRole: "Retrieves papers & verifies DOIs",
    personality: "Curious, knowledgeable, and attentive.",
    accentColor: "#0D9488",
    avatarPath: "/agents/literature.jpg",
    altText: "Literature Agent avatar: The Scholar in teal academic wear with glasses and books",
    description:
      "Queries OpenAlex and Crossref APIs, ranks and deduplicates papers, verifies DOI metadata, and builds the immutable [SRC_###] citation registry.",
    owner: "Literature & Reports",
    inputs: ["Research question", "Research plan", "Search keywords"],
    outputs: ["Verified citations", "Structured literature summary", "Research gaps"],
    position: { x: 60, y: 120 },
  },
  {
    id: "data",
    name: "Data Agent",
    shortName: "Data",
    role: "Profiling & Preprocessing",
    nickname: "The Analyst",
    shortRole: "Profiles, cleans & checks data quality",
    personality: "Precise, systematic, and observant.",
    accentColor: "#059669",
    avatarPath: "/agents/data.jpg",
    altText: "Data Agent avatar: The Analyst in a royal blue technical jacket holding an analytical tablet",
    description:
      "Validates CSV or synthetic datasets, detects missing values, sentinel codes, and outliers, logs preprocessing steps, and produces EDA summaries.",
    owner: "Data & Statistics",
    inputs: ["Dataset reference", "Source type", "Research plan"],
    outputs: ["Dataset profile", "Cleaned dataset ref", "Preprocessing log & EDA"],
    position: { x: 440, y: 120 },
  },
  {
    id: "hypothesis",
    name: "Hypothesis Agent",
    shortName: "Hypothesis",
    nickname: "The Thinker",
    role: "Testable Formulation",
    shortRole: "Forms H0/H1 & analysis plan",
    personality: "Thoughtful, curious, and inventive.",
    accentColor: "#D97706",
    avatarPath: "/agents/hypothesis.jpg",
    altText: "Hypothesis Agent avatar: The Thinker in a violet vest holding a glowing idea bulb and notebook",
    description:
      "Combines literature and dataset profile to generate pre-registered null/alternative hypotheses, confounders, alpha threshold, and analysis plan.",
    owner: "Orchestration Lead",
    inputs: ["Research plan", "Literature findings", "Dataset profile"],
    outputs: ["H0 & H1 hypotheses", "Variables & confounders", "Statistical analysis plan"],
    position: { x: 250, y: 250 },
  },
  {
    id: "experiment",
    name: "Experiment Agent",
    shortName: "Experiment",
    nickname: "The Scientist",
    role: "Deterministic Statistics",
    shortRole: "Runs allowlisted Python tests",
    personality: "Focused, energetic, and methodical.",
    accentColor: "#7C3AED",
    avatarPath: "/agents/experiment.jpg",
    altText: "Experiment Agent avatar: The Scientist in a white lab coat with orange accents holding a flask",
    description:
      "Runs allowlisted pandas, NumPy, SciPy, and statsmodels computations including assumption checks, effect sizes, and confidence intervals.",
    owner: "Data & Statistics",
    inputs: ["Cleaned dataset ref", "Hypotheses", "Statistical analysis plan"],
    outputs: ["Numerical test results", "Assumption checks", "Chart-ready data"],
    position: { x: 250, y: 370 },
  },
  {
    id: "critic",
    name: "Critic Agent",
    shortName: "Critic",
    nickname: "The Inspector",
    role: "Quality & Validity Audit",
    shortRole: "Audits rigor, DOIs & claims",
    personality: "Observant, skeptical, and meticulous.",
    accentColor: "#E11D48",
    avatarPath: "/agents/critic.jpg",
    altText: "Critic Agent avatar: The Inspector in a crimson research jacket holding a magnifying glass and checklist",
    description:
      "Evaluates statistical rigor, literature alignment, causal claims, and citation integrity; issues bounded revision routing (max 2 revisions).",
    owner: "Orchestration Lead",
    inputs: ["Plan & literature", "Hypotheses", "Experiment results", "Citation registry"],
    outputs: ["Structured critique", "Limitations", "Routing decision (max 2 revisions)"],
    position: { x: 250, y: 490 },
  },
  {
    id: "report",
    name: "Report Agent",
    shortName: "Report",
    nickname: "The Author",
    role: "Structured Synthesis",
    shortRole: "Compiles 16-section Markdown report",
    personality: "Calm, articulate, and organized.",
    accentColor: "#2563EB",
    avatarPath: "/agents/report.jpg",
    altText: "Report Agent avatar: The Author in an emerald blazer holding a bound manuscript and pen",
    description:
      "Compiles the 16-section scientific report strictly from verified state, resolving [SRC_###] references and reproducibility metadata.",
    owner: "Literature & Reports",
    inputs: ["All upstream outputs", "Revision history", "Verified citation registry"],
    outputs: ["16-section report", "Exportable Markdown file"],
    position: { x: 250, y: 615 },
  },
];

export const AGENT_MAP: Record<AgentId, ExtendedAgentDefinition> = AGENT_DEFINITIONS.reduce(
  (acc, agent) => {
    acc[agent.id] = agent;
    return acc;
  },
  {} as Record<AgentId, ExtendedAgentDefinition>
);

export const ACTIVE_PROVIDERS = [
  {
    id: "gemini",
    name: "Google Gemini",
    role: "Primary hosted provider (free tier · google-genai SDK)",
    note: "Configured strictly via GEMINI_ENABLED, GEMINI_API_KEY, and GEMINI_MODEL in backend environment variables.",
  },
  {
    id: "groq",
    name: "Groq",
    role: "Secondary hosted provider (free tier)",
    note: "Configured strictly via GROQ_ENABLED, GROQ_API_KEY, and GROQ_MODEL in backend environment variables.",
  },
  {
    id: "ollama",
    name: "Ollama (Offline Fallback)",
    role: "Local offline fallback (disabled by default in production)",
    note: "Configured strictly via OLLAMA_ENABLED, OLLAMA_BASE_URL, and OLLAMA_MODEL when local hardware is available.",
  },
] as const;

// Backwards-compatible alias for any existing imports
export const PLANNED_PROVIDERS = ACTIVE_PROVIDERS;
