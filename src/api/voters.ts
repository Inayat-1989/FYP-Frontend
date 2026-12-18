import {
  ApiError,
  apiRequest,
  buildQueryString,
  type ApiErrorEnvelope,
  type PaginatedResponse,
} from "./client";

export type VoterAuthMethod = "FINGERPRINT_FIRST" | "CNIC_FIRST";
export type BiometricProvider = "WEBAUTHN" | "SIMULATED";
export type CivilStatus = "ACTIVE" | "SUSPENDED" | "DECEASED";
export type PreferredLanguage = "en" | "ur";

export interface TactileNavigationHint {
  action: string;
  key_zone: string;
  keys: string[];
  tts_prompt_en: string;
  tts_prompt_ur: string;
}

export interface PreVotingGuidanceResponse {
  has_open_election: boolean;
  election_code: string | null;
  election_title: string | null;
  election_title_ur: string | null;
  tts_welcome_en: string;
  tts_welcome_ur: string;
  supported_auth_methods: VoterAuthMethod[];
  navigation_hints: TactileNavigationHint[];
}

export interface VoterAuthOptionsResponse {
  challenge_token: string;
  challenge: string;
  auth_method: VoterAuthMethod;
  election_code: string;
  expires_at: string;
  public_key_options: Record<string, unknown>;
  citizen_name?: string | null;
  citizen_name_ur?: string | null;
  has_hardware_biometric?: boolean;
}

export interface VoterSessionInfo {
  id: string;
  auth_method: VoterAuthMethod;
  issued_at: string;
  last_activity_at: string;
  expires_at: string;
  remaining_seconds: number;
  is_active_session: boolean;
}

export interface ElectionVoterRecord {
  id: string;
  election: string;
  election_code: string;
  citizen: string;
  citizen_name: string;
  citizen_masked_cnic: string;
  na_election_constituency: string;
  na_constituency_code: string;
  pa_election_constituency: string;
  pa_constituency_code: string;
  na_polling_station_code: string | null;
  pa_polling_station_code: string | null;
  voter_status: string;
  created_at: string;
  updated_at: string;
}

export interface VoterAuthVerifyResponse {
  access_token: string;
  token_type: string;
  session: VoterSessionInfo;
  voter: ElectionVoterRecord;
  navigation_hints: TactileNavigationHint[];
}

export interface VoterSessionMeResponse {
  session: VoterSessionInfo;
  voter: ElectionVoterRecord;
  navigation_hints: TactileNavigationHint[];
}

export interface VotersSummary {
  generated_at: string;
  total_citizens: number;
  disabled_citizens: number;
  deceased_citizens: number;
  eligible_mvp_citizens: number;
  enrolled_biometric_citizens: number;
  total_materialized_voters: number;
}

export interface NadraCitizenRecord {
  id: string;
  masked_cnic: string;
  full_name: string;
  full_name_ur: string;
  civil_status: CivilStatus;
  is_disabled: boolean;
  is_deceased: boolean;
  is_eligible_for_mvp_voting: boolean;
  province: string;
  city: string;
  district: string;
  block_code: string;
  block_code_value: string;
  serial_number: number;
  preferred_language: PreferredLanguage;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface CreateNadraCitizenPayload {
  cnic: string;
  full_name: string;
  full_name_ur?: string;
  civil_status?: CivilStatus;
  is_disabled?: boolean;
  is_deceased?: boolean;
  province: string;
  city: string;
  district?: string;
  block_code: string;
  serial_number: number;
  preferred_language?: PreferredLanguage;
}

export interface UpdateNadraCitizenPayload {
  full_name?: string;
  full_name_ur?: string;
  civil_status?: CivilStatus;
  is_disabled?: boolean;
  is_deceased?: boolean;
  province?: string;
  city?: string;
  district?: string;
  block_code?: string;
  serial_number?: number;
  preferred_language?: PreferredLanguage;
}

export interface BiometricCredentialRecord {
  id: string;
  citizen: string;
  citizen_name: string;
  citizen_masked_cnic: string;
  credential_id: string;
  sign_count: number;
  aaguid: string;
  device_label: string;
  biometric_provider: BiometricProvider;
  is_active_credential: boolean;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BiometricRegisterOptionsResponse {
  challenge_token: string;
  challenge: string;
  expires_at: string;
  citizen_id: string;
  public_key_options: Record<string, unknown>;
}

export interface BlockCodeRecord {
  id: string;
  code: string;
  province: string;
  city: string;
  district: string;
  area_name: string;
  is_active: boolean;
}

export interface BlockSerialAssignmentRecord {
  id: string;
  block_code: string;
  block_code_value: string;
  serial_number: number;
  citizen: string;
  citizen_name: string;
  citizen_masked_cnic: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const VOTER_TOKEN_STORAGE_KEY = "evoting_voter_access_token";

export function getStoredVoterToken(): string | null {
  try {
    return window.sessionStorage.getItem(VOTER_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredVoterToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(VOTER_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(VOTER_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors; HttpOnly voter cookie still works.
  }
}

/**
 * Isolated voter-booth HTTP helper so Admin Bearer tokens are never sent to Voter endpoints.
 */
async function voterApiRequest<T>(path: string, init?: RequestInit, includeVoterToken = false): Promise<T> {
  const token = includeVoterToken ? getStoredVoterToken() : null;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init?.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init?.headers as Record<string, string> | undefined),
  };

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...init,
      headers,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Unable to reach the E-Voting backend server.",
      accessibleMessage: "Cannot connect to the voting server right now. Please notify the polling officer.",
    });
  }

