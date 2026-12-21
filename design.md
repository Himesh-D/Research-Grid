# UI/UX Design Specification

**Project:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
**Application Name:** Research Grid
**Status:** Phase 1 — Initial UI Foundation Baseline
**Owner:** Member 4 (Jyothi Prakash — Frontend and UI/UX Engineer; see [TEAM.md](TEAM.md)) — building on the shared Phase 1 foundation. *(Note: UI labels intentionally retain `Member 1`–`Member 5` until approved.)*

---

## 1. Design Philosophy

This application is a **professional scientific research workspace**, not a generic AI chatbot.

Core principles:
1. **Evidence & clarity first:** Distinguish verified data, literature evidence, pending states, and warnings visually.
2. **Truthful states always:** Never fabricate completed runs, progress percentages, fake charts, or mock scientific reports. Use clear empty states and explicit foundation-mode notices.
3. **Calm academic aesthetic:** Neutral surfaces, structured whitespace, subtle borders, minimal shadows, restrained color accents.
4. **Accessible & responsive:** Keyboard-navigable, labeled forms, readable contrast, adapts cleanly from mobile to wide desktop.
5. **No decorative clutter:** Avoid excessive gradients, glassmorphism, or distracting animations.

---

## 2. Visual Identity & Tokens

### Initial Color Palette (Baseline)

| Token | HEX | Usage |
|---|---|---|
| Navigation Background | `#0F172A` | Left sidebar / mobile navigation drawer (slate-900) |
| Navigation Active Surface | `#1E293B` | Active nav item background (slate-800) |
| Navigation Text | `#F8FAFC` / `#94A3B8` | Active / inactive sidebar text |
| Main Background | `#F8FAFC` | Application content backdrop (slate-50) |
| Surface | `#FFFFFF` | Cards, panels, modals, inputs |
| Primary Accent | `#4F46E5` | Primary buttons, active tabs, selected graph nodes (indigo-600) |
| Primary Accent Hover | `#4338CA` | Hover state for primary controls (indigo-700) |
| Primary Text | `#0F172A` | Headings and body text |
| Secondary Text | `#64748B` | Descriptions, metadata, labels |
| Border | `#E2E8F0` | Subtle dividers and card outlines |
| Success | `#16A34A` | `COMPLETED` / `APPROVED` states |
| Warning | `#D97706` | `REVISION_REQUIRED` / warnings / synthetic data badges |
| Error | `#DC2626` | `FAILED` / validation errors |
| Info / Running | `#2563EB` | `RUNNING` states |
| Neutral / Pending | `#64748B` | `PENDING` / `SKIPPED` states |

### Typography
- **Font Family:** System UI sans-serif stack (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) for zero external network dependency during initialization.
- **Monospace:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` for IDs, statistics, and code/parameter fields.
- **Scale:** Page Title `24px / 600`, Section Heading `18px / 600`, Card Title `15px / 600`, Body `14px / 400`, Meta/Label `12px / 500`.

### Spacing & Radius
- Base grid: `4px` increments (`p-4`, `p-6`, `gap-4`, `gap-6`).
- Card border radius: `10px–12px` (`rounded-xl`).
- Button & input radius: `8px` (`rounded-lg`).
- Shadows: Minimal (`shadow-xs` or border-only).

---

## 3. Navigation Structure

Persistent left sidebar (`#0F172A`) on desktop (`lg:`), collapsible slide-over drawer on mobile/tablet:

| Nav Item | Route | Icon (Lucide) | Purpose |
|---|---|---|---|
| Dashboard | `/` | `LayoutDashboard` | Overview, workflow summary, 7-agent roster, truthful empty recent runs |
| New Research | `/new` | `PlusCircle` | Question input, local CSV selector/preview, synthetic config UI |
| Research Workspace | `/workspace` | `Network` | Interactive React Flow 7-agent graph + output section tabs |
| Research History | `/history` | `History` | Past sessions list (empty state in Phase 1) |
| Reports | `/reports` | `FileText` | Generated report library & export info (empty state in Phase 1) |
| Settings | `/settings` | `Settings` | Planned LLM provider overview (no key inputs in frontend) |

