export { ACCESS_REQUEST_SUCCESS, ACCESS_REQUEST_ERRORS, ACCESS_REQUEST_COPY } from "./messages";

/** Mirrors the backend's ACCESS_REQUEST_COOLDOWN_MINUTES. */
export const REJECT_COOLDOWN_MINUTES = 30;
export const POLL_INTERVAL_MS = 30_000;
export const COUNT_POLL_INTERVAL_MS = 60_000;
/** Dispatched after any approve/reject so the sidebar badge refreshes at once. */
export const ACCESS_REQUESTS_CHANGED_EVENT = "access-requests:changed";
