const LAST_SESSION_KEY = "rg-last-session-id";

export function workspaceHref(sessionId: string): string {
  return `/workspace?sessionId=${encodeURIComponent(sessionId)}`;
}

export function reportHref(sessionId: string): string {
  return `/reports?sessionId=${encodeURIComponent(sessionId)}`;
}

export function saveLastSessionId(sessionId: string): void {
  try {
    if (typeof window !== "undefined" && sessionId.trim()) {
      window.localStorage.setItem(LAST_SESSION_KEY, sessionId.trim());
    }
  } catch {
    // Ignore storage access errors
  }
}

export function loadLastSessionId(): string | null {
  try {
    if (typeof window !== "undefined") {
      return window.localStorage.getItem(LAST_SESSION_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function clearLastSessionId(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LAST_SESSION_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Format p-values consistently using scientific notation for very small nonzero values.
 */
export function formatScientificPValue(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "not computed";
  if (val === 0) return "0.0 (below float precision)";
  if (val < 1e-4) return val.toExponential(2);
  return val.toFixed(4);
}

/**
 * Lightweight SSR-safe localStorage helpers for non-authoritative UI state.
 * Research data always comes from SQLite via the backend API.
 */
export function saveUiState<T>(key: string, value: T): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`rg-ui:${key}`, JSON.stringify(value));
    }
  } catch {
    // Ignore quota or storage access errors
  }
}

export function loadUiState<T>(key: string, fallback: T): T {
  try {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(`rg-ui:${key}`);
      if (raw !== null) {
        return JSON.parse(raw) as T;
      }
    }
  } catch {
    // Ignore corrupt JSON or storage access errors
  }
  return fallback;
}
