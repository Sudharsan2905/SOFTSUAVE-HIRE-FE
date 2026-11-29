import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { IconAlertTriangle, IconCheck, IconClose, IconUsers } from "@/assets/icons";
import { api } from "@/utils/api";
import { API_ENDPOINTS } from "@/constants/api";
import { usePagination } from "@/hooks/usePagination";
import { formatDateTime, getAvatarColor, getInitials, parseApiDate } from "@/utils/helpers";
import { AccessRequestStatus, type PaginationMeta } from "@/types";
import {
  ACCESS_REQUESTS_CHANGED_EVENT,
  ACCESS_REQUEST_COPY,
  ACCESS_REQUEST_ERRORS,
  ACCESS_REQUEST_SUCCESS,
  POLL_INTERVAL_MS,
  REJECT_COOLDOWN_MINUTES,
} from "../../constants";
import type { AccessRequest, AccessRequestList } from "../../types";
import styles from "./AccessRequestsPanel.module.css";

interface AccessRequestsPanelProps {
  /** Requests are managed per workspace. */
  workspaceId: string;
  /** Show only requests for this assessment (assessment-level view). */
  assessmentId?: string;
  /** Show only requests from this candidate (candidate-level view). */
  candidateId?: string;
  title?: string;
  search?: string;
  pageSize?: number;
  /** Render nothing when there is nothing to act on (for embedding in other pages). */
  hideWhenEmpty?: boolean;
  /** Bump to force a refetch (e.g. the page's refresh button). */
  refreshKey?: number;
  /** Hold off fetching (e.g. until the page's main request has finished). */
  enabled?: boolean;
}

const DAY_MS = 86_400_000;

export function daysLeft(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((parseApiDate(expiresAt).getTime() - now) / DAY_MS));
}

