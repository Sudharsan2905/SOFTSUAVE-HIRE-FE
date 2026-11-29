import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Header } from "@/components/layout/Header";
import { FilterBar } from "@/components/shared/FilterBar";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { IconEye, IconLiveInterview, IconAlertTriangle } from "@/assets/icons";
import api from "@/utils/api";
import { useDebounce } from "@/hooks/useDebounce";
import { STATUS_COLORS } from "@/constants/statusColors";
import { CONFIG } from "@/constants/config";
import { API_ENDPOINTS } from "@/constants/api";
import { ROUTES } from "@/constants/routes";
import { getInitials, getAvatarColor, formatDateTime } from "@/utils/helpers";
import { useAppSelector } from "@/store/hooks";
import { useLiveKitViewer } from "@/features/candidate/hooks/useLiveKit";
import { CandidateStreamPanel } from "../components/CandidateStreamPanel";
import type { LiveSession } from "../types";
import { compareByViolations } from "../utils/sortSessions";

import styles from "./LiveMonitoringPage.module.css";

// ─── Admin WebSocket hook (global cross-workspace events) ────────────────────

const LIVE_PAGE_SIZE = 5_000;
const REFETCH_DEBOUNCE_MS = 1_000;

const WS_MAX_RETRIES = 10;
const WS_BASE_BACKOFF_MS = 1_000;
const WS_MAX_BACKOFF_MS = 15_000;

function useAdminWebSocket(onEvent: (event: Record<string, unknown>) => void) {
  const token = useAppSelector((s) => s.auth.accessToken);
  const wsRef = useRef<WebSocket | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sendRef = useRef<((data: Record<string, unknown>) => void) | null>(null);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!token) return;
    let active = true;

    function stopTimers() {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (pingRef.current) {
        clearInterval(pingRef.current);
        pingRef.current = null;
      }
    }

    function sendPing() {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "ping" }));
      }
    }

    function handleMessage(e: MessageEvent) {
      try {
        onEventRef.current(JSON.parse(e.data as string) as Record<string, unknown>);
      } catch {
        /* ignore malformed frames */
      }
    }

    function handleOpen() {
      retryCountRef.current = 0;
      pingRef.current = setInterval(sendPing, 30_000);
    }

    function handleClose() {
      stopTimers();
      sendRef.current = null;
      if (!active || retryCountRef.current >= WS_MAX_RETRIES) return;
      const delay = Math.min(WS_BASE_BACKOFF_MS * 2 ** retryCountRef.current, WS_MAX_BACKOFF_MS);
      retryCountRef.current += 1;
      retryTimerRef.current = setTimeout(connect, delay);
    }

    function connect() {
      if (!active) return;
      const ws = new WebSocket(`${CONFIG.WS_URL}/api/ws/admin?token=${token}`);
      wsRef.current = ws;
      sendRef.current = (data) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
      };
      ws.onmessage = handleMessage;
      ws.onopen = handleOpen;
      ws.onclose = handleClose;
    }

    retryCountRef.current = 0;
    connect();

    return () => {
      active = false;
      stopTimers();
      sendRef.current = null;
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onmessage = null;
        ws.onopen = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.CONNECTING) {
          ws.addEventListener("open", () => ws.close());
        } else {
          ws.close();
        }
      }
    };
  }, [token]);

  return sendRef;
}

// ─── Session row ─────────────────────────────────────────────────────────────

interface SessionRowProps {
  session: LiveSession;
  isSelected: boolean;
  onSelect: (session: LiveSession) => void;
  onViewDetails: (session: LiveSession) => void;
}

