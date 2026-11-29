import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePendingAccessRequestCount } from "./usePendingAccessRequestCount";
import { ACCESS_REQUESTS_CHANGED_EVENT, COUNT_POLL_INTERVAL_MS } from "../constants";

vi.mock("@/utils/api", () => ({ api: { get: vi.fn() }, default: { get: vi.fn() } }));
import { api } from "@/utils/api";
const mockGet = api.get as ReturnType<typeof vi.fn>;

describe("usePendingAccessRequestCount", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGet.mockReset();
    mockGet.mockResolvedValue({ data: { data: { count: 3 } } });
  });
  afterEach(() => vi.useRealTimers());

  it("loads the count, refreshes on an interval and on the changed event", async () => {
    const { result } = renderHook(() => usePendingAccessRequestCount("ws-1"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(3);
    expect(mockGet).toHaveBeenCalledWith("/api/workspaces/ws-1/access-requests/count");

    mockGet.mockResolvedValue({ data: { data: { count: 2 } } });
    await act(async () => {
      globalThis.dispatchEvent(new Event(ACCESS_REQUESTS_CHANGED_EVENT));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(2);

    mockGet.mockResolvedValue({ data: { data: { count: 5 } } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(COUNT_POLL_INTERVAL_MS);
    });
    expect(result.current).toBe(5);
  });

  it("does nothing without a workspace and survives API errors", async () => {
    renderHook(() => usePendingAccessRequestCount(undefined));
    expect(mockGet).not.toHaveBeenCalled();
    mockGet.mockRejectedValue(new Error("x"));
    const { result } = renderHook(() => usePendingAccessRequestCount("ws-1"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(0);
  });

  it("reloads (and resets) the count when the active workspace changes", async () => {
    mockGet.mockImplementation((url: string) =>
      Promise.resolve({ data: { data: { count: url.includes("ws-2") ? 9 : 3 } } })
    );
    const { result, rerender } = renderHook(({ ws }) => usePendingAccessRequestCount(ws), {
      initialProps: { ws: "ws-1" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(3);
    rerender({ ws: "ws-2" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(9);
    expect(mockGet).toHaveBeenLastCalledWith("/api/workspaces/ws-2/access-requests/count");
  });
});
