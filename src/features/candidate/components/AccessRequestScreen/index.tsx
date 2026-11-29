import { useCallback, useEffect, useState } from "react";
import { LinkStatusScreen } from "../LinkStatusScreen";
import { Button } from "@/components/ui/Button";
import { api } from "@/utils/api";
import { API_ENDPOINTS } from "@/constants/api";
import { formatDateTime, parseApiDate } from "@/utils/helpers";
import { AccessGateStatus } from "@/constants/enums";
import { ACCESS_REQUEST_COPY, ACCESS_REQUEST_POLL_MS } from "../../constants";
import type { AccessRequestState } from "../../types";
import styles from "./AccessRequestScreen.module.css";

interface AccessRequestScreenProps {
  shareLink: string;
  initial: AccessRequestState;
  /** The administrator approved: reload the assessment. */
  onApproved: () => void;
  /** Ask again (the parent re-opens the assessment, which captures a new request). */
  onRequestAgain: () => void;
}

/** Shown INSTEAD of the assessment while an administrator's approval is needed. */
export function AccessRequestScreen({
  shareLink,
  initial,
  onApproved,
  onRequestAgain,
}: Readonly<AccessRequestScreenProps>) {
  const [state, setState] = useState<AccessRequestState>(initial);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setState(initial);
  }, [initial]);

  const check = useCallback(async () => {
    try {
      const { data } = await api.get(API_ENDPOINTS.CANDIDATE.ASSESSMENT_ACCESS_REQUEST(shareLink));
      const next = data?.data as AccessRequestState;
      if (
        next.status === AccessGateStatus.APPROVED ||
        next.status === AccessGateStatus.NOT_REQUIRED
      ) {
        onApproved();
        return;
      }
      setState(next);
    } catch {
      /* transient: try again on the next tick */
    }
  }, [shareLink, onApproved]);

  // Poll for the decision, but not while the tab is hidden.
  useEffect(() => {
    const id = globalThis.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, ACCESS_REQUEST_POLL_MS);
    return () => globalThis.clearInterval(id);
  }, [check]);

  // Tick once a second only while a cooldown countdown is on screen.
  const retryAt = state.retry_at ? parseApiDate(state.retry_at).getTime() : null;
  useEffect(() => {
    if (state.status !== AccessGateStatus.COOLDOWN || retryAt === null) return;
    const id = globalThis.setInterval(() => setNow(Date.now()), 1000);
    return () => globalThis.clearInterval(id);
  }, [state.status, retryAt]);

  if (state.status === AccessGateStatus.PENDING) {
    return (
      <LinkStatusScreen status="approval_pending" message={ACCESS_REQUEST_COPY.PENDING}>
        {state.requested_at && (
          <p className={styles.details}>
            {ACCESS_REQUEST_COPY.REQUESTED_ON} {formatDateTime(state.requested_at)}
            {state.expires_at && (
              <>
                {" · "}
                {ACCESS_REQUEST_COPY.EXPIRES_ON} {formatDateTime(state.expires_at)}
              </>
            )}
          </p>
        )}
      </LinkStatusScreen>
    );
  }

  const waiting = state.status === AccessGateStatus.COOLDOWN && retryAt !== null && now < retryAt;
  // Pending earlier and now gone: expired (or just rejected, which shows as a cooldown).
  const message =
    state.status === AccessGateStatus.COOLDOWN
      ? ACCESS_REQUEST_COPY.DECLINED
      : ACCESS_REQUEST_COPY.EXPIRED;

  return (
    <LinkStatusScreen status="approval_declined" message={message}>
      {waiting && state.retry_at && (
        <p className={styles.wait}>
          {ACCESS_REQUEST_COPY.COOLDOWN_WAIT} {formatDateTime(state.retry_at)}
        </p>
      )}
      <div className={styles.actions}>
        <Button onClick={onRequestAgain} disabled={waiting}>
          {ACCESS_REQUEST_COPY.REQUEST_AGAIN}
        </Button>
      </div>
    </LinkStatusScreen>
  );
}