  let payload: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const envelope = (payload as Partial<ApiErrorEnvelope> | null)?.error;
    throw new ApiError({
      status: response.status,
      code: envelope?.code ?? `HTTP_${response.status}`,
      message: envelope?.message ?? `Request failed with status ${response.status}.`,
      accessibleMessage:
        envelope?.accessible_message ?? envelope?.message ?? `Request failed with status ${response.status}.`,
      details: envelope?.details ?? null,
      requestId: envelope?.request_id ?? response.headers.get("X-Request-ID"),
    });
  }

  return payload as T;
}

/* ---------- Public / Voter Booth Endpoints ---------- */

export function fetchPreVotingGuidance(): Promise<PreVotingGuidanceResponse> {
  return voterApiRequest<PreVotingGuidanceResponse>("/voters/auth/guidance/", undefined, false);
}

export function requestVoterAuthOptions(payload: {
  auth_method: VoterAuthMethod;
  cnic?: string;
}): Promise<VoterAuthOptionsResponse> {
  return voterApiRequest<VoterAuthOptionsResponse>(
    "/voters/auth/options/",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false,
  );
}

export function verifyVoterAuth(payload: {
  challenge_token: string;
  credential: Record<string, unknown>;
  biometric_provider?: BiometricProvider;
}): Promise<VoterAuthVerifyResponse> {
  return voterApiRequest<VoterAuthVerifyResponse>(
    "/voters/auth/verify/",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false,
  );
}

export function fetchVoterSessionMe(): Promise<VoterSessionMeResponse> {
  return voterApiRequest<VoterSessionMeResponse>("/voters/session/me/", undefined, true);
}

export function logoutVoterSession(): Promise<{ detail: string }> {
  return voterApiRequest<{ detail: string }>(
    "/voters/session/logout/",
    {
      method: "POST",
    },
    true,
  );
}

/* ---------- Admin Portal Citizens, Biometrics & Voters Endpoints ---------- */

export function fetchVotersSummary(): Promise<VotersSummary> {
  return apiRequest<VotersSummary>("/voters/summary/");
}

export function fetchCitizens(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  is_disabled?: boolean;
  is_deceased?: boolean;
  civil_status?: string;
}): Promise<PaginatedResponse<NadraCitizenRecord>> {
  return apiRequest<PaginatedResponse<NadraCitizenRecord>>(`/voters/citizens/${buildQueryString(params)}`);
}

export function createCitizen(payload: CreateNadraCitizenPayload): Promise<NadraCitizenRecord> {
  return apiRequest<NadraCitizenRecord>("/voters/citizens/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateCitizen(id: string, payload: UpdateNadraCitizenPayload): Promise<NadraCitizenRecord> {
  return apiRequest<NadraCitizenRecord>(`/voters/citizens/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchElectionVoters(params?: {
  page?: number;
  page_size?: number;
  search?: string;
}): Promise<PaginatedResponse<ElectionVoterRecord>> {
  return apiRequest<PaginatedResponse<ElectionVoterRecord>>(`/voters/election-voters/${buildQueryString(params)}`);
}

export function fetchBiometricCredentials(params?: {
  page?: number;
  page_size?: number;
  search?: string;
}): Promise<PaginatedResponse<BiometricCredentialRecord>> {
  return apiRequest<PaginatedResponse<BiometricCredentialRecord>>(`/voters/credentials/${buildQueryString(params)}`);
}

export function revokeBiometricCredential(id: string): Promise<BiometricCredentialRecord> {
  return apiRequest<BiometricCredentialRecord>(`/voters/credentials/${id}/revoke/`, {
    method: "POST",
  });
}

export function requestBiometricRegisterOptions(citizenId: string): Promise<BiometricRegisterOptionsResponse> {
  return apiRequest<BiometricRegisterOptionsResponse>("/voters/biometrics/register/options/", {
    method: "POST",
    body: JSON.stringify({ citizen: citizenId }),
  });
}

export function verifyBiometricRegister(payload: {
  challenge_token: string;
  credential: Record<string, unknown>;
  biometric_provider?: BiometricProvider;
  device_label?: string;
}): Promise<BiometricCredentialRecord> {
  return apiRequest<BiometricCredentialRecord>("/voters/biometrics/register/verify/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchBlockCodes(params?: {
  page?: number;
  page_size?: number;
  search?: string;
}): Promise<PaginatedResponse<BlockCodeRecord>> {
  return apiRequest<PaginatedResponse<BlockCodeRecord>>(`/constituencies/blocks/${buildQueryString(params)}`);
}

export function fetchBlockSerialAssignments(params?: {
  page?: number;
  page_size?: number;
  block_code?: string;
  serial_number?: number;
  search?: string;
}): Promise<PaginatedResponse<BlockSerialAssignmentRecord>> {
  return apiRequest<PaginatedResponse<BlockSerialAssignmentRecord>>(
    `/voters/block-serials/${buildQueryString(params)}`,
  );
}
