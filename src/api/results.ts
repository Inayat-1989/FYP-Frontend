import { apiRequest, buildQueryString } from "@/api/client";
import type { AssemblyType } from "@/api/voting";

export interface TurnoutConstituencyRow {
  election_constituency_id: string;
  constituency_code: string;
  constituency_name: string;
  assembly_type: AssemblyType;
  expected_eligible_voters: number;
  participation_count: number;
  anonymous_ballot_count: number;
  turnout_percent: number;
}

export interface AssemblyFunnelCounts {
  not_started: number;
  draft: number;
  confirmed: number;
  cast: number;
}

export interface LiveTurnoutSummary {
  generated_at: string;
  election_id: string;
  election_code: string;
  election_status: string;
  results_embargoed: boolean;
  materialized_voters_count: number;
  national_participation_count: number;
  provincial_participation_count: number;
  participation_funnel?: {
    na: AssemblyFunnelCounts;
    pa: AssemblyFunnelCounts;
  };
  constituencies: TurnoutConstituencyRow[];
}

export interface CandidateTallyRow {
  election_candidate_id: string;
  ballot_position: number;
  candidate_name: string;
  candidate_name_ur: string;
  party_name: string;
  symbol_name: string;
  vote_count: number;
  vote_share_percent: number;
}

export interface ConstituencyResultItem {
  election_constituency_id: string;
  constituency_code: string;
  constituency_name: string;
  assembly_type: AssemblyType;
  total_participation_count: number;
  total_anonymous_ballots: number;
  discrepancy_count: number;
  is_reconciled: boolean;
  is_tie: boolean;
  winner_candidate_name: string | null;
  candidate_tallies: CandidateTallyRow[];
}

export interface ElectionResultsPayload {
  generated_at: string;
  election_id: string;
  election_code: string;
  election_status: string;
  all_constituencies_reconciled: boolean;
  constituencies: ConstituencyResultItem[];
}

export function fetchLiveTurnout(electionId?: string): Promise<LiveTurnoutSummary> {
  const qs = buildQueryString(electionId ? { election: electionId } : {});
  return apiRequest<LiveTurnoutSummary>(`/results/turnout/${qs}`, { method: "GET" });
}

export function fetchElectionResults(electionId: string): Promise<ElectionResultsPayload> {
  return apiRequest<ElectionResultsPayload>(`/results/elections/${electionId}/`, {
    method: "GET",
  });
}

export interface ConservationConstituencyRow {
  election_constituency_id: string;
  constituency_code: string;
  constituency_name: string;
  assembly_type: AssemblyType;
  snapshot_frozen: boolean;
  snapshot_hash_sha256: string | null;
  eligible_disabled_snapshot: number;
  voted_participation_count: number;
  not_voted_eligible_count: number;
  ballot_issuance_count: number;
  anonymous_ballot_count: number;
  candidate_tally_sum: number | null;
  roll_conservation_ok: boolean;
  box_conservation_ok: boolean;
  tally_conservation_ok: boolean;
  hash_chain_ok: boolean;
  all_checks_passed: boolean;
}

export interface ElectionConservationReport {
  generated_at: string;
  election_id: string;
  election_code: string;
  election_status: string;
  results_embargoed: boolean;
  snapshot_captured: boolean;
  totals: {
    eligible_disabled_snapshot: number;
    voted_participation_count: number;
    not_voted_eligible_count: number;
    ballot_issuance_count: number;
    anonymous_ballot_count: number;
    candidate_tally_sum: number | null;
  };
  invariants: {
    roll_conservation_ok: boolean;
    box_conservation_ok: boolean;
    tally_conservation_ok: boolean;
    hash_chain_ok: boolean;
  };
  hash_chain: {
    valid: boolean;
    total_ballots_checked: number;
    broken_links: Array<Record<string, unknown>>;
  };
  all_checks_passed: boolean;
  constituencies: ConservationConstituencyRow[];
}

export function fetchElectionConservationAudit(electionId: string): Promise<ElectionConservationReport> {
  return apiRequest<ElectionConservationReport>(`/results/elections/${electionId}/conservation/`, {
    method: "GET",
  });
}

export function computeElectionResults(electionId: string): Promise<ElectionResultsPayload> {
  return apiRequest<ElectionResultsPayload>(`/results/elections/${electionId}/compute/`, {
    method: "POST",
  });
}
