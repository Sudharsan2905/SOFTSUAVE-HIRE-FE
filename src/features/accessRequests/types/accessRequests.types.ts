import type { AccessRequestStatus, PaginationMeta } from "@/types";

export interface AccessRequest {
  id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  assessment_id: string;
  assessment_name: string;
  workspace_id: string;
  status: AccessRequestStatus;
  prior_assessment_count: number;
  requested_at: string;
  expires_at: string;
  decided_at?: string | null;
}

export interface AccessRequestList {
  requests: AccessRequest[];
  pagination: PaginationMeta;
}
