import type { LiveSession } from "../types";

/** Violations first (most flagged on top); ties broken by most recently started. */
export function compareByViolations(a: LiveSession, b: LiveSession): number {
  const diff = (b.malpractice_count ?? 0) - (a.malpractice_count ?? 0);
  if (diff !== 0) return diff;
  return (b.started_at ?? "").localeCompare(a.started_at ?? "");
}
