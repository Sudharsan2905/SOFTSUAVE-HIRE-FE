import { useCallback, useEffect, useState } from "react";
import { api } from "@/utils/api";
import { API_ENDPOINTS } from "@/constants/api";
import { ACCESS_REQUESTS_CHANGED_EVENT, COUNT_POLL_INTERVAL_MS } from "../constants";

/** Pending access requests in the given workspace (sidebar badge). */
export function usePendingAccessRequestCount(workspaceId?: string): number {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const { data } = await api.get(API_ENDPOINTS.ACCESS_REQUESTS.COUNT(workspaceId));
      setCount(Number(data?.data?.count) || 0);
    } catch {
      /* badge is best effort */
    }
  }, [workspaceId]);

  useEffect(() => {
    setCount(0);
    if (!workspaceId) return;
    void refresh();
    const id = globalThis.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, COUNT_POLL_INTERVAL_MS);
    globalThis.addEventListener(ACCESS_REQUESTS_CHANGED_EVENT, refresh);
    return () => {
      globalThis.clearInterval(id);
      globalThis.removeEventListener(ACCESS_REQUESTS_CHANGED_EVENT, refresh);
    };
  }, [workspaceId, refresh]);

  return count;
}
