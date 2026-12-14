import { apiRequest, buildQueryString, type PaginatedResponse } from "./client";

export type AdminRole = "CREATOR_SUPERUSER" | "SUPER_ADMIN" | "ELECTION_MANAGER" | "VIEWER";

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  otp_email: string;
  effective_otp_email: string;
  first_name: string;
  last_name: string;
  role: AdminRole;
  is_active: boolean;
  has_pin_configured: boolean;
  pin_updated_at: string | null;
  is_locked_out: boolean;
  locked_until: string | null;
  last_login: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  created_by_username: string | null;
  updated_by: string | null;
  updated_by_username: string | null;
}

export interface AdminSessionInfo {
  id: string;
  user: string;
  username: string;
  issued_at: string;
  last_activity_at: string;
  access_expires_at?: string | null;
  expires_at: string;
  revoked_at: string | null;
  revocation_reason: string;
  ip_address: string | null;
  user_agent: string;
  is_active_session: boolean;
}

export interface PasswordLoginResponse {
  challenge_token: string;
  next_step: string;
  stage: string;
  masked_otp_email: string;
  expires_at: string;
}

export interface OtpVerifyResponse {
  challenge_token: string;
  next_step: string;
  stage: string;
  expires_at: string;
}

export interface PinLoginResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  session_id: string;
  access_expires_at: string;
  expires_at: string;
  user: AdminUser;
}

export interface AdminMeResponse {
  user: AdminUser;
  session: AdminSessionInfo | null;
}

export interface AdminActionStatus {
  detail: string;
  revoked_sessions?: number;
}

export interface AdminDashboardSummary {
  generated_at: string;
  total_admins: number;
  active_admins: number;
  inactive_admins: number;
  locked_admins: number;
  active_sessions_count: number;
  failed_logins_last_24h: number;
  admins_by_role: Array<{ role: AdminRole; label: string; count: number }>;
  recent_audit_breakdown_24h: Array<{ action: string; count: number }>;
}

export interface AuditEventRecord {
  id: string;
  actor: string | null;
  actor_username: string | null;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  reason: string;
  ip_address: string | null;
  user_agent: string;
  metadata: Record<string, unknown>;
  occurred_at: string;
}

export function loginPassword(payload: { identifier: string; password: string }): Promise<PasswordLoginResponse> {
  return apiRequest<PasswordLoginResponse>("/accounts/auth/login/password/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function verifyOtp(payload: { challenge_token: string; otp_code: string }): Promise<OtpVerifyResponse> {
  return apiRequest<OtpVerifyResponse>("/accounts/auth/login/otp/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function resendOtp(payload: { challenge_token: string }): Promise<PasswordLoginResponse> {
  return apiRequest<PasswordLoginResponse>("/accounts/auth/login/otp/resend/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function verifyPin(payload: { challenge_token: string; pin: string }): Promise<PinLoginResponse> {
  return apiRequest<PinLoginResponse>("/accounts/auth/login/pin/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function refreshAdminToken(refreshToken?: string): Promise<PinLoginResponse> {
  return apiRequest<PinLoginResponse>(
    "/accounts/auth/refresh/",
    {
      method: "POST",
      body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
    },
    false,
  );
}

export function logoutAdmin(): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>("/accounts/auth/logout/", { method: "POST" });
}

export function fetchAdminMe(): Promise<AdminMeResponse> {
  return apiRequest<AdminMeResponse>("/accounts/auth/me/");
}

export function changeOwnPin(payload: { current_pin: string; new_pin: string }): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>("/accounts/auth/change-pin/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchOwnSessions(params?: {
  page?: number;
  page_size?: number;
}): Promise<PaginatedResponse<AdminSessionInfo>> {
  return apiRequest<PaginatedResponse<AdminSessionInfo>>(
    `/accounts/auth/sessions/${buildQueryString(params)}`,
  );
}

export function revokeSession(sessionId: string): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>(`/accounts/auth/sessions/${sessionId}/revoke/`, {
    method: "POST",
  });
}

export function revokeAllOwnSessions(includeCurrent: boolean): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>("/accounts/auth/sessions/revoke-all/", {
    method: "POST",
    body: JSON.stringify({ include_current: includeCurrent }),
  });
}

export function fetchAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  return apiRequest<AdminDashboardSummary>("/accounts/dashboard/summary/");
}

export function fetchAdmins(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  role?: string;
  is_active?: string;
}): Promise<PaginatedResponse<AdminUser>> {
  return apiRequest<PaginatedResponse<AdminUser>>(`/accounts/admins/${buildQueryString(params)}`);
}

export function createAdminAccount(payload: {
  username: string;
  email: string;
  otp_email?: string;
  first_name?: string;
  last_name?: string;
  role: AdminRole;
  password: string;
  pin: string;
}): Promise<AdminUser> {
  return apiRequest<AdminUser>("/accounts/admins/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminAccount(
  id: string,
  payload: Partial<{
    first_name: string;
    last_name: string;
    otp_email: string;
    role: AdminRole;
    is_active: boolean;
  }>,
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`/accounts/admins/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function resetAdminPin(
  id: string,
  payload: { new_pin: string; revoke_sessions?: boolean },
): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>(`/accounts/admins/${id}/reset-pin/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function unlockAdminAccount(id: string): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>(`/accounts/admins/${id}/unlock/`, {
    method: "POST",
  });
}

export function revokeAdminSessions(id: string): Promise<AdminActionStatus> {
  return apiRequest<AdminActionStatus>(`/accounts/admins/${id}/revoke-sessions/`, {
    method: "POST",
  });
}

export function fetchAuditEvents(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  action?: string;
  resource_type?: string;
}): Promise<PaginatedResponse<AuditEventRecord>> {
  return apiRequest<PaginatedResponse<AuditEventRecord>>(`/audit/events/${buildQueryString(params)}`);
}
