import { apiRequest, buildQueryString, type PaginatedResponse } from "./client";

export type ElectionStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "OPEN"
  | "SUSPENDED"
  | "CLOSED"
  | "TALLYING"
  | "CERTIFIED"
  | "CANCELLED";

export interface ElectionRecord {
  id: string;
  code: string;
  title: string;
  title_ur: string;
  description: string;
  status: ElectionStatus;
  timezone_name: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  opened_at: string | null;
  closed_at: string | null;
  frozen_at: string | null;
  certified_at: string | null;
  cancelled_at: string | null;
  reconciliation_verified_at: string | null;
  is_configuration_frozen: boolean;
  is_within_schedule_window: boolean;
  constituency_count: number;
  block_mapping_count: number;
  candidate_count: number;
  polling_station_count: number;
  created_at: string;
  updated_at: string;
  created_by_username: string | null;
  updated_by_username: string | null;
}

export interface ElectionsSummary {
  generated_at: string;
  total_elections: number;
  open_election_id: string | null;
  open_election_code: string | null;
  elections_by_status: Array<{ status: ElectionStatus; label: string; count: number }>;
}

export interface ReconciliationDiscrepancy {
  code: string;
  message: string;
  [key: string]: unknown;
}

export interface ElectionReconciliationReport {
  election_id: string;
  election_code: string;
  status: ElectionStatus;
  is_reconciled: boolean;
  total_na_constituencies: number;
  total_pa_constituencies: number;
  total_block_mappings: number;
  total_na_expected_voters: number;
  total_pa_expected_voters: number;
  total_block_na_voters: number;
  total_block_pa_voters: number;
  na_breakdowns: Array<{
    election_constituency_id: string;
    code: string;
    name: string;
    expected_eligible_voters: number;
    child_pa_expected_sum: number;
    block_voter_sum: number;
    block_count: number;
    delta: number;
    is_matched: boolean;
  }>;
  discrepancies: ReconciliationDiscrepancy[];
  checked_at: string;
}

export function fetchElectionsSummary(): Promise<ElectionsSummary> {
  return apiRequest<ElectionsSummary>("/elections/summary/");
}

export function fetchElections(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  status?: string;
}): Promise<PaginatedResponse<ElectionRecord>> {
  return apiRequest<PaginatedResponse<ElectionRecord>>(`/elections/${buildQueryString(params)}`);
}

export function createElection(payload: {
  code: string;
  title: string;
  title_ur?: string;
  description?: string;
  timezone_name?: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
}): Promise<ElectionRecord> {
  return apiRequest<ElectionRecord>("/elections/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchElectionReconciliation(electionId: string): Promise<ElectionReconciliationReport> {
  return apiRequest<ElectionReconciliationReport>(`/elections/${electionId}/reconciliation/`);
}

export function transitionElectionStatus(
  electionId: string,
  payload: { target_status: ElectionStatus; reason?: string },
): Promise<ElectionRecord> {
  return apiRequest<ElectionRecord>(`/elections/${electionId}/transition/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
