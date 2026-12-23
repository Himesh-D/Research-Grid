"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import {
  ApiClientError,
  createResearchSession,
  serializeLiteratureScopeForApi,
  serializeVariablesForApi,
  startResearchSession,
  uploadReferenceDocument,
  uploadTabularDataset,
} from "@/lib/api";
import {
  getFileExtension,
  isReferenceFile,
  isTabularFile,
  parseTabularDataset,
} from "@/lib/datasetParser";
import { loadResearchDraft, saveResearchDraft } from "@/lib/draftStorage";
import { cn, formatBytes } from "@/lib/utils";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import type {
  AnalysisPlanConfig,
  LiteratureScopeConfig,
  MissingValueStrategy,
  MultipleComparisonMethod,
  ReferenceDocumentItem,
  StudyType,
  TabularDatasetPreview,
  TailMode,
  VariableSelection,
} from "@/types/research";

const STUDY_TYPES: readonly StudyType[] = [
  "Correlational",
  "Comparative",
  "Predictive",
  "Exploratory",
];

const DOMAIN_OPTIONS = [
  "Education",
  "Healthcare",
  "Environment",
  "Agriculture",
  "Engineering",
  "Social Science",
  "Economics",
  "Other",
] as const;

type DomainOption = (typeof DOMAIN_OPTIONS)[number];

const MAX_OBJECTIVES = 5;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const EMPTY_VARIABLES: VariableSelection = {
  correlationalVars: [],
  outcomeVar: "",
  groupingVar: "",
  predictorVars: [],
  controlVars: [],
};

