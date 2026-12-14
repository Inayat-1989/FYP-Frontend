export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    accessible_message: string;
    details: unknown;
    request_id?: string | null;
  };
}

export interface PaginatedResponse<T> {
  count: number;
  total_pages: number;
  current_page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface HealthResponse {
  status: "ok" | "degraded";
  database: string;
  service: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  accessibleMessage: string;
  details: unknown;
  requestId: string | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    accessibleMessage?: string;
    details?: unknown;
    requestId?: string | null;
  }) {
    super(params.accessibleMessage || params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.accessibleMessage = params.accessibleMessage || params.message;
    this.details = params.details ?? null;
    this.requestId = params.requestId ?? null;
  }
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const ADMIN_TOKEN_STORAGE_KEY = "evoting_admin_access_token";

export function getStoredAdminToken(): string | null {
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors; HttpOnly cookie still works.
  }
}

export function buildQueryString(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) {
    return "";
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredAdminToken();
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
      accessibleMessage: "Cannot connect to the server right now. Check that Docker backend is running.",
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

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health/");
}
