export const ACCESS_REQUEST_SUCCESS = {
  APPROVED: (name: string) => `Access approved for ${name}.`,
  REJECTED: (name: string) => `Request from ${name} rejected.`,
} as const;

export const ACCESS_REQUEST_ERRORS = {
  LOAD_FAILED: "Failed to load access requests.",
} as const;

export const ACCESS_REQUEST_COPY = {
  PAGE_TITLE: "Access Requests",
  PAGE_SUBTITLE: "Candidates asking to open an assessment they have not taken before",
  PANEL_TITLE: "Pending access requests",
  EMPTY: "No pending access requests",
  EMPTY_HINT:
    "New requests appear here when a candidate opens an assessment they have not taken before.",
  REJECT_TITLE: "Reject access request",
  REJECT_CONFIRM: "Reject request",
  rejectBody: (candidate: string, assessment: string, minutes: number) =>
    `${candidate} will not be able to open ${assessment}, and cannot ask again for ${minutes} minutes. The request is removed for every other administrator as well.`,
  daysLeft: (days: number) => (days === 1 ? "1 day left" : `${days} days left`),
} as const;
