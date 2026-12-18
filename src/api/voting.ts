import { ApiError, type ApiErrorEnvelope } from "@/api/client";
import { getStoredVoterToken } from "@/api/voters";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export type AssemblyType = "NATIONAL" | "PROVINCIAL";

export interface BallotSigningPublicKey {
  public_modulus_hex: string;
  public_exponent: number;
  key_fingerprint_sha256: string;
}

export interface BallotCandidate {
  id: string;
  display_number?: number;
  ballot_position: number;
  full_name: string;
  full_name_ur: string;
  party_name: string;
  party_name_ur: string;
  party_flag_url?: string | null;
  symbol_name: string;
  symbol_name_ur: string;
  symbol_image_url?: string | null;
  tts_label: string;
  tts_label_ur: string;
  confirmation_prompt: string;
  confirmation_prompt_ur: string;
}

/**
 * Candidate enriched with ephemeral per-session randomized display number (1..N).
 */
export interface NumberedBallotCandidate extends BallotCandidate {
  display_number: number;
}

export interface AssemblyBallot {
  election_constituency_id: string;
  constituency_code: string;
  constituency_name: string;
  constituency_name_ur: string;
  assembly_type: AssemblyType;
  already_voted: boolean;
  randomized_for_session?: boolean;
  signing_public_key: BallotSigningPublicKey;
  candidates: BallotCandidate[];
}

export type ParticipationStage = "DRAFT" | "CONFIRMED" | "CAST";

export interface VoterBallotsOverview {
  election_id: string;
  election_code: string;
  election_title: string;
  election_title_ur: string;
  already_voted_na: boolean;
  already_voted_pa: boolean;
  na_participation_stage?: ParticipationStage | null;
  pa_participation_stage?: ParticipationStage | null;
  national_ballot: AssemblyBallot;
  provincial_ballot: AssemblyBallot;
}

export interface BallotAuthorizationResponse {
  assembly_type: AssemblyType;
  election_constituency: string;
  blinded_signature_hex: string;
  key_fingerprint_sha256: string;
}

export interface AnonymousBallotCastPayload {
  election_constituency: string;
  election_candidate: string;
  token_hex: string;
  unblinded_signature_hex: string;
}

export interface AnonymousBallotReceipt {
  id: string;
  receipt_code: string;
  assembly_type: AssemblyType;
  constituency_code: string;
  cast_at: string;
}

async function parseErrorAndThrow(response: Response): Promise<never> {
  const raw = await response.text();
  let parsed: unknown = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  const envelope = parsed as Partial<ApiErrorEnvelope> | null;
  const errObj = envelope?.error;
  throw new ApiError({
    status: response.status,
    code: errObj?.code ?? `HTTP_${response.status}`,
    message: errObj?.message ?? response.statusText ?? "Voting request failed.",
    accessibleMessage:
      errObj?.accessible_message ?? errObj?.message ?? "Something went wrong while processing your ballot.",
    details: errObj?.details ?? null,
    requestId: errObj?.request_id ?? response.headers.get("X-Request-ID") ?? null,
  });
}

async function authenticatedVoterVotingRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getStoredVoterToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "omit",
  });

  if (!response.ok) {
    await parseErrorAndThrow(response);
  }
  return (await response.json()) as T;
}

export function fetchVoterBallotsMe(): Promise<VoterBallotsOverview> {
  return authenticatedVoterVotingRequest<VoterBallotsOverview>("/voting/ballots/me/", { method: "GET" });
}

export function updateVoterParticipationProgress(
  assemblyType: AssemblyType,
  stage: "DRAFT" | "CONFIRMED",
): Promise<{
  assembly_type: AssemblyType;
  stage: ParticipationStage | null;
  na_participation_stage: ParticipationStage | null;
  pa_participation_stage: ParticipationStage | null;
}> {
  return authenticatedVoterVotingRequest("/voting/progress/", {
    method: "PATCH",
    body: JSON.stringify({ assembly_type: assemblyType, stage }),
  });
}

export function authorizeBlindBallot(
  assemblyType: AssemblyType,
  blindedTokenHex: string,
): Promise<BallotAuthorizationResponse> {
  return authenticatedVoterVotingRequest<BallotAuthorizationResponse>("/voting/authorizations/", {
    method: "POST",
    body: JSON.stringify({
      assembly_type: assemblyType,
      blinded_token_hex: blindedTokenHex,
    }),
  });
}

/**
 * STRICTLY UNAUTHENTICATED anonymous ballot cast (ADR-012):
 * Sends ZERO Authorization header and ZERO cookies so the server cannot link
 * the cast ballot to the voter's identity or session.
 */
export async function castAnonymousBallot(
  payload: AnonymousBallotCastPayload,
): Promise<AnonymousBallotReceipt> {
  const response = await fetch(`${API_BASE}/voting/ballots/`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    credentials: "omit",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    await parseErrorAndThrow(response);
  }
  return (await response.json()) as AnonymousBallotReceipt;
}
