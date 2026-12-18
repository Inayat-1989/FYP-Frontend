import { apiRequest, buildQueryString, type PaginatedResponse } from "@/api/client";

export type ApprovalRequestType =
  | "ELECTION_TRANSITION"
  | "CITIZEN_CREATE"
  | "CITIZEN_UPDATE"
  | "CITIZEN_SOFT_DELETE"
  | "CSV_PROMOTE"
  | "MASTER_UPDATE"
  | "MASTER_SOFT_DELETE";

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

export interface ChangeApprovalRequest {
  id: string;
  request_type: ApprovalRequestType;
  target_model: string;
  target_id: string;
  target_label: string;
  safe_proposed_payload: Record<string, unknown>;
  before_snapshot: Record<string, unknown>;
  reason: string;
  status: ApprovalStatus;
  requested_by: string;
  requested_by_username: string;
  requested_by_role: string;
  reviewed_by: string | null;
  reviewed_by_username: string | null;
  review_note: string;
  reviewed_at: string | null;
  executed_result: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface GovernanceSummary {
  total_requests: number;
  pending_count: number;
  approved_count: number;
  rejected_count: number;
  withdrawn_count: number;
  pending_by_type: Record<string, number>;
}

export interface PendingApprovalAcceptedResponse {
  pending_approval: true;
  message: string;
  approval_request: ChangeApprovalRequest;
}

export function isPendingApprovalResponse(value: unknown): value is PendingApprovalAcceptedResponse {
  return Boolean(
    value &&
      typeof value === "object" &&
      "pending_approval" in value &&
      (value as { pending_approval?: unknown }).pending_approval === true,
  );
}

export function fetchGovernanceSummary(): Promise<GovernanceSummary> {
  return apiRequest<GovernanceSummary>("/governance/summary/", { method: "GET" });
}

export function fetchApprovalRequests(
  params: {
    status?: string;
    request_type?: string;
    search?: string;
    page?: number;
    page_size?: number;
  } = {},
): Promise<PaginatedResponse<ChangeApprovalRequest>> {
  const qs = buildQueryString(params);
  return apiRequest<PaginatedResponse<ChangeApprovalRequest>>(`/governance/approvals/${qs}`, {
    method: "GET",
  });
}

export function approveChangeRequest(id: string, reviewNote = ""): Promise<ChangeApprovalRequest> {
  return apiRequest<ChangeApprovalRequest>(`/governance/approvals/${id}/approve/`, {
    method: "POST",
    body: JSON.stringify({ review_note: reviewNote }),
  });
}

export function rejectChangeRequest(id: string, reviewNote: string): Promise<ChangeApprovalRequest> {
  return apiRequest<ChangeApprovalRequest>(`/governance/approvals/${id}/reject/`, {
    method: "POST",
    body: JSON.stringify({ review_note: reviewNote }),
  });
}

export function withdrawChangeRequest(id: string): Promise<ChangeApprovalRequest> {
  return apiRequest<ChangeApprovalRequest>(`/governance/approvals/${id}/withdraw/`, {
    method: "POST",
  });
}