export function AccessRequestsPanel({
  workspaceId,
  assessmentId,
  candidateId,
  title = ACCESS_REQUEST_COPY.PANEL_TITLE,
  search = "",
  pageSize: initialPageSize = 10,
  hideWhenEmpty = false,
  refreshKey = 0,
  enabled = true,
}: Readonly<AccessRequestsPanelProps>) {
  const [items, setItems] = useState<AccessRequest[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const { page, pageSize, goToPage, reset, changePageSize } = usePagination(initialPageSize);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AccessRequest | null>(null);
  const reqSeq = useRef(0);

  const fetchList = useCallback(
    async (silent = false) => {
      const seq = ++reqSeq.current;
      if (!silent) setLoading(true);
      try {
        const { data } = await api.get(API_ENDPOINTS.ACCESS_REQUESTS.ROOT(workspaceId), {
          params: {
            status: AccessRequestStatus.PENDING,
            page,
            page_size: pageSize,
            ...(assessmentId && { assessment_id: assessmentId }),
            ...(candidateId && { candidate_id: candidateId }),
            ...(search && { search }),
          },
        });
        if (seq !== reqSeq.current) return; // a newer request superseded this one
        const body = data.data as AccessRequestList;
        setItems(body?.requests ?? []);
        setMeta(body?.pagination ?? null);
      } catch {
        if (!silent && seq === reqSeq.current) toast.error(ACCESS_REQUEST_ERRORS.LOAD_FAILED);
      } finally {
        if (seq === reqSeq.current) setLoading(false);
      }
    },
    [workspaceId, assessmentId, candidateId, search, page, pageSize]
  );

  useEffect(() => {
    if (enabled) void fetchList();
  }, [fetchList, refreshKey, enabled]);

  // Back to page 1 whenever the filter changes.
  useEffect(() => {
    reset();
  }, [search, assessmentId, candidateId, reset]);

  // Another admin may decide a request: keep the list fresh while the tab is visible.
  useEffect(() => {
    if (!enabled) return;
    const id = globalThis.setInterval(() => {
      if (document.visibilityState === "visible") void fetchList(true);
    }, POLL_INTERVAL_MS);
    return () => globalThis.clearInterval(id);
  }, [fetchList, enabled]);

  const afterDecision = useCallback(() => {
    globalThis.dispatchEvent(new Event(ACCESS_REQUESTS_CHANGED_EVENT));
    void fetchList(true);
  }, [fetchList]);

  const handleApprove = async (r: AccessRequest) => {
    setBusyId(r.id);
    try {
      await api.post(API_ENDPOINTS.ACCESS_REQUESTS.APPROVE(workspaceId, r.id));
      toast.success(ACCESS_REQUEST_SUCCESS.APPROVED(r.candidate_name));
    } catch {
      /* 404 = another admin already decided; the API interceptor shows the message */
    } finally {
      setBusyId(null);
      afterDecision();
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    const target = rejectTarget;
    setBusyId(target.id);
    try {
      await api.post(API_ENDPOINTS.ACCESS_REQUESTS.REJECT(workspaceId, target.id));
      toast.success(ACCESS_REQUEST_SUCCESS.REJECTED(target.candidate_name));
    } catch {
      /* already handled by someone else */
    } finally {
      setBusyId(null);
      setRejectTarget(null);
      afterDecision();
    }
  };

  // Embedded: stay invisible until there is something to act on (no spinner flash either).
  if (hideWhenEmpty && items.length === 0 && !search) return null;

  let body: React.ReactNode;
  if (loading) {
    body = (
      <div className={styles.centered}>
        <Spinner size="lg" />
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <div className={styles.empty}>
        <IconUsers size={44} color="var(--text-tertiary)" />
        <p>{ACCESS_REQUEST_COPY.EMPTY}</p>
        <span>{ACCESS_REQUEST_COPY.EMPTY_HINT}</span>
      </div>
    );
  } else {
    body = (
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Assessment</th>
              <th>Previous assessments</th>
              <th>Requested</th>
              <th>Expires</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {items.map((r) => {
              const left = daysLeft(r.expires_at);
              const busy = busyId === r.id;
              return (
                <tr key={r.id}>
                  <td>
                    <div className={styles.candidate}>
                      <div
                        className={styles.avatar}
                        style={{ background: getAvatarColor(r.candidate_name) }}
                      >
                        {getInitials(r.candidate_name)}
                      </div>
                      <div>
                        <p className={styles.name}>{r.candidate_name}</p>
                        <p className={styles.email}>{r.candidate_email}</p>
                      </div>
                    </div>
                  </td>
                  <td className={styles.assessment}>{r.assessment_name}</td>
                  <td>{r.prior_assessment_count}</td>
                  <td>{formatDateTime(r.requested_at)}</td>
                  <td className={`${styles.expiry} ${left <= 2 ? styles.expirySoon : ""}`}>
                    {ACCESS_REQUEST_COPY.daysLeft(left)}
                  </td>
                  <td>
                    <div className={styles.actions}>
                      <Button
                        size="sm"
                        leftIcon={<IconCheck size={14} />}
                        onClick={() => void handleApprove(r)}
                        isLoading={busy && rejectTarget === null}
                        disabled={busy}
                        aria-label={`Approve ${r.candidate_name} for ${r.assessment_name}`}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<IconClose size={14} />}
                        onClick={() => setRejectTarget(r)}
                        disabled={busy}
                        aria-label={`Reject ${r.candidate_name} for ${r.assessment_name}`}
                      >
                        Reject
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {meta && (
          <Pagination
            meta={meta}
            onPageChange={goToPage}
            pageSize={pageSize}
            onPageSizeChange={changePageSize}
          />
        )}
      </div>
    );
  }

  return (
    <section className={styles.panel} aria-label={title}>
      <div className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        {meta && <span className={styles.count}>{meta.total}</span>}
      </div>
      {body}

      <Modal
        isOpen={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={ACCESS_REQUEST_COPY.REJECT_TITLE}
        icon={<IconAlertTriangle size={34} />}
        footer={
          <div className={styles.footerActions}>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleReject()}
              isLoading={busyId !== null}
            >
              {ACCESS_REQUEST_COPY.REJECT_CONFIRM}
            </Button>
          </div>
        }
      >
        {rejectTarget && (
          <p className={styles.confirmText}>
            {ACCESS_REQUEST_COPY.rejectBody(
              rejectTarget.candidate_name,
              rejectTarget.assessment_name,
              REJECT_COOLDOWN_MINUTES
            )}
          </p>
        )}
      </Modal>
    </section>
  );
}