// Memoised so a WS event touching one candidate re-renders one row, not all of them.
const SessionRow = memo(function SessionRow({
  session,
  isSelected,
  onSelect,
  onViewDetails,
}: SessionRowProps) {
  const statusColor = STATUS_COLORS[session.status as keyof typeof STATUS_COLORS];
  const canViewDetails = !!(session.workspace_id && session.assessment_id && session.candidate_id);

  return (
    <div className={styles.sessionRow}>
      <button
        type="button"
        className={`${styles.sessionCard} ${isSelected ? styles.sessionCardSelected : ""}`}
        onClick={() => onSelect(session)}
      >
        <div className={styles.cardLeft}>
          <div
            className={styles.avatar}
            style={{ background: getAvatarColor(session.candidate_name) }}
          >
            {getInitials(session.candidate_name)}
          </div>
          <div className={styles.liveRing} />
        </div>
        <div className={styles.cardBody}>
          <p className={styles.name}>{session.candidate_name}</p>
          <p className={styles.assessment}>{session.assessment_name}</p>
          <p className={styles.meta}>
            Round {session.current_round} · Started {formatDateTime(session.started_at)}
            {session.malpractice_count > 0 && (
              <span className={styles.malBadge}>
                <IconAlertTriangle size={12} /> {session.malpractice_count} violation
                {session.malpractice_count === 1 ? "" : "s"}
              </span>
            )}
          </p>
        </div>
        <div className={styles.cardRight}>
          <Badge variant={statusColor?.variant ?? "default"}>
            {statusColor?.label ?? session.status}
          </Badge>
          <span className={styles.watchLabel}>{isSelected ? "Watching" : "Watch"}</span>
        </div>
      </button>
      <button
        type="button"
        className={styles.detailsBtn}
        onClick={() => onViewDetails(session)}
        disabled={!canViewDetails}
        aria-label={`View details for ${session.candidate_name}`}
        title="View candidate assessment details"
      >
        <IconEye size={16} />
      </button>
    </div>
  );
});

// ─── Page ────────────────────────────────────────────────────────────────────

