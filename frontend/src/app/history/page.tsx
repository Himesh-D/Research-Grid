"use client";

import { useState } from "react";
import Link from "next/link";
import { History, Search, PlusCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export default function HistoryPage() {
  const [query, setQuery] = useState("");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Research History
          </h1>
          <p className="text-sm text-slate-600">
            Browse previous research sessions persisted in SQLite.
          </p>
        </div>
        <Link
          href="/new"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          New Research
        </Link>
      </div>

      <Card className="space-y-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="history-search" className="sr-only">
            Search research history
          </label>
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter sessions by question or domain (available after integration)"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <EmptyState
          icon={History}
          title="No persisted research sessions"
          description="SQLite persistence and session listing endpoints are scheduled for Phase 2 and Phase 5. No mock history records are displayed."
          action={
            <Link
              href="/new"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Start New Research Setup
            </Link>
          }
        />
      </Card>
    </div>
  );
}
