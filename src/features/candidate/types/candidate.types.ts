import type { AccessGateStatus } from "@/constants/enums";

// ─── New-assessment approval ──────────────────────────────────────────────────

/** What the candidate endpoints return INSTEAD of assessment details while approval is needed. */
export interface AccessRequestState {
  status: AccessGateStatus;
  requested_at?: string;
  expires_at?: string;
  retry_at?: string;
}

// ─── Registration ─────────────────────────────────────────────────────────────

export interface GooglePrefillData {
  email: string;
  first_name: string;
  last_name: string;
  google_id: string;
  picture: string;
}

// ─── Re-exports of domain types heavily used in this feature ──────────────────

export type {
  CandidateQuestion,
  CandidateQuestionOption,
  CandidateSubmissionDetail,
  SessionState,
  WsMessage,
  MonitoringConfig,
  RoundConfig,
  RoundData,
  Submission,
  SubmissionStatusResponse,
  MalpracticeEvent,
  Screenshot,
  CandidateSchedule,
  VersionSummary,
  RoundResult,
  QuestionAnswer,
} from "@/types";
