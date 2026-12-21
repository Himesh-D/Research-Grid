import Link from "next/link";
import { FileText, Download } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

const REPORT_SECTIONS = [
  "Title",
  "Abstract",
  "Introduction",
  "Research Objectives",
  "Literature Review",
  "Dataset Description",
  "Hypotheses",
  "Methodology",
  "Experimental Results",
  "Statistical Visualizations",
  "Discussion",
  "Critical Evaluation",
  "Limitations",
  "Conclusion",
  "Verified References",
  "Reproducibility Information",
];

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Reports
        </h1>
        <p className="text-sm text-slate-600">
          Structured scientific research reports with verified citations and
          Markdown export.
        </p>
      </div>

      <Card>
        <CardHeader
          title="Generated Reports"
          description="Completed and limited-scope reports will appear here after workflow execution."
          action={
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500">
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Markdown Export (Planned)
            </span>
          }
        />
        <EmptyState
          icon={FileText}
          title="No reports generated yet"
          description="Reports are generated strictly from verified agent outputs and real Python statistics. No sample or fabricated reports are shown in Phase 1."
          action={
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View Research Workspace
            </Link>
          }
        />
      </Card>

      <Card>
        <CardHeader
          title="Canonical 16-Section Report Structure"
          description="Standardized layout produced by the Report Agent (PDF export is an optional future enhancement)."
        />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {REPORT_SECTIONS.map((section, idx) => (
            <div
              key={section}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700"
            >
              <span className="font-mono text-[11px] font-semibold text-indigo-600">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{section}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