All visible navigation items route to real implemented pages—no dead links.

---

## 4. Screen Layouts & Wireframes

### 4.1 Dashboard (`/`)
```text
+-------------------------------------------------------------------+
| Header: Research Grid                          [+ New Research]   |
+-------------------------------------------------------------------+
| Welcome Banner: Platform explanation + Phase 1 Foundation badge   |
+----------------+----------------+----------------+----------------+
| Sessions: 0    | Active: 0      | Reports: 0     | Agents: 7      |
+----------------+----------------+----------------+----------------+
| Seven-Agent Team Overview (grid of 7 agent cards w/ role + owner) |
+-------------------------------------------------------------------+
| Recent Research Sessions (empty state) | Workflow Summary Steps   |
+-------------------------------------------------------------------+
```

### 4.2 New Research (`/new`)
- Research Question textarea (required, validated client-side)
- Optional Research Context textarea
- Dataset Source segmented toggle:
  - **Upload CSV:** Local file input (accept `.csv`), displays filename, file size, safe client-side bounded preview (first rows/headers). Explicitly states file is **not** uploaded to a backend.
  - **Generate Synthetic Dataset:** Domain preset label, row count, noise level, seed inputs (UI configuration only; explicitly states generation is **not** executed yet).
- Submit button: validates inputs and shows an explicit **Foundation Mode** notice explaining backend execution is not yet connected.

### 4.3 Research Workspace (`/workspace`)
```text
+-------------------------------------------------------------------+
| Header: Active Research Question | Status Badge: PENDING          |
+-------------------------------------------------------------------+
| React Flow 7-Agent Graph (zoom/pan/fit)   | Agent Detail Panel    |
|   Research Lead -> Lit || Data -> Hyp ->  | (role, owner, status, |
|   Exp -> Critic (-> Hyp/Exp) -> Report    |  inputs, outputs)     |
+-------------------------------------------------------------------+
| Tabs: Overview | Literature | Dataset | Hypotheses | Experiments  |
|       | Critic Review | Final Report                              |
| [Active Tab: Meaningful empty state describing future content]    |
+-------------------------------------------------------------------+
| Warnings & Limitations Area (empty/foundation notice)             |
+-------------------------------------------------------------------+
```

### 4.4 Research History (`/history`)
- Search & status filter bar (layout ready)
- Truthful empty state explaining persisted SQLite history will appear once backend integration is complete
- Action button to `/new`

### 4.5 Reports (`/reports`)
- Reports overview card explaining the 16-section report structure and planned Markdown export
- Truthful empty state (no fake reports)

### 4.6 Settings (`/settings`)
- Read-only overview cards for planned providers: **Groq**, **OpenAI**, **Anthropic**, **Ollama (Offline Fallback)**
- Explicitly states **Not Connected** and that API keys are configured via backend environment variables only (never collected in browser).

---

## 5. Agent Workflow Visualization (React Flow)

Using `@xyflow/react`:
- **7 distinct custom nodes:** `research_lead`, `literature`, `data`, `hypothesis`, `experiment`, `critic`, `report`.
- Each node displays: Agent display name, short role subtitle, canonical status badge (`PENDING` initially), and subtle selection border.
- **Directed edges:**
  - `research_lead → literature`
  - `research_lead → data`
  - `literature → hypothesis`
  - `data → hypothesis`
  - `hypothesis → experiment`
  - `experiment → critic`
  - `critic → report` (`APPROVED`)
- **Conditional revision edges (dashed amber):**
  - `critic → hypothesis` (`REVISE_HYPOTHESIS`)
  - `critic → experiment` (`REVISE_EXPERIMENT`)
- Interactive controls: Zoom, pan, fit-to-view, node click updates the Agent Detail Panel.
- Wrapped in a `"use client"` component with explicit container height (`h-[420px]`–`h-[460px]`) so React Flow renders reliably in Next.js App Router.

---

## 6. Agent Status Indicator Specification

