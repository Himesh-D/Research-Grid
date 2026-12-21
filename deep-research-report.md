# Deep Research Report: AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform

For a one-week NASSCOM certification build, this project is feasible **if you treat it as a research-workflow automation MVP rather than an attempt to build an autonomous scientist**. The strongest version is a seven-agent LangGraph workflow in which language models plan, retrieve, formulate and critique, while deterministic Python code performs every numerical calculation and a citation registry prevents invented references. This design closely follows lessons from recent systems such as Google’s Co-Scientist, Agent Laboratory, PaperQA2, POPPER and Sakana AI’s Agentic Scientist, while being dramatically smaller in scope. citeturn105450search0turn373126search0turn373126academia4turn105450search1turn748515search2

My recommendation is to build around **one excellent demonstration dataset—UCI Student Performance—plus OpenAlex/Crossref literature retrieval, SciPy/statsmodels experimentation, and a single bounded Critic revision loop**. Do not train a model, do not implement arbitrary autonomous code execution, and do not spend the week reproducing AI Scientist. Those additions would consume time without improving the certification demonstration proportionally.

## Open-source systems worth studying and reusing

There is now a substantial open-source ecosystem around automated research. The important distinction is between projects you should **mine for architecture/components** and projects you should actually try to run.

| Resource | What it does | License/status | Setup effort for you | What to reuse |
|---|---|---|---|---|
| [Agentic Scientist / AI Scientist v3](https://github.com/SakanaAI/AI-Scientist-v3) | Takes a research task through ideas, experiments, evaluation, ablations and paper writing | Apache-2.0; Python ≥3.11; active Dec. 2026 | **High** | Research-state organization, experiment/result separation, sealed evaluation, run artifacts |
| [Agent Laboratory](https://github.com/SamuelSchmidgall/AgentLaboratory) | Literature review → experimentation → report with specialized LLM agents and optional human feedback | MIT; ~6k GitHub stars at research time | **Medium** | Agent responsibilities and stage handoffs |
| [PaperQA2](https://github.com/Future-House/paper-qa) | Scientific-literature RAG with metadata retrieval, re-ranking, contextual summarization and citations | Apache-2.0; packaged on PyPI | **Low–Medium** | Literature retrieval/citation design |
| [Open Coscientist](https://github.com/jataware/open-coscientist) | LangGraph adaptation of Google Co-Scientist for hypothesis generation, critique, ranking and evolution | MIT + Commons Clause; development status Alpha | **Medium** | Hypothesis/Critic prompts and graph patterns |
| [Literature Review Agent](https://github.com/littlelelephant/literature-review-agent) | LangGraph literature search and evidence-grounded review using Europe PMC/arXiv | Source repository; two-agent architecture | **Medium** | Evidence cards, deduplication, bounded citation expansion |
| [Deep Research Agent](https://github.com/ganesh0189/deep-research-agent) | Planner → parallel researchers → Critic → Synthesizer with FastAPI/SSE | Research implementation | **Low–Medium** | Probably the closest reference for your LangGraph + FastAPI + SSE plumbing |
| [ResearchMesh AI](https://github.com/Subham110/Multi-Agent-Research) | Production-oriented LangGraph/Gemini/FastAPI/React system with Redis, Celery, Postgres and pgvector | Public repository; license not verified here | **Very high** | UI ideas, event streaming, Critic workflow—**not** its infrastructure |
| [AI Scientist v1](https://github.com/SakanaAI/AI-Scientist) / [v2](https://github.com/SakanaAI/AI-Scientist-v2) | Automated ML research and paper writing; v2 adds progressive agentic tree search | Current repositories use the AI Scientist Source Code License rather than a standard permissive license | **Very high** | Concepts only unless you carefully review license terms |

AI Scientist v3 is especially valuable conceptually because it stores experiment artifacts under a run, evaluates against explicit rubrics, performs baselines/ablations and separates a final evaluation from iterative development. Its recommended execution path uses Docker and coding agents with broad tool permissions, so cloning the full architecture would be inappropriate for your one-week scope. citeturn748515search0turn748515search2turn748515search3

Agent Laboratory is much closer to the structure of your assignment: its three major phases are literature review, experimentation and report writing, with specialized agents and human feedback. Its repository is MIT-licensed and has conventional Python installation rather than the heavier sandboxed research environment of AI Scientist. citeturn748515search5turn373126search0

PaperQA2 is probably the **single most reusable external project** for your Literature Agent. It supports scientific documents, metadata-aware retrieval, iterative agentic search and grounded answers with citations; the current package supports LiteLLM-compatible providers and local or hosted models. Its research paper reports expert-level or better performance on several controlled literature research tasks, although that should not be interpreted as general scientific reliability. citeturn748515search4turn373126search1turn373126academia4

Open Coscientist is almost directly aligned with your Hypothesis and Critic agents. It implements an 8–10-agent LangGraph workflow inspired by Google’s Co-Scientist, with hypothesis generation, review, ranking and evolution. It can operate without an external literature source, but literature-grounded operation requires an MCP literature server. Its package explicitly declares itself Alpha, and its MIT license is modified by the Commons Clause, so it is better treated as an architecture reference than blindly copied into your certification submission. citeturn748515search6turn748515search7turn748515search8

The smaller [Deep Research Agent](https://github.com/ganesh0189/deep-research-agent) deserves particular attention because its stack already resembles what you want: LangGraph, Planner/Researchers/Critic/Synthesizer roles, Pydantic structured output, multiple providers, FastAPI, SSE, Docker and an evaluation harness. Borrow its *pattern*, not its research-web-search semantics. citeturn646982search0

A useful secondary reference is [pavelgolikov/arxiv-research-agent](https://github.com/pavelgolikov/arxiv-research-agent), which explicitly validates citations against retrieved source chunks instead of allowing the writing agent to invent them. That principle should be copied directly into your own design. citeturn646982search24

### What I would actually reuse

Your best approach is not to fork any one project. Build your own small graph and selectively copy architectural ideas:

| Your agent | Best references | Main lesson |
|---|---|---|
| Research Lead | Agent Laboratory, Agentic Scientist v3 | Convert a research question into an explicit plan/state |
| Literature | PaperQA2, Literature Review Agent | Retrieve evidence first; generate prose second |
| Data | Your own pandas code | LLM describes/analyzes schema; Python computes values |
| Hypothesis | Open Coscientist, Google Co-Scientist | Make hypotheses explicit, testable and ranked |
| Experiment | POPPER + statsmodels/SciPy | Tests must be executable and falsifiable |
| Critic | Co-Scientist Reflection, AI Scientist reviewer, Skepthical | Verify evidence/numbers rather than merely “review the writing” |
| Report | PaperQA2 + Agent Laboratory | Generate only from stored evidence/results |

Google’s 2026 Co-Scientist results are particularly relevant here: its Reflection agent benefited from access to external search, while ranking/debate and iterative evolution improved hypothesis quality. That supports having a Critic that can inspect evidence rather than simply receiving the Hypothesis Agent’s prose. citeturn105450search0

## Datasets you can actually use

You need **two completely different classes of data**: ordinary tabular datasets on which your Experiment Agent performs statistics, and scientific benchmarks used only to evaluate your agents. Mixing these categories would make the project much harder to explain.

### Experiment datasets

**UCI Student Performance is the best primary demo dataset.** The official UCI release contains student demographic, social, school and grade variables from two Portuguese schools and is licensed CC BY 4.0 with DOI `10.24432/C5TG7T`. UCI provides both Mathematics and Portuguese-course data and explicitly warns that final grade `G3` is strongly correlated with earlier grades `G1` and `G2`. citeturn339611search0turn339611search4

Direct source: [UCI Student Performance](https://archive.ics.uci.edu/dataset/320/student%2Bperformance)

For a clean scientific-demo question, I would use:

> **Research question:** “Is weekly study time associated with final mathematics grade after accounting for absences and previous class failures?”

That formulation is much better than “Does study time cause higher grades?” because this dataset is observational, so your system should report an **association**, not causal effect.

The variables are convenient: `studytime` is an ordered weekly-study-time category, `absences` is numeric, `failures` captures past failures, and `G3` is the final grade. UCI also supplies `G1` and `G2`, but including them in a simple demo makes the model much less interesting because they are earlier grades from the same course and strongly predict `G3`. citeturn339611search4

A sensible experiment sequence is descriptive statistics → Spearman correlation between study time and `G3` → OLS regression such as `G3 ~ studytime + absences + failures`. If you want an additional categorical comparison, use ANOVA/Kruskal–Wallis across the four study-time categories. The statistical-test recommendation is mine, based on the variable types; it is not part of the UCI dataset documentation.

Three useful fallback datasets are:

| Dataset | Size/type | License | Example research question | Tests |
|---|---:|---|---|---|
| [UCI Wine Quality](https://archive.ics.uci.edu/dataset/186/wine%2Bquality) | 4,898 white-wine records; 11 physicochemical predictors plus quality | CC BY 4.0 | Is alcohol associated with quality after adjusting for volatile acidity? | Pearson/Spearman, OLS |
| [Palmer Penguins](https://allisonhorst.github.io/palmerpenguins/) | Measurements from 3 penguin species | CC0 | Does flipper length predict body mass after accounting for species? | correlation, ANOVA, OLS |
| [UCI Bike Sharing](https://archive.ics.uci.edu/dataset/275/bike-sharing-dataset) | 17,389 hourly records plus daily data | CC BY 4.0 | How are temperature/weather associated with rental demand? | correlation, OLS; count models are statistically preferable |

UCI Wine Quality is explicitly intended for regression/classification, has no missing values according to the repository, and includes 4,898 white-wine observations and 11 input features. citeturn339611search1 Palmer Penguins is explicitly released CC0 and includes measurements from three species collected in the Palmer Archipelago. citeturn339611search3 UCI Bike Sharing includes hourly/day data and weather, calendar and count variables under CC BY 4.0. citeturn339611search2turn339611search5

For the certification, **do not spend time collecting your own dataset**. UCI Student Performance already gives you an understandable research question, enough variables to show statistical reasoning and a clear license.

### Agent-evaluation datasets

These datasets should **not be used to train your agents**. For your project they are benchmarks—small test sets for checking whether your Literature/Hypothesis/Experiment agents behave sensibly.

| Benchmark | What it evaluates | Scale/license | Best use in your project |
|---|---|---|---|
| [QASPER](https://huggingface.co/datasets/allenai/qasper) | QA/evidence selection from scientific papers | 5,049 questions over 1,585 NLP papers; CC BY 4.0 | Literature evidence extraction |
| [SciFact](https://huggingface.co/datasets/allenai/scifact) | Scientific claims vs supporting/refuting evidence | ~1.4K expert-written claims; CC BY-NC 2.0 | Claim/citation grounding |
| [HypoData](https://huggingface.co/datasets/HypoArena/HypoData) | Prospective scientific-hypothesis discovery | 830 cases across six domains; CC BY-NC 4.0 | Hypothesis Agent smoke tests |
| [ResearchBench](https://huggingface.co/datasets/ankilok/ResearchBench) | Inspiration retrieval, hypothesis generation/ranking | ~1.3K tasks per subtask; CC BY-NC 4.0; gated | Tiny hypothesis/retrieval evaluation |
| [ScienceAgentBench](https://huggingface.co/datasets/osunlp/ScienceAgentBench) | Executable data-driven scientific tasks | 102 tasks from 44 peer-reviewed papers | Experiment/Data Agent evaluation |
| [LAB-Bench / LitQA2](https://huggingface.co/datasets/futurehouse/lab-bench) | Literature extraction and other scientific reasoning | Public ~80% of benchmark; CC BY-SA 4.0 | Literature-Agent test questions |
| [PaperBench](https://openai.com/index/paperbench/) | End-to-end replication of AI research | 20 ICML 2024 papers; 8,316 rubric items | Architecture/evaluation inspiration only |

QASPER is unusually useful because its answers include human-annotated supporting evidence, which lets you evaluate not just whether the Literature Agent produced a plausible answer but whether it chose the right evidence. citeturn603918search0turn603918search1 SciFact similarly pairs claims with evidence-containing abstracts and rationales, making it a good tiny citation-grounding benchmark. citeturn603918search2turn603918search7

HypoData is more directly relevant to your Hypothesis Agent: it contains 830 pre-conclusion contexts and target hypotheses across six domains and was specifically constructed to evaluate prospective hypothesis discovery without simply leaking the finished paper’s conclusion. citeturn603918search3turn603918search5

ResearchBench is even more convenient for integration testing because it provides a `tiny` bundle for retrieval, generation and ranking. The full dataset contains 1,369 standardized paper records, 1,367 retrieval tasks, 1,367 generation tasks and 1,323 ranking tasks. citeturn172463search5turn172463search6

ScienceAgentBench is the most relevant benchmark for your Data/Experiment side. It contains 102 tasks from 44 peer-reviewed publications across four disciplines and evaluates agents by the generated Python program, execution results and costs. The maintainers released a corrected `verified` split in April 2026. citeturn603918search4turn603918search6

PaperBench is far too heavy to actually run during your certification project: each task asks an agent to replicate a research paper from scratch. Its value for you is its **rubric-based evaluation idea**. OpenAI’s benchmark covers 20 ICML 2024 Spotlight/Oral papers and decomposes replication into 8,316 gradable outcomes. citeturn172463search3turn172463search4

**No model training is justified for this MVP.** Your problem is orchestration, retrieval, tool execution, structured generation and validation—not representation learning. Fine-tuning would add a dataset-construction problem, evaluation burden and deployment complexity without solving the main research-automation problem.

## Literature sources and model choices

### Literature retrieval

For one week, use **OpenAlex as your main literature API and Crossref as the verification layer**.

[OpenAlex](https://openalex.org/) is particularly attractive because its scholarly data is CC0, casual API usage is free, queries can be made without a key, and a free API key currently gives a larger daily budget and higher request rate than keyless access. As of December 2026, OpenAlex documents 10 requests/second without a key and 30 requests/second with a free key, while free accounts receive a daily API budget. citeturn965535search0turn965535search1

Use it to retrieve records containing:

`title, authors, publication_year, doi, abstract/inverted_index, cited_by_count, primary_location, open_access, id`

Then normalize each result into your own `LiteratureEvidence` schema.

[Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) requires no signup and is ideal for checking that a DOI actually exists and that its title/authors/year match what the LLM is trying to cite. Current public limits distinguish single-DOI lookups from queries; Crossref recommends its polite pool by including contact information. citeturn965535search3

[Semantic Scholar Academic Graph API](https://www.semanticscholar.org/product/api) is an excellent optional second source. It exposes papers, citations, references, venues, SPECTER2 embeddings and recommendations. The service currently documents an unauthenticated shared pool and an introductory 1-request-per-second limit for API keys. citeturn965535search2

[Europe PMC](https://europepmc.org/RestfulWebService) becomes preferable if you demonstrate a biomedical question because it exposes tens of millions of publication records, open full text for a subset, citations/references and text-mined biological entities. citeturn965535search4

For CS/physics/math preprints, arXiv is also suitable, but your Student Performance demonstration does not need four retrieval providers. **OpenAlex + Crossref is enough.**

### LLM provider

You do not need one model per agent. Put the model behind a provider interface and initially use **one provider for every language agent**.

| Option | Current relevant capability | Current standard/API pricing where verified | Verdict |
|---|---|---:|---|
| Gemini 3.8 Flash | Structured output, function calling, streaming; 1M-token context | Google Cloud introductory price through Dec. 31, 2026: $0.75/M input, $3.75/M output | **Best if NASSCOM/GCP alignment matters** |
| Groq GPT-OSS 20B | Tool use, JSON schema, very fast inference | $0.17/M input, $0.36/M output | **Excellent cheapest hosted MVP option** |
| OpenAI GPT-6 Luna | Structured Outputs, tools, Responses API | $0.10/M input, $0.50/M output at standard rate shown by current pricing | **Excellent simple low-cost option** |
| Claude Sonnet 5.5 | Strong agent/tool use | $2/M input, $10/M output | Better reserved for Critic/high-quality reasoning if needed |
| Local Qwen3-8B | Open model, tool-calling support, local inference | No API charge; hardware dependent | Good fallback on modest hardware |
| Local GPT-OSS 20B | Function calling + structured output; Apache-2.0 | No API charge; designed to run within ~16 GB memory | Stronger local fallback if hardware permits |

Gemini currently supports structured JSON output with Pydantic/Zod schemas and function calling, making it straightforward to have each agent return machine-validated objects rather than prose blobs. citeturn566826search3turn566826search4turn566826search5 Google Cloud’s current pricing lists Gemini 3.8 Flash at an introductory $0.75/$3.75 per million input/output tokens through December 31, 2026, with prices scheduled to increase on January 1, 2027. citeturn987843search0turn987843search6

Groq’s hosted GPT-OSS 20B is compelling for this particular certification project because current pricing is only $0.17/M input and $0.36/M output, while the model exposes tool use and JSON schema mode. There is one implementation caveat: Groq currently says its Structured Outputs mode cannot be combined with streaming or tool use in the same request. You can still stream **agent lifecycle events through your own SSE endpoint** while using non-streaming structured LLM calls internally. citeturn566826search6turn566826search7turn566826search8

OpenAI’s current platform supports schema-constrained Structured Outputs and tools through its Responses API. GPT-6 Luna is the cheapest current general option in the official price table at $0.10/M input and $0.50/M output under Standard processing. citeturn566826search0turn566826search1

Anthropic’s Claude Sonnet 5.5 currently costs $2/M input and $10/M output. For a student MVP I would not pay that for every node unless you find a quality advantage that matters; a sensible optional use is the Critic Agent only. citeturn987843search4turn987843search5

For offline fallback, [Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B) is Apache-2.0, has 8.2B parameters, 32,768-token native context and explicit tool-calling support; it can be served through vLLM, SGLang, Ollama, LM Studio or llama.cpp. citeturn182856search0turn182856search1turn182856search2 [GPT-OSS 20B](https://huggingface.co/openai/gpt-oss-20b) is Apache-2.0 and supports function calling and Structured Outputs; its official model card says its MXFP4 build can run within 16 GB of memory. citeturn182856search3turn182856search5

Do **not** spend the week implementing intelligent multi-provider routing. A `LLMProvider` abstraction with two implementations is sufficient.

### NASSCOM/GCP requirement

I could verify that FutureSkills Prime has Google Cloud–specific GenAI pathways and that its Google Cloud curriculum covers Gemini and Google Cloud tooling. citeturn254411search0turn254411search1 I could also verify a broader Applied Generative and Agentic AI certification whose published curriculum mentions many tools, including OpenAI/Hugging Face/LangChain, rather than requiring Vertex AI for every project. citeturn254411search4

I **could not verify publicly that your exact NASSCOM project rubric mandates GCP or Vertex AI**. Therefore the requirement remains **unverified**. Because your provided project skill mapping names GCP and Vertex AI, using Gemini through Google Cloud would be the safest alignment choice if it does not create additional setup friction.

## Research papers that should shape the implementation

The most important paper for your architecture is **“Accelerating scientific discovery with Co-Scientist”**, published in *Nature* on May 19, 2026, DOI [10.1038/s41586-026-10644-y](https://doi.org/10.1038/s41586-026-10644-y). The system uses specialized Generation, Reflection, Ranking, Evolution, Proximity and Meta-review agents with persistent context and iterative refinement. The key lesson for your MVP is not to copy its scale; it is that **hypothesis generation should be followed by adversarial checking and refinement**, rather than accepting the first LLM output. citeturn105450search0turn105450search4

**Agent Laboratory: Using LLM Agents as Research Assistants**, [arXiv:2501.04227](https://arxiv.org/abs/2501.04227), is probably the closest conceptual paper to your assignment. It explicitly separates literature review, experimentation and report writing, and the authors report that human feedback improves outcomes. For you, this argues for adding a small “approve hypothesis/experiment plan” UI control rather than pretending the system is fully autonomous. citeturn373126search0

**Language agents achieve superhuman synthesis of scientific knowledge**, [arXiv:2409.13740](https://arxiv.org/abs/2409.13740), introduces PaperQA2 and LitQA2. It is useful because it operationalizes literature work as retrieval, relevance assessment and cited synthesis, rather than giving an LLM a topic and hoping its internal memory is correct. citeturn373126academia4

**Automated Hypothesis Validation with Agentic Sequential Falsifications**, published at ICML 2025, is the most important paper for your Experiment/Critic boundary. POPPER has agents propose and execute falsification experiments and introduces sequential statistical testing with strict Type-I error control. You do not need to reimplement POPPER, but you should adopt its core discipline: the system should try to test a hypothesis, not generate a flattering narrative around it. citeturn105450search1

**The AI Scientist-v2: Workshop-Level Automated Scientific Discovery via Agentic Tree Search**, [arXiv:2504.08066](https://arxiv.org/abs/2504.08066), removes the original AI Scientist’s reliance on human-authored templates and introduces an experiment-manager-guided progressive tree search. This is useful as a future extension, but your one-week MVP should use a single controlled graph rather than an open-ended search tree. citeturn646982academia59

**Auditing AI peer reviewers: a benchmark on real scientific papers**, [arXiv:2611.17052](https://arxiv.org/abs/2611.17052), is highly relevant to the Critic Agent because it evaluates systems on injected citation, numerical, mathematical and general errors. Its multi-agent Skepthical system retrieves cited papers and uses tools to verify numerical/mathematical claims; the broader lesson is that Critic quality improves when it can independently inspect evidence instead of reviewing prose alone. citeturn373126academia5

ScienceAgentBench, [arXiv:2410.05080](https://arxiv.org/abs/2410.05080), is useful methodologically because it argues that scientific agents should be evaluated at individual workflow tasks before claiming end-to-end scientific autonomy. That is exactly how you should frame your certification project: **research assistance and automation, not autonomous scientific truth generation**. citeturn603918search4turn603918search6

## One-week MVP architecture and end-to-end demo

Your graph should be deliberately simple:

```text
User research question + CSV
            │
            ▼
     Research Lead
            │
      ┌─────┴─────┐
      ▼           ▼
 Literature     Data
      └─────┬─────┘
            ▼
       Hypothesis
            │
            ▼
        Experiment
            │
            ▼
          Critic
       ┌────┼─────────┐
       │    │         │
       │    │         └── PASS ──► Report
       │    │
       │    └── REVISE_EXPERIMENT ─► Experiment
       │
       └── REVISE_HYPOTHESIS ──────► Hypothesis
```

Use **one or at most two revision cycles**. Unbounded self-reflection is not a sign of sophistication; it is a way to create loops, cost and unpredictable demos. Bounded Critic loops are also common in practical LangGraph research systems such as the Deep Research Agent pattern. citeturn646982search0

A minimal LangGraph shared state can contain:

```python
ResearchState:
    run_id
    research_question
    dataset_path
    dataset_hash
    research_plan
    literature_evidence[]
    dataset_profile
    hypotheses[]
    selected_hypothesis
    experiment_plan
    experiment_results
    critique
    citation_registry[]
    revision_count
    final_report
```

The crucial architectural rule is that `experiment_results` must be written **only by trusted Python functions**, never directly by an LLM.

Your Experiment Agent can select from a restricted tool set such as:

```text
describe_dataset()
missing_value_report()
correlation_test()
t_test()
anova()
spearman_test()
ols_regression()
regression_diagnostics()
```

The LLM decides *which valid tool to call and why*; SciPy/statsmodels perform the calculation. This is substantially more defensible than allowing the model to generate arbitrary analysis code and trusting whatever numbers it prints.

For FastAPI, you only need roughly:

```text
POST /runs
POST /runs/{id}/dataset
POST /runs/{id}/start
GET  /runs/{id}
GET  /runs/{id}/events
GET  /runs/{id}/report
```

`/events` can emit SSE events like:

```json
{
  "agent": "experiment",
  "status": "completed",
  "message": "OLS regression completed",
  "timestamp": "..."
}
```

SQLite can stay equally simple: `runs`, `events`, `artifacts`, `citations`. Do **not** add Redis, Celery, Kafka, PostgreSQL or a vector database unless the baseline system already works. ResearchMesh demonstrates that those technologies can support a production system, but they are unnecessary complexity for your certification timeline. citeturn646982search1

### Recommended demonstration

Use the Mathematics portion of UCI Student Performance and enter:

> **“Is weekly study time associated with students’ final mathematics grades after accounting for absences and previous failures?”**

The Research Lead outputs a plan:

```text
Outcome: G3 final grade
Primary predictor: studytime
Covariates: absences, failures
Primary analysis: OLS regression
Secondary analysis: Spearman correlation
Evidence requirement: literature on study behavior and academic performance
```

The Literature Agent searches OpenAlex, verifies DOI-bearing results through Crossref, and stores perhaps 5–8 papers. OpenAlex’s free scholarly API plus Crossref’s DOI metadata makes this feasible without scraping publisher pages. citeturn965535search0turn965535search3

The Data Agent might report dataset size, column types, missing values, distribution of `G3`, frequencies of `studytime`, and potential issues. UCI itself warns about the strong relationship between earlier grades `G1`/`G2` and final `G3`, so your Data/Critic Agent can explicitly mention why those are excluded from the primary behavior-focused model. citeturn339611search4

The Hypothesis Agent generates something structurally like:

```text
H0: After adjusting for absences and previous failures,
    weekly study-time category has no association with final grade.

H1: After adjusting for absences and previous failures,
    weekly study-time category is associated with final grade.
```

The Experiment Agent requests deterministic OLS and correlation functions. Statsmodels returns coefficients, standard errors, confidence intervals, p-values, R² and residual information.

The Critic then receives **both** the literature registry and raw statistical result object, not merely the Experiment Agent’s verbal summary. It checks whether the claimed direction matches the coefficient, whether the p-value matches the result, whether assumptions were considered and whether the wording incorrectly becomes causal.

The Report Agent finally produces:

```text
Abstract
Research question
Literature background
Dataset and methods
Hypotheses
Statistical results
Interpretation
Critical limitations
Conclusion
Verified references
```

That single end-to-end demonstration is enough to show every agent meaningfully.

### A realistic one-week build sequence

| Day | Deliverable |
|---|---|
| Day 1 | LangGraph state + seven stub agents + provider interface |
| Day 2 | CSV upload, Data Agent, deterministic SciPy/statsmodels tools |
| Day 3 | OpenAlex literature retrieval + Crossref DOI verification |
| Day 4 | Hypothesis Agent + Experiment Agent + Pydantic schemas |
| Day 5 | Critic conditional routing + report generation |
| Day 6 | Next.js dashboard, React Flow status visualization, SSE |
| Day 7 | Evaluation tests, bugs, screenshots/demo, README and presentation |

Do not spend Day 1 designing an “enterprise architecture.” By the end of the first day, you should be able to invoke a graph and see seven nodes execute, even if their initial implementations are crude.

## Evaluation, scientific safeguards and final recommendation

The most impressive part of this project will not be having seven boxes on a React Flow diagram. It will be demonstrating that you understand **where an LLM is allowed to reason and where deterministic verification must take over**.

For citations, create an immutable citation registry. Every retrieved paper should get an internal ID and metadata such as:

```json
{
  "source_id": "SRC_003",
  "title": "...",
  "authors": ["..."],
  "year": 2024,
  "doi": "10.xxxx/xxxx",
  "openalex_id": "...",
  "url": "...",
  "retrieved_from": "openalex"
}
```

The Report Agent should be allowed to output `[SRC_003]`; your application—not the LLM—turns that into the bibliography. Any source ID absent from the registry should fail validation. Crossref can independently verify DOI metadata. This follows the broader evidence-first approach of PaperQA2 and newer citation-verification agents. citeturn373126academia4turn965535search3turn646982search24

For experimental results, serialize the raw SciPy/statsmodels result into structured state and make that state read-only to later language agents. If a calculation was never executed, the Report Agent should be forced to say **“not computed”**, not fill in a plausible number.

To reduce p-hacking, pre-register one primary hypothesis and its test **before** the Experiment Agent sees the outcome. Do not let the agent repeatedly try different predictors until `p < 0.05`. If you allow multiple hypotheses, apply an appropriate multiple-testing correction such as Holm or Benjamini–Hochberg, or clearly label secondary analyses exploratory. POPPER is valuable here because it explicitly addresses sequential hypothesis testing and Type-I error rather than treating repeated experiments as harmless. citeturn105450search1

For OLS, report coefficients/effect sizes, confidence intervals and p-values together. Run basic residual/heteroskedasticity diagnostics, and consider robust HC3 standard errors if diagnostics indicate heteroskedasticity. More importantly, make the Critic reject language such as **“study time causes better grades”** when the dataset only supports observational association.

Store the dataset hash, test name, variable names, analysis parameters, software/library versions and random seed where randomness exists. This makes a research run reproducible rather than merely conversational.

Your compact evaluation suite should measure:

| Component | MVP metric |
|---|---|
| Literature | **Citation validity rate:** resolving references / generated references |
| Literature | Evidence support on ~10 QASPER/SciFact examples |
| Hypothesis | Schema-valid and testable hypotheses; small HypoData/ResearchBench sample |
| Data | Exact row/column/missing-value values versus known unit-test fixtures |
| Experiment | Numerical equality/tolerance against manually computed test cases |
| Critic | Detection of injected false p-values, causal claims and fake DOI references |
| Report | Percentage of numeric claims traceable to `experiment_results` |
| End-to-end | Successful-run rate, number of revisions, latency and API cost |

QASPER, SciFact, HypoData, ResearchBench and ScienceAgentBench give you formal benchmark material, but **five to ten carefully chosen smoke tests are enough for a certification MVP**. Full benchmark execution would become another project in itself. citeturn603918search0turn603918search2turn603918search5turn172463search5turn603918search4

The final stack I would commit to is:

| Layer | Choice |
|---|---|
| Orchestration | **LangGraph** |
| Backend | **FastAPI** |
| Agent contracts | **Pydantic structured schemas** |
| Primary LLM | **Gemini 3.8 Flash if Google alignment matters; otherwise Groq GPT-OSS 20B or GPT-6 Luna** |
| Literature | **OpenAlex + Crossref** |
| Data/statistics | **pandas + NumPy + SciPy + statsmodels** |
| Persistence | **SQLite** |
| Live updates | **SSE** |
| Frontend | **Next.js + React Flow** |
| Primary demo data | **UCI Student Performance** |
| Local fallback | **Qwen3-8B; GPT-OSS 20B where ~16 GB memory is available** |
| Training | **None** |

This gives you genuine Agentic AI rather than seven wrappers around prompts: there is shared state, parallel work, tool use, deterministic experimentation, evidence provenance and a conditional critique loop. It is also narrow enough to finish in a week.

The strongest resources to open first are [Deep Research Agent](https://github.com/ganesh0189/deep-research-agent) for LangGraph/FastAPI/SSE structure, [PaperQA2](https://github.com/Future-House/paper-qa) for evidence-grounded literature handling, [Open Coscientist](https://github.com/jataware/open-coscientist) for hypothesis/reflection patterns, [Agent Laboratory](https://github.com/SamuelSchmidgall/AgentLaboratory) for research-stage decomposition, [AI Scientist v3](https://github.com/SakanaAI/AI-Scientist-v3) for experiment-artifact discipline, and [UCI Student Performance](https://archive.ics.uci.edu/dataset/320/student%2Bperformance) as the dataset you actually demonstrate. Their respective architectures and data characteristics align closely with the reusable parts of your project without requiring you to reproduce their full complexity. citeturn646982search0turn748515search4turn748515search6turn748515search5turn748515search2turn339611search0

The project becomes substantially weaker if you spend the week chasing more repositories, models or datasets. You already have enough evidence and reusable material to start. The technically meaningful next step is implementation: build the graph, make one dataset flow through it correctly, and make the Critic catch a deliberately planted statistical or citation error. That demonstration will tell an evaluator far more about your understanding of agentic systems than twenty integrations ever will.