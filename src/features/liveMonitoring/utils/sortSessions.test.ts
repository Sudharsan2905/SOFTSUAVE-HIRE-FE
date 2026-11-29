import { describe, it, expect } from "vitest";
import { compareByViolations } from "./sortSessions";
import type { LiveSession } from "../types";

const s = (id: string, count: number, started: string): LiveSession => ({
  submission_id: id,
  candidate_name: id,
  assessment_name: "A",
  workspace_id: "ws",
  status: "in_progress",
  current_round: 1,
  started_at: started,
  malpractice_count: count,
});

describe("compareByViolations", () => {
  it("orders by violation count descending", () => {
    const list = [s("a", 0, "2024-01-01"), s("b", 3, "2024-01-01"), s("c", 1, "2024-01-01")];
    expect(list.sort(compareByViolations).map((x) => x.submission_id)).toEqual(["b", "c", "a"]);
  });

  it("breaks ties by most recently started", () => {
    const list = [s("old", 2, "2024-01-01T10:00:00Z"), s("new", 2, "2024-01-01T11:00:00Z")];
    expect(list.sort(compareByViolations).map((x) => x.submission_id)).toEqual(["new", "old"]);
  });
});