| Status | Badge Style | Meaning |
|---|---|---|
| `PENDING` | Slate neutral (`#64748B` text, `#F1F5F9` bg) | Awaiting execution |
| `RUNNING` | Blue (`#2563EB` text, `#EFF6FF` bg) | Active execution |
| `COMPLETED` | Green (`#16A34A` text, `#F0FDF4` bg) | Completed with valid output |
| `REVISION_REQUIRED` | Amber (`#D97706` text, `#FFFBEB` bg) | Critic requested bounded revision |
| `FAILED` | Red (`#DC2626` text, `#FEF2F2` bg) | Execution failed |
| `SKIPPED` | Gray outline | Intentionally bypassed |

---

## 7. Future Viewer Guidelines (Phases 5–7)

- **Statistical Visualizations (Recharts):** Always label axes, units, sample size (`n`), and confidence intervals; visually distinguish exploratory plots from confirmatory tests; render strictly from backend JSON.
- **Literature Viewer:** Show title, authors, year, provider badge, DOI verification badge, and `Abstract-only` vs `Full-text` indicator.
- **Hypothesis Viewer:** Clearly separate `H0`, `H1`, pre-registered `alpha`, confounders, and revision badges (`Revision 1`, `Revision 2`).
- **Critic Review Interface:** Highlight routing decision badge, strengths, limitations, specific issues, and revision instructions side-by-side.
- **Report Viewer:** Render sanitized Markdown of all 16 sections with table of contents and clickable `[SRC_###]` citation links resolving to verified references.

---

## 8. States & Accessibility

- **Empty states:** Clear icon, concise title, explanation of what will populate it, optional CTA.
- **Loading states:** Lightweight skeleton blocks or status labels (no fake progress bars).
- **Warning states:** Amber banner/border for foundation mode, synthetic data disclosures, or API limitations.
- **Error states:** Red alert box with actionable message.
- **Accessibility:** Proper `<label htmlFor>`, `aria-label` on icon buttons and mobile menu toggle, keyboard focus rings (`focus-visible:ring-2`), sufficient text contrast.
- **Responsiveness:** Desktop sidebar fixed `w-64`, mobile top bar + drawer; grids collapse gracefully from `4 → 2 → 1` columns.

---

## 9. Frontend Component Hierarchy

```text
frontend/src/
├── app/
│   ├── layout.tsx          # Root AppShell wrapper
│   ├── globals.css         # Tailwind + React Flow styles
│   ├── page.tsx            # Dashboard (/)
│   ├── new/page.tsx        # New Research (/new)
│   ├── workspace/page.tsx  # Research Workspace (/workspace)
│   ├── history/page.tsx    # Research History (/history)
│   ├── reports/page.tsx    # Reports (/reports)
│   └── settings/page.tsx   # Settings (/settings)
├── components/
│   ├── layout/AppShell.tsx
│   ├── agents/AgentGraph.tsx
│   ├── agents/AgentNode.tsx
│   ├── agents/AgentDetailPanel.tsx
│   ├── ui/Badge.tsx
│   ├── ui/Card.tsx
│   ├── ui/EmptyState.tsx
│   └── ui/StatusBadge.tsx
├── lib/
│   ├── agents.ts           # Canonical 7-agent metadata & graph layout
│   ├── csv.ts              # Safe local CSV preview parser
│   └── utils.ts            # Classname & byte formatting helpers
└── types/
    └── research.ts         # Canonical TypeScript enums & interfaces
```

---

## 10. Phase 1 Scope vs. Future Refinement

- **Phase 1 (Implemented now):** App shell, 6 working routes, truthful empty states, local CSV selector/preview, synthetic config form, interactive React Flow 7-agent graph with parallel & revision edges, agent detail panel, read-only Settings provider overview.
- **Phase 5+ (Member 4 refinement):** Live FastAPI REST client, SSE hook + reconnection, Recharts statistical plots, full Literature/Hypothesis/Experiment/Critic/Report viewers, Markdown export button, History search/filtering, UI automated test suite.
