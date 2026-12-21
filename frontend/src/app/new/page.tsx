"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { Upload, Sparkles, AlertTriangle, CheckCircle2, FileSpreadsheet } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buildLocalCsvPreview } from "@/lib/csv";
import { formatBytes, cn } from "@/lib/utils";
import type {
  CsvPreview,
  DatasetSourceType,
  SyntheticDatasetConfig,
} from "@/types/research";

export default function NewResearchPage() {
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [sourceType, setSourceType] = useState<DatasetSourceType>("UPLOADED_CSV");
  const [csvPreview, setCsvPreview] = useState<CsvPreview | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [syntheticConfig, setSyntheticConfig] = useState<SyntheticDatasetConfig>({
    preset: "education",
    rowCount: 250,
    noiseLevel: "medium",
    randomSeed: 42,
  });
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setCsvError(null);
    setSubmittedNotice(false);
    const file = event.target.files?.[0];
    if (!file) {
      setCsvPreview(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setCsvPreview(null);
      setCsvError("Please select a .csv file.");
      return;
    }
    try {
      const preview = await buildLocalCsvPreview(file);
      setCsvPreview(preview);
    } catch {
      setCsvPreview(null);
      setCsvError("Could not read the selected CSV file locally.");
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmittedNotice(false);
    setValidationError(null);

    if (question.trim().length < 10) {
      setValidationError(
        "Please enter a research question of at least 10 characters."
      );
      return;
    }
    if (sourceType === "UPLOADED_CSV" && !csvPreview) {
      setValidationError(
        "Please select a local CSV dataset or switch to synthetic dataset configuration."
      );
      return;
    }
    setSubmittedNotice(true);
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-1 flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            New Research
          </h1>
          <StatusBadge status="FOUNDATION" label="Foundation Mode" />
        </div>
        <p className="text-sm text-slate-600">
          Configure a research question and dataset source. No files are
          uploaded and no workflow executes until the FastAPI backend is
          connected.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Question Card */}
          <Card>
            <CardHeader
              title="Research Question"
              description="Frame a clear, testable question suitable for literature review and statistical analysis."
            />
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="research-question"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Question <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="research-question"
                  rows={3}
                  value={question}
                  onChange={(e) => {
                    setQuestion(e.target.value);
                    setSubmittedNotice(false);
                  }}
                  placeholder="Example: Is weekly study time significantly associated with final mathematics grade after accounting for absences and previous failures?"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="research-context"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Optional Context & Constraints
                </label>
                <textarea
                  id="research-context"
                  rows={2}
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  placeholder="Domain notes, variables of interest, known missing-value sentinel codes, or exclusions..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
          </Card>

          {/* Dataset Source Card */}
          <Card>
            <CardHeader
              title="Dataset Source"
              description="Choose a local CSV dataset for preview or configure a clearly labeled synthetic dataset."
            />

            <div className="mb-5 grid grid-cols-2 gap-3" role="tablist" aria-label="Dataset source type">
              <button
                type="button"
                role="tab"
                aria-selected={sourceType === "UPLOADED_CSV"}
                onClick={() => {
                  setSourceType("UPLOADED_CSV");
                  setSubmittedNotice(false);
                }}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors",
                  sourceType === "UPLOADED_CSV"
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Upload CSV
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourceType === "SYNTHETIC"}
                onClick={() => {
                  setSourceType("SYNTHETIC");
                  setSubmittedNotice(false);
                }}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors",
                  sourceType === "SYNTHETIC"
                    ? "border-amber-500 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Generate Synthetic Dataset
              </button>
            </div>

            {sourceType === "UPLOADED_CSV" ? (
              <div className="space-y-4">
                <label
                  htmlFor="csv-file-input"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/30"
                >
                  <FileSpreadsheet
                    className="mb-2 h-8 w-8 text-slate-400"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-slate-800">
                    Select a local CSV file
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    Safe browser-only preview. Contents are never uploaded in
                    Phase 1.
                  </span>
                  <input
                    id="csv-file-input"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {csvError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {csvError}
                  </div>
                ) : null}

                {csvPreview ? (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900">
                        {csvPreview.filename}
                      </span>
                      <span className="text-slate-500">
                        {formatBytes(csvPreview.sizeBytes)} ·{" "}
                        {csvPreview.headers.length} columns
                      </span>
                    </div>

                    {csvPreview.headers.length > 0 ? (
                      <div className="overflow-x-auto rounded border border-slate-200">
                        <table className="min-w-full divide-y divide-slate-200 text-xs">
                          <thead className="bg-slate-50">
                            <tr>
                              {csvPreview.headers.map((header, idx) => (
                                <th
                                  key={`${header}-${idx}`}
                                  className="whitespace-nowrap px-3 py-2 text-left font-semibold text-slate-700"
                                >
                                  {header || `col_${idx + 1}`}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {csvPreview.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {csvPreview.headers.map((_, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="whitespace-nowrap px-3 py-1.5 text-slate-600"
                                  >
                                    {row[cIdx] ?? ""}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        No rows detected in this CSV file.
                      </p>
                    )}

                    {csvPreview.truncated ? (
                      <p className="text-[11px] text-slate-500">
                        Showing first {csvPreview.rows.length} rows only (local
                        bounded preview).
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <p>
                    <strong>Synthetic Disclosure:</strong> Generated datasets
                    are strictly for testing and demonstration—never real-world
                    scientific evidence. Actual generation will run in Phase 2+
                    on the backend.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="synthetic-preset"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Domain Template
                    </label>
                    <select
                      id="synthetic-preset"
                      value={syntheticConfig.preset}
                      onChange={(e) =>
                        setSyntheticConfig((prev) => ({
                          ...prev,
                          preset: e.target.value as SyntheticDatasetConfig["preset"],
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="education">Education (study vs. grade)</option>
                      <option value="environment">Environmental Science (temp vs. pollutant)</option>
                      <option value="food_science">Food Science (alcohol vs. quality groups)</option>
                      <option value="custom">Custom Schema (future)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="synthetic-rows"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Row Count
                    </label>
                    <input
                      id="synthetic-rows"
                      type="number"
                      min={30}
                      max={10000}
                      value={syntheticConfig.rowCount}
                      onChange={(e) =>
                        setSyntheticConfig((prev) => ({
                          ...prev,
                          rowCount: Number(e.target.value) || 30,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="synthetic-noise"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Noise Level
                    </label>
                    <select
                      id="synthetic-noise"
                      value={syntheticConfig.noiseLevel}
                      onChange={(e) =>
                        setSyntheticConfig((prev) => ({
                          ...prev,
                          noiseLevel: e.target.value as SyntheticDatasetConfig["noiseLevel"],
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="synthetic-seed"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Random Seed (Reproducibility)
                    </label>
                    <input
                      id="synthetic-seed"
                      type="number"
                      value={syntheticConfig.randomSeed}
                      onChange={(e) =>
                        setSyntheticConfig((prev) => ({
                          ...prev,
                          randomSeed: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Summary Column */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Submission Summary"
              description="Review configuration before validation."
            />
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Question Status</dt>
                <dd className="font-medium text-slate-900">
                  {question.trim().length >= 10
                    ? "Provided"
                    : "Waiting for input"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Dataset Source</dt>
                <dd className="font-medium text-slate-900">
                  {sourceType === "UPLOADED_CSV"
                    ? csvPreview
                      ? `${csvPreview.filename} (${formatBytes(csvPreview.sizeBytes)})`
                      : "No CSV selected"
                    : `Synthetic (${syntheticConfig.preset}, ${syntheticConfig.rowCount} rows, seed ${syntheticConfig.randomSeed})`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Execution Mode</dt>
                <dd className="mt-0.5">
                  <StatusBadge status="PENDING" label="Backend Not Connected" />
                </dd>
              </div>
            </dl>

            {validationError ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {validationError}
              </div>
            ) : null}

            {submittedNotice ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-xs text-green-800">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-green-600"
                  aria-hidden="true"
                />
                <p>
                  <strong>Inputs validated (Foundation Mode).</strong> Research
                  execution is not connected yet. No backend request was sent
                  and no workflow was started.
                </p>
              </div>
            ) : null}

            <button
              type="submit"
              className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              Validate Research Setup
            </button>
          </Card>
        </div>
      </form>
    </div>
  );
}
