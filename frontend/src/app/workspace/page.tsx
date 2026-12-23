"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { History, Loader2, PlusCircle } from "lucide-react";
import { CommandCenterWorkspace } from "@/components/workspace/CommandCenterWorkspace";
import { listResearchSessions } from "@/lib/api";
import {
  clearLastSessionId,
  loadLastSessionId,
  workspaceHref,
} from "@/lib/workspaceNav";
import type { SessionSummary } from "@/types/research";

function WorkspaceRouter() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSessionId = searchParams.get("sessionId");

  const [checking, setChecking] = useState(!urlSessionId);
  const [recentSessions, setRecentSessions] = useState<SessionSummary[]>([]);

  useEffect(() => {
    if (urlSessionId) {
      setChecking(false);
      return;
    }

    let active = true;
    setChecking(true);
    listResearchSessions({ limit: 10 })
      .then((res) => {
        if (!active) return;
        const items = res.items;
        setRecentSessions(items);

        // Restore last explicitly selected session if it still exists on the backend
        const remembered = loadLastSessionId();
        if (remembered && items.some((s) => s.session_id === remembered)) {
          router.replace(workspaceHref(remembered));
          return;
        }
        if (remembered) {
          clearLastSessionId();
        }
        // Otherwise open the most recent persisted session if available
        if (items.length > 0) {
          router.replace(workspaceHref(items[0].session_id));
          return;
        }
        setChecking(false);
      })
      .catch(() => {
        if (active) {
          setRecentSessions([]);
          setChecking(false);
        }
      });

    return () => {
      active = false;
    };
  }, [urlSessionId, router]);

  if (urlSessionId) {
    return <CommandCenterWorkspace sessionId={urlSessionId} />;
  }

  if (checking) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] p-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--rg-accent)]" aria-hidden="true" />
        <p className="text-sm text-[var(--rg-text-secondary)]">
          Checking active and recent research sessions…
        </p>
      </div>
    );
  }

  return (
    <div className="rg-surface-card mx-auto flex max-w-2xl flex-col items-center gap-4 rounded-xl p-8 text-center">
      <h1 className="text-xl font-semibold text-[var(--rg-text-primary)]">
        No research session selected
      </h1>
      <p className="max-w-md text-sm text-[var(--rg-text-secondary)]">
        Start a new research study to configure your question and dataset, or open an existing
        session from Research History.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/new"
          className="rg-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          New Research
        </Link>
        <Link
          href="/history"
          className="rg-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          <History className="h-4 w-4" aria-hidden="true" />
          Browse History
        </Link>
      </div>
      {recentSessions.length > 0 ? (
        <div className="mt-2 w-full space-y-2 border-t border-[var(--rg-border)] pt-4 text-left">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--rg-text-tertiary)]">
            Available Sessions
          </div>
          {recentSessions.map((s) => (
            <Link
              key={s.session_id}
              href={workspaceHref(s.session_id)}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--rg-accent)]"
            >
              <span className="truncate font-medium text-[var(--rg-text-primary)]">
                {s.research_question}
              </span>
              <span className="shrink-0 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
                {s.status}
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[360px] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--rg-accent)]" aria-hidden="true" />
        </div>
      }
    >
      <WorkspaceRouter />
    </Suspense>
  );
}