export default function LiveMonitoringPage() {
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedSession, setSelectedSession] = useState<LiveSession | null>(null);
  const navigate = useNavigate();

  const debouncedSearch = useDebounce(search, 300);

  // ── Initial data fetch ───────────────────────────────────────────────────
  const fetchSessions = useCallback(async () => {
    try {
      // No pagination: load the whole live set in one request, most violations first.
      const { data } = await api.get(API_ENDPOINTS.LIVE_MONITORING.ACTIVE_SESSIONS, {
        params: { page: 1, page_size: LIVE_PAGE_SIZE, sort_by: "malpractice_count" },
      });
      setSessions((data.data?.live_interviews as LiveSession[]) ?? []);
    } catch {
      // handled gracefully — WS updates will keep list fresh
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSessions();
  }, [fetchSessions]);

  // ── Admin WebSocket — real-time updates ──────────────────────────────────
  // A burst of candidate_connected events (exam start) collapses into one refetch.
  const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefetch = useCallback(() => {
    if (refetchTimerRef.current) return;
    refetchTimerRef.current = setTimeout(() => {
      refetchTimerRef.current = null;
      void fetchSessions();
    }, REFETCH_DEBOUNCE_MS);
  }, [fetchSessions]);
  useEffect(
    () => () => {
      if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
    },
    []
  );

  const handleWsEvent = useCallback(
    (event: Record<string, unknown>) => {
      const type = event.type as string;

      if (type === "candidate_connected") {
        // Re-fetch to get full session object (only submission_id arrives via WS)
        scheduleRefetch();
      }

      if (type === "candidate_disconnected") {
        const sid = event.submission_id as string;
        setSessions((prev) => prev.filter((s) => s.submission_id !== sid));
      }

      if (type === "submission_status_change") {
        const sid = event.submission_id as string;
        const status = event.status as string;
        setSessions((prev) => prev.map((s) => (s.submission_id === sid ? { ...s, status } : s)));
      }

      if (type === "malpractice_event") {
        const sid = event.submission_id as string;
        setSessions((prev) =>
          prev.map((s) =>
            s.submission_id === sid
              ? { ...s, malpractice_count: (s.malpractice_count ?? 0) + 1 }
              : s
          )
        );
      }
    },
    [scheduleRefetch]
  );

  const wsSendRef = useAdminWebSocket(handleWsEvent);

  // ── LiveKit viewer ───────────────────────────────────────────────────────
  const {
    screenTrack,
    isConnected: lkConnected,
    connectionError: lkError,
  } = useLiveKitViewer({
    targetSubmissionId: selectedSession?.submission_id ?? null,
  });

  // ── Admin actions ────────────────────────────────────────────────────────
  const handleTerminate = useCallback(
    async (submissionId: string) => {
      try {
        await api.post(API_ENDPOINTS.SUBMISSIONS.TERMINATE(submissionId), {
          reason: "Admin terminated from live monitoring",
        });
        setSessions((prev) => prev.filter((s) => s.submission_id !== submissionId));
        if (selectedSession?.submission_id === submissionId) setSelectedSession(null);
      } catch {
        // error handled by API interceptor toast
      }
    },
    [selectedSession]
  );

  const handleResume = useCallback(async (submissionId: string) => {
    try {
      await api.post(API_ENDPOINTS.SUBMISSIONS.RESUME(submissionId));
      setSessions((prev) =>
        prev.map((s) => (s.submission_id === submissionId ? { ...s, status: "in_progress" } : s))
      );
    } catch {
      // error handled by API interceptor toast
    }
  }, []);

  // ── Filtering + violation sort ───────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    const list = q
      ? sessions.filter(
          (s) =>
            s.candidate_name.toLowerCase().includes(q) ||
            s.assessment_name.toLowerCase().includes(q)
        )
      : sessions;
    return [...list].sort(compareByViolations);
  }, [sessions, debouncedSearch]);

  const handleSelect = useCallback((session: LiveSession) => {
    setSelectedSession((prev) => (prev?.submission_id === session.submission_id ? null : session));
  }, []);

  const handleViewDetails = useCallback(
    (session: LiveSession) => {
      if (!session.assessment_id || !session.candidate_id) return;
      navigate(
        ROUTES.ADMIN.candidateDetail(
          session.workspace_id,
          session.assessment_id,
          session.candidate_id
        )
      );
    },
    [navigate]
  );

  // ── Render ───────────────────────────────────────────────────────────────
  let sessionContent: React.ReactNode;
  if (isLoading) {
    sessionContent = (
      <div className={styles.centered}>
        <Spinner size="lg" />
      </div>
    );
  } else if (filtered.length === 0) {
    sessionContent = (
      <div className={styles.empty}>
        <IconLiveInterview size={48} color="var(--text-tertiary)" />
        <p>No active interviews right now</p>
        <span>Updates are pushed in real time via WebSocket</span>
      </div>
    );
  } else {
    sessionContent = (
      <div className={styles.sessionList}>
        {filtered.map((session) => (
          <SessionRow
            key={session.submission_id}
            session={session}
            isSelected={selectedSession?.submission_id === session.submission_id}
            onSelect={handleSelect}
            onViewDetails={handleViewDetails}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={styles.pageRoot}>
      <div className={`${styles.listPanel} ${selectedSession ? styles.listPanelNarrow : ""}`}>
        <Header
          title="Live Monitoring"
          subtitle={`${filtered.length} candidate${filtered.length === 1 ? "" : "s"} currently attending`}
        />

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          onRefresh={fetchSessions}
          sortBy=""
          sortOrder="asc"
          onSortOrderToggle={() => undefined}
        />

        {sessionContent}
      </div>

      {selectedSession && (
        <>
          {/* Backdrop only renders visually on tablet/mobile, where the panel is a popup */}
          <div
            className={styles.streamBackdrop}
            onClick={() => setSelectedSession(null)}
            aria-hidden="true"
          />
          <div className={styles.streamPanel}>
            <CandidateStreamPanel
              session={selectedSession}
              screenTrack={screenTrack}
              isConnected={lkConnected}
              connectionError={lkError}
              onTerminate={handleTerminate}
              onResume={handleResume}
              onClose={() => setSelectedSession(null)}
              onWarnCandidate={(submissionId, message) => {
                wsSendRef.current?.({
                  type: "warn_candidate",
                  submission_id: submissionId,
                  message,
                });
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