function FieldErrorText({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-1.5 flex items-center gap-1.5 text-[12px]"
      style={{ color: "var(--rg-status-failed-text)" }}
    >
      <XCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export default function NewResearchPage() {
  const router = useRouter();
  // 01 Question and Domain
  const [title, setTitle] = useState("");
  const [studyType, setStudyType] = useState<StudyType | "">("");
  const [studyTypeOpen, setStudyTypeOpen] = useState(false);
  const studyTypeRef = useRef<HTMLDivElement | null>(null);

  const [question, setQuestion] = useState("");
  const [domain, setDomain] = useState<DomainOption | "">("");
  const [customDomain, setCustomDomain] = useState("");
  const [domainOpen, setDomainOpen] = useState(false);
  const [domainQuery, setDomainQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const domainContainerRef = useRef<HTMLDivElement | null>(null);
  const domainSearchRef = useRef<HTMLInputElement | null>(null);

  // 02 Objectives and Instructions
  const [objectives, setObjectives] = useState<string[]>([""]);
  const [instructions, setInstructions] = useState("");

  // 03 Data and Variables
  const [uploadOwnData, setUploadOwnData] = useState(true);
  const [tabularFile, setTabularFile] = useState<File | null>(null);
  const [datasetPreview, setDatasetPreview] =
    useState<TabularDatasetPreview | null>(null);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [referenceDocs, setReferenceDocs] = useState<
    Array<ReferenceDocumentItem & { file: File }>
  >([]);
  const [isDragging, setIsDragging] = useState(false);
  const [variables, setVariables] = useState<VariableSelection>(EMPTY_VARIABLES);

  // 04 Scope and Analysis (two collapsed rows)
  const [litScopeOpen, setLitScopeOpen] = useState(false);
  const [literatureScope, setLiteratureScope] = useState<LiteratureScopeConfig>({
    keywords: "",
    yearFrom: "",
    yearTo: "",
    excludedSources: "",
  });

  const [analysisPlanOpen, setAnalysisPlanOpen] = useState(false);
  const [analysisPlan, setAnalysisPlan] = useState<AnalysisPlanConfig>({
    significanceLevel: "0.05",
    tailMode: "two-tailed",
    missingValues: "drop rows",
    multipleComparison: "Benjamini-Hochberg",
  });

  // Draft & Submission State
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [draftWarning, setDraftWarning] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedOnlyState, setSavedOnlyState] = useState<{
    sessionId: string;
    message: string;
  } | null>(null);
  const [initialisedSession, setInitialisedSession] = useState<{
    sessionId: string;
    title: string;
  } | null>(null);

  // Restore saved draft on mount
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const loaded = await loadResearchDraft();
        if (!active || !loaded.draft) return;

        const d = loaded.draft;
        setTitle(d.title ?? "");
        setStudyType(d.studyType ?? "");
        setQuestion(d.question ?? "");
        setDomain((d.domain as DomainOption | "") ?? "");
        setCustomDomain(d.customDomain ?? "");
        setObjectives(
          Array.isArray(d.objectives) && d.objectives.length > 0
            ? d.objectives
            : [""]
        );
        setInstructions(d.instructions ?? "");
        setUploadOwnData(Boolean(d.uploadOwnData));
        setVariables(d.variables ?? EMPTY_VARIABLES);
        if (d.literatureScope) setLiteratureScope(d.literatureScope);
        if (d.analysisPlan) setAnalysisPlan(d.analysisPlan);

        if (loaded.tabularFile) {
          setTabularFile(loaded.tabularFile);
          try {
            const parsed = await parseTabularDataset(
              loaded.tabularFile,
              d.selectedSheet ?? undefined
            );
            if (active) setDatasetPreview(parsed);
          } catch (err) {
            if (active) {
              setDatasetError(
                err instanceof Error ? err.message : "Could not restore dataset preview."
              );
            }
          }
        }

        if (loaded.referenceFiles.length > 0) {
          setReferenceDocs(
            loaded.referenceFiles.map(({ id, file }) => ({
              id,
              filename: file.name,
              sizeBytes: file.size,
              extension: (getFileExtension(file.name) as "pdf" | "docx" | "txt") || "txt",
              file,
            }))
          );
        }

        if (loaded.filesMissing) {
          setDraftWarning(
            "Draft inputs were restored, but saved files could not be recovered. Please upload your files again."
          );
        } else {
          setDraftNotice(`Draft restored (${new Date(d.savedAt).toLocaleTimeString()}).`);
        }
      } catch {
        // Ignore draft restore errors
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Close dropdowns on outside click / Escape
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (
        domainContainerRef.current &&
        !domainContainerRef.current.contains(event.target as Node)
      ) {
        setDomainOpen(false);
      }
      if (
        studyTypeRef.current &&
        !studyTypeRef.current.contains(event.target as Node)
      ) {
        setStudyTypeOpen(false);
      }
    }
    function handleEsc(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setDomainOpen(false);
        setStudyTypeOpen(false);
      }
    }
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (domainOpen) {
      window.setTimeout(() => domainSearchRef.current?.focus(), 20);
    }
  }, [domainOpen]);

  const filteredDomains = useMemo(() => {
    const q = domainQuery.trim().toLowerCase();
    if (!q) return [...DOMAIN_OPTIONS];
    return DOMAIN_OPTIONS.filter((opt) => opt.toLowerCase().includes(q));
  }, [domainQuery]);

  const resolvedDomain = domain === "Other" ? customDomain.trim() : domain;
  const cleanedObjectives = useMemo(
    () => objectives.map((o) => o.trim()).filter((o) => o.length > 0),
    [objectives]
  );

  // Required checks for Summary checklist & Review button enablement
  const hasTitle = title.trim().length >= 3;
  const hasStudyType = studyType !== "";
  const hasQuestion = question.trim().length >= 10;
  const hasDomain =
    domain !== "" && (domain !== "Other" || customDomain.trim().length >= 2);
  const hasObjectives = cleanedObjectives.length >= 1;
  const hasValidDataset =
    !uploadOwnData ||
    Boolean(
      tabularFile &&
        datasetPreview &&
        !datasetError &&
        datasetPreview.rowCount > 0 &&
        datasetPreview.columnCount > 0
    );

  const hasRequiredVariables = useMemo(() => {
    if (!uploadOwnData) return true;
    if (!datasetPreview) return false;
    if (studyType === "Correlational") {
      return variables.correlationalVars.length >= 2;
    }
    if (studyType === "Comparative") {
      return Boolean(variables.outcomeVar && variables.groupingVar);
    }
    if (studyType === "Predictive") {
      return Boolean(variables.outcomeVar && variables.predictorVars.length >= 1);
    }
    return true; // Exploratory or not yet selected
  }, [uploadOwnData, datasetPreview, studyType, variables]);

  const checklist = useMemo(() => {
    const items: Array<{ id: string; label: string; done: boolean }> = [
      { id: "title", label: "Title", done: hasTitle },
      { id: "studyType", label: "Study type selected", done: hasStudyType },
      { id: "question", label: "Research Statement", done: hasQuestion },
      { id: "domain", label: "Domain selected", done: hasDomain },
      { id: "objectives", label: "At least one main objective", done: hasObjectives },
    ];

    if (uploadOwnData) {
      items.push({
        id: "dataset",
        label: "Valid dataset loaded",
        done: hasValidDataset,
      });
      if (
        studyType === "Correlational" ||
        studyType === "Comparative" ||
        studyType === "Predictive"
      ) {
        items.push({
          id: "variables",
          label: "Required variables assigned",
          done: hasRequiredVariables,
        });
      }
    }

    return items;
  }, [
    hasTitle,
    hasStudyType,
    hasQuestion,
    hasDomain,
    hasObjectives,
    uploadOwnData,
    hasValidDataset,
    studyType,
    hasRequiredVariables,
  ]);

  const completedChecklistCount = checklist.filter((i) => i.done).length;
  const allRequiredReady = completedChecklistCount === checklist.length;

  function handleDomainSelect(option: DomainOption) {
    setDomain(option);
    setDomainOpen(false);
    setDomainQuery("");
  }

  function handleDomainKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredDomains.length === 0 ? 0 : (prev + 1) % filteredDomains.length
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredDomains.length === 0
          ? 0
          : (prev - 1 + filteredDomains.length) % filteredDomains.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredDomains[highlightedIndex];
      if (target) handleDomainSelect(target);
    }
  }

  function updateObjective(index: number, value: string) {
    setObjectives((prev) => prev.map((item, i) => (i === index ? value : item)));
  }

  function addObjective() {
    if (objectives.length >= MAX_OBJECTIVES) return;
    setObjectives((prev) => [...prev, ""]);
  }

  function removeObjective(index: number) {
    if (objectives.length <= 1) return;
    setObjectives((prev) => prev.filter((_, i) => i !== index));
  }

  async function processUploadedFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setDatasetError(null);
    setDraftWarning(null);

    const files = Array.from(fileList);
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        setDatasetError(
          `"${file.name}" (${formatBytes(file.size)}) exceeds the 20 MB limit.`
        );
        continue;
      }

      if (isTabularFile(file.name)) {
        try {
          const parsed = await parseTabularDataset(file);
          setTabularFile(file);
          setDatasetPreview(parsed);
          setVariables(EMPTY_VARIABLES);
          setDatasetError(null);
        } catch (err) {
          setTabularFile(file);
          setDatasetPreview(null);
          setVariables(EMPTY_VARIABLES);
          setDatasetError(
            err instanceof Error
              ? err.message
              : `Unable to read "${file.name}".`
          );
        }
      } else if (isReferenceFile(file.name)) {
        const ext = getFileExtension(file.name) as "pdf" | "docx" | "txt";
        setReferenceDocs((prev) => {
          if (prev.some((d) => d.filename === file.name && d.sizeBytes === file.size)) {
            return prev;
          }
          return [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              filename: file.name,
              sizeBytes: file.size,
              extension: ext,
              file,
            },
          ];
        });
      } else {
        setDatasetError(
          `Unsupported file "${file.name}". Accepted formats: CSV, TSV, XLSX, JSON, PDF, DOCX, TXT.`
        );
      }
    }
  }

  async function handleSheetChange(sheetName: string) {
    if (!tabularFile) return;
    setDatasetError(null);
    try {
      const parsed = await parseTabularDataset(tabularFile, sheetName);
      setDatasetPreview(parsed);
      setVariables(EMPTY_VARIABLES);
    } catch (err) {
      setDatasetError(
        err instanceof Error ? err.message : "Could not read selected sheet."
      );
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    void processUploadedFiles(event.target.files);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    void processUploadedFiles(event.dataTransfer.files);
  }

  // Enforce: a column cannot hold two roles
  function assignSingleRole(role: "outcomeVar" | "groupingVar", col: string) {
    setVariables((prev) => ({
      ...prev,
      outcomeVar: role === "outcomeVar" ? col : prev.outcomeVar === col ? "" : prev.outcomeVar,
      groupingVar: role === "groupingVar" ? col : prev.groupingVar === col ? "" : prev.groupingVar,
      correlationalVars: prev.correlationalVars.filter((c) => c !== col),
      predictorVars: prev.predictorVars.filter((c) => c !== col),
      controlVars: prev.controlVars.filter((c) => c !== col),
    }));
  }

  function toggleMultiRole(
    role: "correlationalVars" | "predictorVars" | "controlVars",
    col: string
  ) {
    setVariables((prev) => {
      const exists = prev[role].includes(col);
      if (exists) {
        return {
          ...prev,
          [role]: prev[role].filter((c) => c !== col),
        };
      }
      return {
        ...prev,
        outcomeVar: prev.outcomeVar === col ? "" : prev.outcomeVar,
        groupingVar: prev.groupingVar === col ? "" : prev.groupingVar,
        correlationalVars:
          role === "correlationalVars"
            ? [...prev.correlationalVars, col]
            : prev.correlationalVars.filter((c) => c !== col),
        predictorVars:
          role === "predictorVars"
            ? [...prev.predictorVars, col]
            : prev.predictorVars.filter((c) => c !== col),
        controlVars:
          role === "controlVars"
            ? [...prev.controlVars, col]
            : prev.controlVars.filter((c) => c !== col),
      };
    });
  }

  async function handleSaveDraft() {
    setDraftNotice(null);
    setDraftWarning(null);

    const { filesSaved } = await saveResearchDraft(
      {
        title,
        studyType,
        question,
        domain,
        customDomain,
        objectives,
        instructions,
        uploadOwnData,
        selectedSheet: datasetPreview?.selectedSheet ?? null,
        variables,
        literatureScope,
        analysisPlan,
        savedAt: new Date().toISOString(),
        tabularFileMeta: tabularFile
          ? { name: tabularFile.name, size: tabularFile.size, type: tabularFile.type }
          : null,
        referenceFilesMeta: referenceDocs.map((d) => ({
          id: d.id,
          filename: d.filename,
          sizeBytes: d.sizeBytes,
          extension: d.extension,
          mimeType: d.file.type,
        })),
      },
      tabularFile,
      referenceDocs.map((d) => ({ id: d.id, file: d.file }))
    );

    if (filesSaved) {
      setDraftNotice("Draft saved.");
    } else {
      setDraftWarning(
        "Inputs were saved, but files could not be stored in your browser. Please upload them again if you leave."
      );
    }
  }

  async function handleReviewAndNavigate() {
    if (isSubmitting || !allRequiredReady || !studyType) return;

    setIsSubmitting(true);
    setSubmitError(null);
    setSavedOnlyState(null);

    try {
      let datasetId: string | null = null;
      if (uploadOwnData && tabularFile) {
        const uploaded = await uploadTabularDataset(
          tabularFile,
          datasetPreview?.selectedSheet
        );
        datasetId = uploaded.dataset_id;
      }

      const alphaNum = Number.parseFloat(analysisPlan.significanceLevel);
      const validAlpha =
        Number.isFinite(alphaNum) && alphaNum > 0 && alphaNum < 1 ? alphaNum : 0.05;

      const created = await createResearchSession({
        title: title.trim(),
        study_type: studyType,
        research_question: question.trim(),
        domain: resolvedDomain,
        objectives: cleanedObjectives,
        user_context: instructions.trim() ? instructions.trim() : null,
        dataset_id: datasetId,
        selected_sheet: datasetPreview?.selectedSheet ?? null,
        reference_document_ids: [],
        variables: uploadOwnData ? serializeVariablesForApi(studyType, variables) : null,
        literature_scope: serializeLiteratureScopeForApi(literatureScope),
        analysis_plan: {
          significance_level: validAlpha,
          tail_mode: analysisPlan.tailMode,
          missing_values: analysisPlan.missingValues,
          multiple_comparison: analysisPlan.multipleComparison,
        },
      });

      router.push(`/workspace?sessionId=${encodeURIComponent(created.session_id)}`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Could not create research session. Your form inputs have been retained."
      );
      setIsSubmitting(false);
    }
  }

  async function handleConfirmAndStart() {
    if (isSubmitting || !allRequiredReady || !studyType) return;

    setIsSubmitting(true);
    setSubmitError(null);
    setSavedOnlyState(null);

    let createdSessionId: string | null = null;

    try {
      let datasetId: string | null = null;
      if (uploadOwnData && tabularFile) {
        const uploaded = await uploadTabularDataset(
          tabularFile,
          datasetPreview?.selectedSheet
        );
        datasetId = uploaded.dataset_id;
      }

      const refIds: string[] = [];
      for (const doc of referenceDocs) {
        const uploadedDoc = await uploadReferenceDocument(doc.file);
        refIds.push(uploadedDoc.document_id);
      }

      const alphaNum = Number.parseFloat(analysisPlan.significanceLevel);
      const validAlpha =
        Number.isFinite(alphaNum) && alphaNum > 0 && alphaNum < 1 ? alphaNum : 0.05;

      const created = await createResearchSession({
        title: title.trim(),
        study_type: studyType,
        research_question: question.trim(),
        domain: resolvedDomain,
        objectives: cleanedObjectives,
        user_context: instructions.trim() ? instructions.trim() : null,
        dataset_id: datasetId,
        selected_sheet: datasetPreview?.selectedSheet ?? null,
        reference_document_ids: refIds,
        variables: uploadOwnData ? serializeVariablesForApi(studyType, variables) : null,
        literature_scope: serializeLiteratureScopeForApi(literatureScope),
        analysis_plan: {
          significance_level: validAlpha,
          tail_mode: analysisPlan.tailMode,
          missing_values: analysisPlan.missingValues,
          multiple_comparison: analysisPlan.multipleComparison,
        },
      });

      createdSessionId = created.session_id;

      const started = await startResearchSession(created.session_id);
      if (started.status === "RUNNING" || started.status === "PENDING") {
        setReviewOpen(false);
        setInitialisedSession({
          sessionId: started.session_id,
          title: title.trim(),
        });
      } else {
        setSavedOnlyState({
          sessionId: created.session_id,
          message: `Research saved, not yet started (status: ${started.status}).`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "An unexpected error occurred while starting your research.";

      if (createdSessionId) {
        setSavedOnlyState({
          sessionId: createdSessionId,
          message: `Research saved, not yet started. ${msg}`,
        });
      } else {
        setSubmitError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] px-3.5 py-2.5 text-[13.5px] text-[var(--rg-input-text)] placeholder:text-[var(--rg-input-placeholder)] transition-colors focus:border-[var(--rg-input-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--rg-accent-soft)]";

  const availableColumns = datasetPreview?.columns ?? [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="rg-page-title text-[var(--rg-text-primary)]">
          New Research
        </h1>
        <p className="mt-1 text-[13.5px] text-[var(--rg-text-secondary)]">
          Define your research question, domain, objectives, and dataset before
          launching the seven-agent workflow.
        </p>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Numbered Sections 01–04 */}
        <div className="rg-stagger space-y-5 lg:col-span-8">
          {/* ===================================================
              01 QUESTION AND DOMAIN
              =================================================== */}
          <section
            aria-labelledby="section-01-heading"
            className={cn(
              "rg-surface-card relative rounded-xl p-6",
              studyTypeOpen || domainOpen ? "z-40" : "z-20"
            )}
          >
            <div className="mb-4 flex items-center gap-2.5">
              <span className="inline-flex h-6 items-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-2 font-mono text-[11px] font-semibold text-[var(--rg-accent)]">
                01
              </span>
              <h2
                id="section-01-heading"
                className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
              >
                Question and Domain
              </h2>
            </div>

            <div className="space-y-4">
              {/* Title * & Study Type * */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="research-title"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--rg-label-text)]"
                  >
                    Title{" "}
                    <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                  </label>
                  <input
                    id="research-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Short title for this study"
                    className={inputClass}
                  />
                </div>

                {/* Study Type * Dropdown */}
                <div ref={studyTypeRef} className="relative">
                  <label
                    htmlFor="study-type-trigger"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--rg-label-text)]"
                  >
                    Study type{" "}
                    <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                  </label>
                  <button
                    id="study-type-trigger"
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={studyTypeOpen}
                    onClick={() => setStudyTypeOpen((prev) => !prev)}
                    className={cn(
                      inputClass,
                      "flex items-center justify-between text-left"
                    )}
                  >
                    <span
                      className={
                        studyType
                          ? "text-[var(--rg-input-text)]"
                          : "text-[var(--rg-input-placeholder)]"
                      }
                    >
                      {studyType || "Select study type…"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[var(--rg-text-tertiary)] transition-transform",
                        studyTypeOpen && "rotate-180"
                      )}
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence>
                    {studyTypeOpen ? (
                      <motion.ul
                        role="listbox"
                        aria-label="Study type"
                        initial={{ opacity: 0, y: -4, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -3, scale: 0.99 }}
                        transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-[8px] border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
                      >
                        {STUDY_TYPES.map((opt) => {
                          const isSelected = studyType === opt;
                          return (
                            <li key={opt} role="option" aria-selected={isSelected}>
                              <button
                                type="button"
                                onClick={() => {
                                  setStudyType(opt);
                                  setStudyTypeOpen(false);
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between rounded-[5px] px-2.5 py-2 text-left text-[13px] transition-colors",
                                  isSelected
                                    ? "bg-[var(--rg-accent-soft)] font-semibold text-[var(--rg-text)]"
                                    : "text-[var(--rg-text)] hover:bg-[var(--rg-elevated)]"
                                )}
                              >
                                <span>{opt}</span>
                                {isSelected ? (
                                  <Check
                                    className="h-3.5 w-3.5 text-[var(--rg-accent)]"
                                    strokeWidth={2.2}
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </button>
                            </li>
                          );
                        })}
                      </motion.ul>
                    ) : null}
                  </AnimatePresence>
                </div>
              </div>

              {/* Research Statement * */}
              <div>
                <label
                  htmlFor="research-question"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--rg-label-text)]"
                >
                  Research Statement{" "}
                  <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                </label>
                <textarea
                  id="research-question"
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Example: Is weekly study time significantly associated with final mathematics grade after accounting for absences?"
                  className={inputClass}
                />
                <p className="mt-1.5 text-[12px] text-[var(--rg-text-tertiary)]">
                  Name the outcome, the factor and the group studied.
                </p>
              </div>

              {/* Searchable Domain * Dropdown */}
              <div ref={domainContainerRef} className="relative">
                <label
                  htmlFor="domain-trigger"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--rg-label-text)]"
                >
                  Domain{" "}
                  <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                </label>
                <button
                  id="domain-trigger"
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={domainOpen}
                  onClick={() => {
                    setDomainOpen((prev) => !prev);
                    setHighlightedIndex(0);
                  }}
                  className={cn(
                    inputClass,
                    "flex items-center justify-between text-left"
                  )}
                >
                  <span
                    className={
                      domain
                        ? "text-[var(--rg-input-text)]"
                        : "text-[var(--rg-input-placeholder)]"
                    }
                  >
                    {domain || "Select a research domain…"}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-[var(--rg-text-tertiary)] transition-transform",
                      domainOpen && "rotate-180"
                    )}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {domainOpen ? (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -3, scale: 0.99 }}
                      transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-[8px] border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] shadow-[0_10px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.48)]"
                    >
                      <div className="relative border-b border-[var(--rg-border)] bg-[var(--rg-elevated)]/40 p-2">
                        <Search
                          className="pointer-events-none absolute left-4.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--rg-muted)]"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        <label htmlFor="domain-search" className="sr-only">
                          Filter domains
                        </label>
                        <input
                          ref={domainSearchRef}
                          id="domain-search"
                          type="text"
                          value={domainQuery}
                          onChange={(e) => {
                            setDomainQuery(e.target.value);
                            setHighlightedIndex(0);
                          }}
                          onKeyDown={handleDomainKeyDown}
                          placeholder="Search domains..."
                          className="h-8 w-full rounded-[5px] border border-[var(--rg-border)] bg-[var(--rg-surface)] pl-8 pr-3 text-[12.5px] text-[var(--rg-text)] placeholder:text-[var(--rg-muted)] focus:border-[var(--rg-accent)] focus:outline-none"
                        />
                      </div>

                      <ul
                        role="listbox"
                        aria-label="Research domains"
                        className="max-h-60 overflow-y-auto p-1"
                      >
                        {filteredDomains.length === 0 ? (
                          <li className="px-3 py-2.5 text-[12px] text-[var(--rg-muted)]">
                            No matching domains. Choose &ldquo;Other&rdquo; to enter
                            a custom domain.
                          </li>
                        ) : (
                          filteredDomains.map((opt, idx) => {
                            const isSelected = domain === opt;
                            const isHighlighted = idx === highlightedIndex;
                            return (
                              <li key={opt} role="option" aria-selected={isSelected}>
                                <button
                                  type="button"
                                  onClick={() => handleDomainSelect(opt)}
                                  onMouseEnter={() => setHighlightedIndex(idx)}
                                  className={cn(
                                    "flex w-full items-center justify-between rounded-[5px] px-2.5 py-2 text-left text-[13px] transition-colors",
                                    isSelected
                                      ? "bg-[var(--rg-accent-soft)] font-semibold text-[var(--rg-text)]"
                                      : isHighlighted
                                        ? "bg-[var(--rg-elevated)] text-[var(--rg-text)]"
                                        : "text-[var(--rg-text)]"
                                  )}
                                >
                                  <span>{opt}</span>
                                  {isSelected ? (
                                    <Check
                                      className="h-3.5 w-3.5 text-[var(--rg-accent)]"
                                      strokeWidth={2.2}
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                {domain === "Other" ? (
                  <div className="mt-3">
                    <label
                      htmlFor="custom-domain"
                      className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]"
                    >
                      Specify domain{" "}
                      <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                    </label>
                    <input
                      id="custom-domain"
                      type="text"
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                      placeholder="e.g., Materials Science"
                      className={inputClass}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* ===================================================
              02 OBJECTIVES AND INSTRUCTIONS
              =================================================== */}
          <section
            aria-labelledby="section-02-heading"
            className="rg-surface-card rounded-xl p-6"
          >
            <div className="mb-4 flex items-center gap-2.5">
              <span className="inline-flex h-6 items-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-2 font-mono text-[11px] font-semibold text-[var(--rg-accent)]">
                02
              </span>
              <h2
                id="section-02-heading"
                className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
              >
                Objectives and Instructions
              </h2>
            </div>

            <div className="space-y-4">
              {/* Main Objectives (1 to 5) * */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="text-[13px] font-medium text-[var(--rg-label-text)]">
                    Main objectives (up to {MAX_OBJECTIVES}){" "}
                    <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={addObjective}
                    disabled={objectives.length >= MAX_OBJECTIVES}
                    className="rg-btn-secondary inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[12px] font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    Add objective
                  </button>
                </div>

                <div className="space-y-2">
                  {objectives.map((obj, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-center font-mono text-[11px] text-[var(--rg-text-tertiary)]">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <label htmlFor={`objective-${idx}`} className="sr-only">
                        Objective {idx + 1}
                      </label>
                      <input
                        id={`objective-${idx}`}
                        type="text"
                        value={obj}
                        onChange={(e) => updateObjective(idx, e.target.value)}
                        placeholder={`Objective ${idx + 1}`}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => removeObjective(idx)}
                        disabled={objectives.length <= 1}
                        aria-label={`Remove objective ${idx + 1}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] text-[var(--rg-text-secondary)] transition-colors hover:border-[var(--rg-status-failed-border)] hover:text-[var(--rg-status-failed-text)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Additional Instructions */}
              <div>
                <label
                  htmlFor="additional-instructions"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--rg-label-text)]"
                >
                  Additional instructions
                </label>
                <textarea
                  id="additional-instructions"
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Known missing-value codes or methodological constraints..."
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* ===================================================
              03 DATA AND VARIABLES
              =================================================== */}
          <section
            aria-labelledby="section-03-heading"
            className="rg-surface-card rounded-xl p-6"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 items-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-2 font-mono text-[11px] font-semibold text-[var(--rg-accent)]">
                  03
                </span>
                <h2
                  id="section-03-heading"
                  className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
                >
                  Data and Variables
                </h2>
              </div>

              <div className="flex items-center gap-2.5">
                <span
                  id="upload-toggle-label"
                  className="text-[12.5px] font-medium text-[var(--rg-label-text)]"
                >
                  Upload my own data
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={uploadOwnData}
                  aria-labelledby="upload-toggle-label"
                  onClick={() => setUploadOwnData((prev) => !prev)}
                  className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
                  style={{
                    backgroundColor: uploadOwnData
                      ? "var(--rg-accent)"
                      : "var(--rg-input-bg)",
                    borderColor: uploadOwnData
                      ? "var(--rg-accent)"
                      : "var(--rg-input-border)",
                  }}
                >
                  <span
                    className={cn(
                      "inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform",
                      uploadOwnData ? "translate-x-5.5" : "translate-x-0.5"
                    )}
                  />
                </button>
              </div>
            </div>

            {uploadOwnData ? (
              <div className="space-y-5">
                {/* Dropzone */}
                <label
                  htmlFor="data-file-input"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors"
                  style={{
                    backgroundColor: isDragging
                      ? "var(--rg-option-selected-bg)"
                      : "var(--rg-dropzone-bg)",
                    borderColor: isDragging
                      ? "var(--rg-option-selected-border)"
                      : "var(--rg-dropzone-border)",
                  }}
                >
                  <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-accent)]">
                    {tabularFile ? (
                      <FileSpreadsheet className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
                    ) : (
                      <Upload className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
                    )}
                  </div>
                  <span className="text-[13.5px] font-semibold text-[var(--rg-text-primary)]">
                    Drop a data file here, or click to browse
                  </span>
                  <span className="mt-1 text-[12px] text-[var(--rg-text-secondary)]">
                    Tabular dataset (CSV, TSV, XLSX, JSON) and reference documents
                    (PDF, DOCX, TXT) up to 20 MB each
                  </span>
                  <input
                    id="data-file-input"
                    type="file"
                    multiple
                    accept=".csv,.tsv,.xlsx,.json,.pdf,.docx,.txt,text/csv,text/tab-separated-values,application/json,application/pdf,text/plain"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <FieldErrorText message={datasetError} />

                {/* Tabular Dataset Preview (Column Name, Detected Type, Missing Count + XLSX Sheet Picker) */}
                {datasetPreview && !datasetError ? (
                  <div className="space-y-3 rounded-xl border border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate font-mono text-[12.5px] font-semibold text-[var(--rg-text-primary)]">
                        {datasetPreview.filename}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--rg-text-secondary)]">
                        <span>{formatBytes(datasetPreview.sizeBytes)}</span>
                        <span>·</span>
                        <span>{datasetPreview.rowCount} rows</span>
                        <span>·</span>
                        <span>{datasetPreview.columnCount} columns</span>
                      </div>
                    </div>

                    {/* XLSX Sheet Picker */}
                    {datasetPreview.sheetNames.length > 1 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="xlsx-sheet-select"
                          className="text-[12px] font-medium text-[var(--rg-label-text)]"
                        >
                          Sheet:
                        </label>
                        <SelectDropdown
                          id="xlsx-sheet-select"
                          size="sm"
                          value={datasetPreview.selectedSheet ?? ""}
                          onChange={(val) => void handleSheetChange(val)}
                          options={datasetPreview.sheetNames.map((s) => ({
                            value: s,
                            label: s,
                          }))}
                        />
                      </div>
                    ) : null}

                    {/* Column Schema Table (Column Name, Detected Type, Missing Count) */}
                    <div className="overflow-x-auto rounded-lg border border-[var(--rg-border)]">
                      <table className="min-w-full divide-y divide-[var(--rg-border)] text-[12px]">
                        <thead className="bg-[var(--rg-surface-subtle)]">
                          <tr>
                            <th className="px-3 py-2 text-left font-mono text-[11px] font-semibold text-[var(--rg-text-primary)]">
                              Column
                            </th>
                            <th className="px-3 py-2 text-left font-mono text-[11px] font-semibold text-[var(--rg-text-primary)]">
                              Detected Type
                            </th>
                            <th className="px-3 py-2 text-left font-mono text-[11px] font-semibold text-[var(--rg-text-primary)]">
                              Missing
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--rg-border)]">
                          {datasetPreview.columns.map((col) => (
                            <tr key={col.name}>
                              <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] font-medium text-[var(--rg-text-primary)]">
                                {col.name}
                              </td>
                              <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] text-[var(--rg-accent-cyan)]">
                                {col.detectedType}
                              </td>
                              <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11.5px] text-[var(--rg-text-secondary)]">
                                {col.missingCount}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}

                {/* Extra Reference Documents (PDF, DOCX, TXT) */}
                {referenceDocs.length > 0 ? (
                  <div className="space-y-2 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3.5">
                    <div className="text-[12px] font-medium text-[var(--rg-label-text)]">
                      Reference documents (not counted as tabular dataset)
                    </div>
                    <ul className="space-y-1.5">
                      {referenceDocs.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-input-bg)] px-3 py-1.5 text-[12px]"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText
                              className="h-3.5 w-3.5 shrink-0 text-[var(--rg-accent-cyan)]"
                              aria-hidden="true"
                            />
                            <span className="truncate font-mono text-[var(--rg-text-primary)]">
                              {doc.filename}
                            </span>
                            <span className="shrink-0 font-mono text-[10.5px] text-[var(--rg-text-tertiary)]">
                              {formatBytes(doc.sizeBytes)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setReferenceDocs((prev) =>
                                prev.filter((item) => item.id !== doc.id)
                              )
                            }
                            aria-label={`Remove ${doc.filename}`}
                            className="text-[var(--rg-text-tertiary)] hover:text-[var(--rg-status-failed-text)]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* Role-Based Variables Selector */}
                {availableColumns.length > 0 ? (
                  <div className="space-y-4 border-t border-[var(--rg-border)] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[13.5px] font-semibold text-[var(--rg-text-primary)]">
                        Variables
                      </h3>
                      <span className="text-[11.5px] text-[var(--rg-text-tertiary)]">
                        {studyType
                          ? `${studyType} study · each column can hold one role`
                          : "Select a Study type in Section 01"}
                      </span>
                    </div>

                    {studyType === "Correlational" ? (
                      <div className="space-y-3">
                        <div>
                          <span className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]">
                            Variables (two or more){" "}
                            <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {availableColumns.map((c) => {
                              const selected = variables.correlationalVars.includes(c.name);
                              const usedElsewhere = variables.controlVars.includes(c.name);
                              return (
                                <button
                                  key={c.name}
                                  type="button"
                                  disabled={usedElsewhere}
                                  onClick={() =>
                                    toggleMultiRole("correlationalVars", c.name)
                                  }
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1 font-mono text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                    selected
                                      ? "border-[var(--rg-option-selected-border)] bg-[var(--rg-option-selected-bg)] font-semibold text-[var(--rg-input-text)]"
                                      : "border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-border-strong)]"
                                  )}
                                >
                                  {c.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]">
                            Controls
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {availableColumns.map((c) => {
                              const selected = variables.controlVars.includes(c.name);
                              const usedElsewhere = variables.correlationalVars.includes(
                                c.name
                              );
                              return (
                                <button
                                  key={c.name}
                                  type="button"
                                  disabled={usedElsewhere}
                                  onClick={() => toggleMultiRole("controlVars", c.name)}
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1 font-mono text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                    selected
                                      ? "border-[var(--rg-option-selected-border)] bg-[var(--rg-option-selected-bg)] font-semibold text-[var(--rg-input-text)]"
                                      : "border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-border-strong)]"
                                  )}
                                >
                                  {c.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {studyType === "Comparative" ? (
                      <div className="space-y-3">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="comp-outcome"
                              className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]"
                            >
                              Outcome{" "}
                              <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                            </label>
                            <SelectDropdown
                              id="comp-outcome"
                              size="lg"
                              fullWidth
                              value={variables.outcomeVar}
                              onChange={(val) => assignSingleRole("outcomeVar", val)}
                              placeholder="Select outcome column..."
                              options={[
                                { value: "", label: "Select outcome column..." },
                                ...availableColumns.map((c) => ({
                                  value: c.name,
                                  label: c.name,
                                  badge: c.detectedType,
                                  disabled:
                                    variables.groupingVar === c.name ||
                                    variables.controlVars.includes(c.name),
                                })),
                              ]}
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="comp-grouping"
                              className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]"
                            >
                              Grouping variable{" "}
                              <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                            </label>
                            <SelectDropdown
                              id="comp-grouping"
                              size="lg"
                              fullWidth
                              value={variables.groupingVar}
                              onChange={(val) => assignSingleRole("groupingVar", val)}
                              placeholder="Select grouping column..."
                              options={[
                                { value: "", label: "Select grouping column..." },
                                ...availableColumns.map((c) => ({
                                  value: c.name,
                                  label: c.name,
                                  badge: c.detectedType,
                                  disabled:
                                    variables.outcomeVar === c.name ||
                                    variables.controlVars.includes(c.name),
                                })),
                              ]}
                            />
                          </div>
                        </div>

                        <div>
                          <span className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]">
                            Controls
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {availableColumns.map((c) => {
                              const selected = variables.controlVars.includes(c.name);
                              const usedElsewhere =
                                variables.outcomeVar === c.name ||
                                variables.groupingVar === c.name;
                              return (
                                <button
                                  key={c.name}
                                  type="button"
                                  disabled={usedElsewhere}
                                  onClick={() => toggleMultiRole("controlVars", c.name)}
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1 font-mono text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                    selected
                                      ? "border-[var(--rg-option-selected-border)] bg-[var(--rg-option-selected-bg)] font-semibold text-[var(--rg-input-text)]"
                                      : "border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-border-strong)]"
                                  )}
                                >
                                  {c.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {studyType === "Predictive" ? (
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="pred-outcome"
                            className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]"
                          >
                            Outcome{" "}
                            <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                          </label>
                          <SelectDropdown
                            id="pred-outcome"
                            size="lg"
                            fullWidth
                            value={variables.outcomeVar}
                            onChange={(val) => assignSingleRole("outcomeVar", val)}
                            placeholder="Select outcome column..."
                            options={[
                              { value: "", label: "Select outcome column..." },
                              ...availableColumns.map((c) => ({
                                value: c.name,
                                label: c.name,
                                badge: c.detectedType,
                                disabled:
                                  variables.predictorVars.includes(c.name) ||
                                  variables.controlVars.includes(c.name),
                              })),
                            ]}
                          />
                        </div>

                        <div>
                          <span className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]">
                            Predictors{" "}
                            <span style={{ color: "var(--rg-status-failed-text)" }}>*</span>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {availableColumns.map((c) => {
                              const selected = variables.predictorVars.includes(c.name);
                              const usedElsewhere =
                                variables.outcomeVar === c.name ||
                                variables.controlVars.includes(c.name);
                              return (
                                <button
                                  key={c.name}
                                  type="button"
                                  disabled={usedElsewhere}
                                  onClick={() => toggleMultiRole("predictorVars", c.name)}
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1 font-mono text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                    selected
                                      ? "border-[var(--rg-option-selected-border)] bg-[var(--rg-option-selected-bg)] font-semibold text-[var(--rg-input-text)]"
                                      : "border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-border-strong)]"
                                  )}
                                >
                                  {c.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="mb-1.5 block text-[12.5px] font-medium text-[var(--rg-label-text)]">
                            Controls
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {availableColumns.map((c) => {
                              const selected = variables.controlVars.includes(c.name);
                              const usedElsewhere =
                                variables.outcomeVar === c.name ||
                                variables.predictorVars.includes(c.name);
                              return (
                                <button
                                  key={c.name}
                                  type="button"
                                  disabled={usedElsewhere}
                                  onClick={() => toggleMultiRole("controlVars", c.name)}
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1 font-mono text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                    selected
                                      ? "border-[var(--rg-option-selected-border)] bg-[var(--rg-option-selected-bg)] font-semibold text-[var(--rg-input-text)]"
                                      : "border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-border-strong)]"
                                  )}
                                >
                                  {c.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {studyType === "Exploratory" ? (
                      <p className="text-[12.5px] text-[var(--rg-text-secondary)]">
                        Exploratory studies do not require pre-assigned variable roles.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-[12.5px] text-[var(--rg-text-secondary)]">
                No dataset upload is required when this toggle is off.
              </p>
            )}
          </section>

          {/* ===================================================
              04 SCOPE AND ANALYSIS (Two Collapsed Rows)
              =================================================== */}
          <section
            aria-labelledby="section-04-heading"
            className="rg-surface-card rounded-xl p-6"
          >
            <div className="mb-4 flex items-center gap-2.5">
              <span className="inline-flex h-6 items-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-2 font-mono text-[11px] font-semibold text-[var(--rg-accent)]">
                04
              </span>
              <h2
                id="section-04-heading"
                className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
              >
                Scope and Analysis
              </h2>
            </div>

            <div className="space-y-3">
              {/* Row 1: Literature scope */}
              <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)]">
                <button
                  type="button"
                  aria-expanded={litScopeOpen}
                  aria-controls="literature-scope-panel"
                  onClick={() => setLitScopeOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-[13px] font-medium text-[var(--rg-text-primary)] transition-colors hover:text-[var(--rg-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
                >
                  <span>Literature scope</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-[var(--rg-text-tertiary)] transition-transform",
                      litScopeOpen && "rotate-180"
                    )}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </button>

                {litScopeOpen ? (
                  <div
                    id="literature-scope-panel"
                    className="grid gap-4 border-t border-[var(--rg-border)] px-4 py-4 sm:grid-cols-2"
                  >
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="lit-keywords"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Keywords
                      </label>
                      <input
                        id="lit-keywords"
                        type="text"
                        value={literatureScope.keywords}
                        onChange={(e) =>
                          setLiteratureScope((prev) => ({
                            ...prev,
                            keywords: e.target.value,
                          }))
                        }
                        placeholder="Comma-separated keywords…"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="lit-year-from"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Year from
                      </label>
                      <input
                        id="lit-year-from"
                        type="number"
                        min={1900}
                        max={2100}
                        value={literatureScope.yearFrom}
                        onChange={(e) =>
                          setLiteratureScope((prev) => ({
                            ...prev,
                            yearFrom: e.target.value,
                          }))
                        }
                        placeholder="e.g., 2018"
                        className={cn(inputClass, "font-mono")}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="lit-year-to"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Year to
                      </label>
                      <input
                        id="lit-year-to"
                        type="number"
                        min={1900}
                        max={2100}
                        value={literatureScope.yearTo}
                        onChange={(e) =>
                          setLiteratureScope((prev) => ({
                            ...prev,
                            yearTo: e.target.value,
                          }))
                        }
                        placeholder="e.g., 2026"
                        className={cn(inputClass, "font-mono")}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="lit-exclude"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Sources to exclude
                      </label>
                      <input
                        id="lit-exclude"
                        type="text"
                        value={literatureScope.excludedSources}
                        onChange={(e) =>
                          setLiteratureScope((prev) => ({
                            ...prev,
                            excludedSources: e.target.value,
                          }))
                        }
                        placeholder="Comma-separated journals, preprints, or domains…"
                        className={inputClass}
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Row 2: Analysis plan */}
              <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)]">
                <button
                  type="button"
                  aria-expanded={analysisPlanOpen}
                  aria-controls="analysis-plan-panel"
                  onClick={() => setAnalysisPlanOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-[13px] font-medium text-[var(--rg-text-primary)] transition-colors hover:text-[var(--rg-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
                >
                  <span>Analysis plan</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-[var(--rg-text-tertiary)] transition-transform",
                      analysisPlanOpen && "rotate-180"
                    )}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </button>

                {analysisPlanOpen ? (
                  <div
                    id="analysis-plan-panel"
                    className="grid gap-4 border-t border-[var(--rg-border)] px-4 py-4 sm:grid-cols-2"
                  >
                    <div>
                      <label
                        htmlFor="significance-level"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Significance level (&alpha;)
                      </label>
                      <input
                        id="significance-level"
                        type="number"
                        step="0.01"
                        min="0.001"
                        max="0.5"
                        value={analysisPlan.significanceLevel}
                        onChange={(e) =>
                          setAnalysisPlan((prev) => ({
                            ...prev,
                            significanceLevel: e.target.value,
                          }))
                        }
                        className={cn(inputClass, "font-mono")}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="tail-mode"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Hypothesis test tail
                      </label>
                      <SelectDropdown<TailMode>
                        id="tail-mode"
                        size="lg"
                        fullWidth
                        value={analysisPlan.tailMode}
                        onChange={(val) =>
                          setAnalysisPlan((prev) => ({ ...prev, tailMode: val }))
                        }
                        options={[
                          {
                            value: "two-tailed",
                            label: "Two-tailed",
                            description: "Tests difference in either direction",
                          },
                          {
                            value: "one-tailed",
                            label: "One-tailed",
                            description: "Tests a directional effect",
                          },
                        ]}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="missing-values-strategy"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Missing values
                      </label>
                      <SelectDropdown<MissingValueStrategy>
                        id="missing-values-strategy"
                        size="lg"
                        fullWidth
                        value={analysisPlan.missingValues}
                        onChange={(val) =>
                          setAnalysisPlan((prev) => ({ ...prev, missingValues: val }))
                        }
                        options={[
                          {
                            value: "drop rows",
                            label: "Drop rows",
                            description: "Complete-case listwise deletion",
                          },
                          {
                            value: "median/mode impute",
                            label: "Median / mode impute",
                            description: "Fill missing values conservatively",
                          },
                        ]}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="multiple-comparison"
                        className="mb-1.5 block text-[12px] font-medium text-[var(--rg-label-text)]"
                      >
                        Multiple-comparison correction
                      </label>
                      <SelectDropdown<MultipleComparisonMethod>
                        id="multiple-comparison"
                        size="lg"
                        fullWidth
                        value={analysisPlan.multipleComparison}
                        onChange={(val) =>
                          setAnalysisPlan((prev) => ({
                            ...prev,
                            multipleComparison: val,
                          }))
                        }
                        options={[
                          {
                            value: "Benjamini-Hochberg",
                            label: "Benjamini-Hochberg",
                            description: "False discovery rate control",
                          },
                          {
                            value: "Bonferroni",
                            label: "Bonferroni",
                            description: "Conservative family-wise control",
                          },
                          {
                            value: "Holm",
                            label: "Holm",
                            description: "Step-down family-wise control",
                          },
                          {
                            value: "none",
                            label: "None",
                            description: "No p-value adjustment",
                          },
                        ]}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        </div>

        {/* ===================================================
            RIGHT: STICKY RESEARCH SUMMARY PANEL
            =================================================== */}
        <aside className="lg:sticky lg:top-[82px] lg:col-span-4 lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto">
          <div className="rg-surface-card rounded-xl p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-tight text-[var(--rg-text-primary)]">
                Research Summary
              </h2>
              <span className="font-mono text-[11px] font-medium text-[var(--rg-accent-cyan)]">
                {completedChecklistCount}/{checklist.length} ready
              </span>
            </div>

            <p className="mt-1 text-[12px] text-[var(--rg-text-secondary)]">
              Checklist of required items.
            </p>

            {/* Checklist */}
            <ul className="mt-4 space-y-2.5 border-y border-[var(--rg-border)] py-4">
              {checklist.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2.5 text-[12.5px]"
                >
                  {item.done ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--rg-accent-cyan)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 rounded-full border border-[var(--rg-border-strong)]"
                    />
                  )}
                  <span
                    className={
                      item.done
                        ? "font-medium text-[var(--rg-text-primary)]"
                        : "text-[var(--rg-text-secondary)]"
                    }
                  >
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>

            {/* Live Summary Details */}
            <dl className="mt-4 space-y-3 text-[12.5px]">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  Study type
                </dt>
                <dd className="mt-0.5 font-medium text-[var(--rg-text-primary)]">
                  {studyType || "Not selected"}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  Domain
                </dt>
                <dd className="mt-0.5 font-medium text-[var(--rg-text-primary)]">
                  {resolvedDomain || "Not selected"}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  Objectives
                </dt>
                <dd className="mt-0.5 font-medium text-[var(--rg-text-primary)]">
                  {cleanedObjectives.length > 0
                    ? `${cleanedObjectives.length} objective(s)`
                    : "None added"}
                </dd>
              </div>
              {uploadOwnData ? (
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                    Dataset
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--rg-text-primary)]">
                    {datasetPreview && !datasetError
                      ? `${datasetPreview.filename} (${datasetPreview.rowCount} × ${datasetPreview.columnCount})`
                      : "No dataset selected"}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  Significance Level
                </dt>
                <dd className="mt-0.5 font-mono text-[12.5px] font-medium text-[var(--rg-text-primary)]">
                  &alpha; = {analysisPlan.significanceLevel || "0.05"}
                </dd>
              </div>
            </dl>

            {draftWarning ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11.5px]"
                style={{
                  backgroundColor: "var(--rg-status-warning-bg)",
                  borderColor: "var(--rg-status-warning-border)",
                  color: "var(--rg-status-warning-text)",
                }}
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{draftWarning}</span>
              </div>
            ) : null}

            {draftNotice ? (
              <p className="mt-3 text-[11.5px] font-medium text-[var(--rg-accent-cyan)]">
                {draftNotice}
              </p>
            ) : null}

            {submitError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {submitError}
              </p>
            ) : null}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={!allRequiredReady || isSubmitting}
                onClick={() => void handleReviewAndNavigate()}
                className="rg-btn-primary inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)] focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Preparing Workspace…
                  </>
                ) : (
                  <>
                    Review research
                    <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleSaveDraft()}
                className="rg-btn-secondary inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
              >
                <Save className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Save draft
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* ===================================================
          REVIEW RESEARCH DIALOG
          =================================================== */}
      <AnimatePresence>
        {reviewOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isSubmitting) setReviewOpen(false);
              }}
              className="fixed inset-0 bg-[#080F24]/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="review-dialog-title"
                    className="text-[17px] font-semibold text-[var(--rg-text-primary)]"
                  >
                    Review research
                  </h3>
                  <p className="mt-1 text-[13px] text-[var(--rg-text-secondary)]">
                    Please check these details before proceeding.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setReviewOpen(false)}
                  aria-label="Close review dialog"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:bg-[var(--rg-surface-subtle)] disabled:opacity-50"
                >
                  <X className="h-4 w-4" strokeWidth={1.85} />
                </button>
              </div>

              <dl className="mt-5 space-y-4 border-y border-[var(--rg-border)] py-4 text-[13px]">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                      Title
                    </dt>
                    <dd className="mt-1 font-medium text-[var(--rg-text-primary)]">
                      {title.trim()}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                      Study type
                    </dt>
                    <dd className="mt-1 font-medium text-[var(--rg-text-primary)]">
                      {studyType}
                    </dd>
                  </div>
                </div>

                <div>
                  <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                    Research Statement
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[var(--rg-text-primary)]">
                    {question.trim()}
                  </dd>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                      Domain
                    </dt>
                    <dd className="mt-1 font-medium text-[var(--rg-text-primary)]">
                      {resolvedDomain}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                      Analysis Plan
                    </dt>
                    <dd className="mt-1 font-mono text-[12px] text-[var(--rg-text-primary)]">
                      &alpha; = {analysisPlan.significanceLevel || "0.05"} ·{" "}
                      {analysisPlan.tailMode} · {analysisPlan.multipleComparison}
                    </dd>
                  </div>
                </div>

                <div>
                  <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                    Main Objectives
                  </dt>
                  <dd className="mt-1">
                    <ol className="list-inside list-decimal space-y-1 text-[var(--rg-text-primary)]">
                      {cleanedObjectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ol>
                  </dd>
                </div>

                {instructions.trim() ? (
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                      Additional Instructions
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap text-[var(--rg-text-secondary)]">
                      {instructions.trim()}
                    </dd>
                  </div>
                ) : null}

                {uploadOwnData && datasetPreview ? (
                  <div>
                    <dt className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                      Dataset
                    </dt>
                    <dd className="mt-1 font-medium text-[var(--rg-text-primary)]">
                      {datasetPreview.filename} ({datasetPreview.rowCount} rows,{" "}
                      {datasetPreview.columnCount} columns)
                    </dd>
                  </div>
                ) : null}
              </dl>

              {submitError ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px]"
                  style={{
                    backgroundColor: "var(--rg-status-failed-bg)",
                    borderColor: "var(--rg-status-failed-border)",
                    color: "var(--rg-status-failed-text)",
                  }}
                >
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>{submitError}</span>
                </div>
              ) : null}

              {savedOnlyState ? (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px]"
                  style={{
                    backgroundColor: "var(--rg-status-warning-bg)",
                    borderColor: "var(--rg-status-warning-border)",
                    color: "var(--rg-status-warning-text)",
                  }}
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                  <div>
                    <div className="font-semibold">
                      Research saved, not yet started
                    </div>
                    <div className="mt-0.5">{savedOnlyState.message}</div>
                    <div className="mt-1 font-mono text-[11px]">
                      Session ID: {savedOnlyState.sessionId}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setReviewOpen(false)}
                  className="rg-btn-secondary inline-flex h-10 items-center rounded-xl px-4 text-[13px] font-semibold"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleConfirmAndStart()}
                  className="rg-btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-5 text-[13px] font-semibold text-white"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Starting…
                    </>
                  ) : (
                    <>
                      Confirm and start
                      <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* ===================================================
          RESEARCH INITIALISED DIALOG
          =================================================== */}
      <AnimatePresence>
        {initialisedSession ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="init-dialog-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#080F24]/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-md rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-6 shadow-2xl"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: "var(--rg-status-completed-bg)",
                    color: "var(--rg-accent-cyan)",
                  }}
                >
                  <CheckCircle2 className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <h3
                  id="init-dialog-title"
                  className="text-[17px] font-semibold text-[var(--rg-text-primary)]"
                >
                  Research initialised
                </h3>
              </div>

              <p className="mt-3 line-clamp-2 text-[14px] font-medium text-[var(--rg-text-primary)]">
                {initialisedSession.title}
              </p>
              <p className="mt-1.5 font-mono text-[12px] text-[var(--rg-text-secondary)]">
                Session ID: {initialisedSession.sessionId}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                <Link
                  href="/"
                  className="rg-btn-secondary inline-flex h-10 items-center rounded-xl px-4 text-[13px] font-semibold"
                >
                  Go to dashboard
                </Link>
                <Link
                  href={`/workspace?session=${encodeURIComponent(initialisedSession.sessionId)}`}
                  className="rg-btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-[13px] font-semibold text-white"
                >
                  Open workspace
                  <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
