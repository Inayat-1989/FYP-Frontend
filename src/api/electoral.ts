import { apiRequest, buildQueryString, type PaginatedResponse } from "@/api/client";
import type { AssemblyType } from "@/api/voting";

export interface ConstituencyRecord {
  id: string;
  code: string;
  name: string;
  name_ur: string;
  assembly_type: AssemblyType;
  parent_na_constituency: string | null;
  parent_na_code: string | null;
  province: string;
  district: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BlockCodeRecord {
  id: string;
  code: string;
  province: string;
  city: string;
  district: string;
  area_name: string;
  is_active: boolean;
  created_at: string;
}

export interface ElectionConstituencyRecord {
  id: string;
  election: string;
  election_code: string;
  constituency: string;
  constituency_code: string;
  constituency_name: string;
  parent_na_code: string | null;
  assembly_type: AssemblyType;
  expected_eligible_voters: number;
  is_active: boolean;
  created_at: string;
}

export interface ElectionBlockMappingRecord {
  id: string;
  election: string;
  election_code: string;
  block_code: string;
  block_code_value: string;
  na_election_constituency: string;
  na_constituency_code: string;
  pa_election_constituency: string;
  pa_constituency_code: string;
  na_voter_count: number;
  pa_voter_count: number;
  created_at: string;
}

export interface PoliticalPartyRecord {
  id: string;
  code: string;
  name: string;
  name_ur: string;
  short_name: string;
  flag_image_url: string | null;
  is_independent_group: boolean;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
  created_by?: string | null;
  updated_by?: string | null;
}

export interface ElectoralSymbolRecord {
  id: string;
  code: string;
  name: string;
  name_ur: string;
  party: string | null;
  party_code: string | null;
  image_path: string;
  symbol_image_url: string | null;
  tts_label: string;
  tts_label_ur: string;
  accessible_description: string;
  accessible_description_ur: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  created_by?: string | null;
  updated_by?: string | null;
}

export interface CandidateRecord {
  id: string;
  full_name: string;
  full_name_ur: string;
  party: string | null;
  party_code: string | null;
  party_name: string | null;
  biography: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
  created_by?: string | null;
  updated_by?: string | null;
}

export interface ElectionCandidateRecord {
  id: string;
  election: string;
  election_code: string;
  election_constituency: string;
  constituency_code: string;
  assembly_type: AssemblyType;
  candidate: string;
  candidate_name: string;
  candidate_name_ur: string;
  party: string | null;
  party_code: string | null;
  party_name: string | null;
  party_flag_url?: string | null;
  symbol: string;
  symbol_code: string;
  symbol_name: string;
  symbol_image_url?: string | null;
  ballot_position: number;
  is_approved: boolean;
  tts_label: string;
  tts_label_ur: string;
  accessible_description?: string;
  accessible_description_ur?: string;
  confirmation_prompt?: string;
  confirmation_prompt_ur?: string;
  created_at?: string;
  updated_at?: string;
  created_by?: string | null;
  updated_by?: string | null;
}

export interface PollingStationRecord {
  id: string;
  code: string;
  name: string;
  name_ur: string;
  province: string;
  city: string;
  address: string;
  is_accessible_venue: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ElectionPollingStationRecord {
  id: string;
  election: string;
  election_code: string;
  polling_station: string;
  polling_station_code: string;
  polling_station_name: string;
  booth_count: number;
  is_active: boolean;
}

export interface PollingStationConstituencyRecord {
  id: string;
  election_id: string;
  election_polling_station: string;
  polling_station_code: string;
  election_constituency: string;
  constituency_code: string;
  assembly_type: AssemblyType;
}

export interface PollingStationSerialRangeRecord {
  id: string;
  election: string;
  election_code: string;
  polling_station_constituency: string;
  polling_station_code: string;
  constituency_code: string;
  assembly_type: AssemblyType;
  block_code: string;
  block_code_value: string;
  serial_start: number;
  serial_end: number;
  capacity: number;
}

interface ListParams {
  page?: number;
  page_size?: number;
  search?: string;
  election?: string;
  assembly_type?: string;
}

// Constituencies & Blocks
export function fetchConstituencies(params?: ListParams): Promise<PaginatedResponse<ConstituencyRecord>> {
  return apiRequest(`/constituencies/${buildQueryString({ ...params })}`);
}

export function createConstituency(payload: {
  code: string;
  name: string;
  name_ur?: string;
  assembly_type: AssemblyType;
  parent_na_constituency?: string | null;
  province: string;
  district?: string;
}): Promise<ConstituencyRecord> {
  return apiRequest("/constituencies/", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchBlocks(params?: ListParams): Promise<PaginatedResponse<BlockCodeRecord>> {
  return apiRequest(`/constituencies/blocks/${buildQueryString({ ...params })}`);
}

export function createBlockCode(payload: {
  code: string;
  province: string;
  city: string;
  district?: string;
  area_name?: string;
}): Promise<BlockCodeRecord> {
  return apiRequest("/constituencies/blocks/", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchElectionConstituencies(
  params?: ListParams,
): Promise<PaginatedResponse<ElectionConstituencyRecord>> {
  return apiRequest(`/constituencies/election-constituencies/${buildQueryString({ ...params })}`);
}

export function createElectionConstituency(payload: {
  election: string;
  constituency: string;
  expected_eligible_voters: number;
}): Promise<ElectionConstituencyRecord> {
  return apiRequest("/constituencies/election-constituencies/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchBlockMappings(params?: ListParams): Promise<PaginatedResponse<ElectionBlockMappingRecord>> {
  return apiRequest(`/constituencies/block-mappings/${buildQueryString({ ...params })}`);
}

export function createBlockMapping(payload: {
  election: string;
  block_code: string;
  na_election_constituency: string;
  pa_election_constituency: string;
  na_voter_count: number;
  pa_voter_count: number;
}): Promise<ElectionBlockMappingRecord> {
  return apiRequest("/constituencies/block-mappings/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Parties, Symbols & Candidates
export function fetchPoliticalParties(params?: ListParams): Promise<PaginatedResponse<PoliticalPartyRecord>> {
  return apiRequest(`/candidates/parties/${buildQueryString({ ...params })}`);
}

export function createPoliticalParty(payload: {
  code: string;
  name: string;
  name_ur?: string;
  short_name?: string;
  is_independent_group?: boolean;
  flag_image?: File | null;
}): Promise<PoliticalPartyRecord> {
  if (payload.flag_image) {
    const form = new FormData();
    form.append("code", payload.code);
    form.append("name", payload.name);
    if (payload.name_ur) form.append("name_ur", payload.name_ur);
    if (payload.short_name) form.append("short_name", payload.short_name);
    if (payload.is_independent_group !== undefined) {
      form.append("is_independent_group", String(payload.is_independent_group));
    }
    form.append("flag_image", payload.flag_image);
    return apiRequest("/candidates/parties/", { method: "POST", body: form });
  }
  const { flag_image: _ignored, ...jsonPayload } = payload;
  return apiRequest("/candidates/parties/", { method: "POST", body: JSON.stringify(jsonPayload) });
}

export function updatePoliticalParty(
  id: string,
  payload: {
    name?: string;
    name_ur?: string;
    short_name?: string;
    is_active?: boolean;
    flag_image?: File | null;
  },
): Promise<PoliticalPartyRecord> {
  if (payload.flag_image instanceof File) {
    const form = new FormData();
    if (payload.name !== undefined) form.append("name", payload.name);
    if (payload.name_ur !== undefined) form.append("name_ur", payload.name_ur);
    if (payload.short_name !== undefined) form.append("short_name", payload.short_name);
    if (payload.is_active !== undefined) form.append("is_active", String(payload.is_active));
    form.append("flag_image", payload.flag_image);
    return apiRequest(`/candidates/parties/${id}/`, { method: "PATCH", body: form });
  }
  return apiRequest(`/candidates/parties/${id}/`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function fetchElectoralSymbols(params?: ListParams): Promise<PaginatedResponse<ElectoralSymbolRecord>> {
  return apiRequest(`/candidates/symbols/${buildQueryString({ ...params })}`);
}

export function createElectoralSymbol(payload: {
  code: string;
  name: string;
  name_ur?: string;
  party?: string | null;
  tts_label: string;
  tts_label_ur?: string;
  accessible_description: string;
  accessible_description_ur?: string;
  symbol_image?: File | null;
}): Promise<ElectoralSymbolRecord> {
  if (payload.symbol_image) {
    const form = new FormData();
    form.append("code", payload.code);
    form.append("name", payload.name);
    if (payload.name_ur) form.append("name_ur", payload.name_ur);
    if (payload.party) form.append("party", payload.party);
    form.append("tts_label", payload.tts_label);
    if (payload.tts_label_ur) form.append("tts_label_ur", payload.tts_label_ur);
    form.append("accessible_description", payload.accessible_description);
    if (payload.accessible_description_ur) {
      form.append("accessible_description_ur", payload.accessible_description_ur);
    }
    form.append("symbol_image", payload.symbol_image);
    return apiRequest("/candidates/symbols/", { method: "POST", body: form });
  }
  const { symbol_image: _ignored, ...jsonPayload } = payload;
  return apiRequest("/candidates/symbols/", { method: "POST", body: JSON.stringify(jsonPayload) });
}

export function updateElectoralSymbol(
  id: string,
  payload: {
    name?: string;
    name_ur?: string;
    party?: string | null;
    tts_label?: string;
    accessible_description?: string;
    is_active?: boolean;
    symbol_image?: File | null;
  },
): Promise<ElectoralSymbolRecord> {
  if (payload.symbol_image instanceof File) {
    const form = new FormData();
    if (payload.name !== undefined) form.append("name", payload.name);
    if (payload.name_ur !== undefined) form.append("name_ur", payload.name_ur);
    if (payload.party) form.append("party", payload.party);
    if (payload.tts_label !== undefined) form.append("tts_label", payload.tts_label);
    if (payload.accessible_description !== undefined) {
      form.append("accessible_description", payload.accessible_description);
    }
    if (payload.is_active !== undefined) form.append("is_active", String(payload.is_active));
    form.append("symbol_image", payload.symbol_image);
    return apiRequest(`/candidates/symbols/${id}/`, { method: "PATCH", body: form });
  }
  return apiRequest(`/candidates/symbols/${id}/`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function fetchCandidates(params?: ListParams): Promise<PaginatedResponse<CandidateRecord>> {
  return apiRequest(`/candidates/${buildQueryString({ ...params })}`);
}

export function createCandidate(payload: {
  full_name: string;
  full_name_ur?: string;
  party?: string | null;
  biography?: string;
}): Promise<CandidateRecord> {
  return apiRequest("/candidates/", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchElectionNominations(params?: ListParams): Promise<PaginatedResponse<ElectionCandidateRecord>> {
  return apiRequest(`/candidates/nominations/${buildQueryString({ ...params })}`);
}

export function createElectionNomination(payload: {
  election?: string;
  election_constituency: string;
  candidate: string;
  party?: string | null;
  symbol: string;
  ballot_position: number;
}): Promise<ElectionCandidateRecord> {
  return apiRequest("/candidates/nominations/", { method: "POST", body: JSON.stringify(payload) });
}

// Polling Stations & Serial Ranges
export function fetchPollingStations(params?: ListParams): Promise<PaginatedResponse<PollingStationRecord>> {
  return apiRequest(`/polling/${buildQueryString({ ...params })}`);
}

export function createPollingStation(payload: {
  code: string;
  name: string;
  name_ur?: string;
  province: string;
  city: string;
  address?: string;
  is_accessible_venue?: boolean;
}): Promise<PollingStationRecord> {
  return apiRequest("/polling/", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchElectionPollingStations(
  params?: ListParams,
): Promise<PaginatedResponse<ElectionPollingStationRecord>> {
  return apiRequest(`/polling/election-stations/${buildQueryString({ ...params })}`);
}

export function createElectionPollingStation(payload: {
  election: string;
  polling_station: string;
  booth_count: number;
}): Promise<ElectionPollingStationRecord> {
  return apiRequest("/polling/election-stations/", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchStationConstituencies(
  params?: ListParams,
): Promise<PaginatedResponse<PollingStationConstituencyRecord>> {
  return apiRequest(`/polling/station-constituencies/${buildQueryString({ ...params })}`);
}

export function fetchSerialRanges(params?: ListParams): Promise<PaginatedResponse<PollingStationSerialRangeRecord>> {
  return apiRequest(`/polling/serial-ranges/${buildQueryString({ ...params })}`);
}

export function createSerialRange(payload: {
  polling_station_constituency: string;
  block_code: string;
  serial_start: number;
  serial_end: number;
}): Promise<PollingStationSerialRangeRecord> {
  return apiRequest("/polling/serial-ranges/", { method: "POST", body: JSON.stringify(payload) });
}
