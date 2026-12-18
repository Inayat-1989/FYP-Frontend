export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    accessible_message: string;
    accessible_message_en?: string;
    accessible_message_ur?: string;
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
  accessibleMessageEn?: string;
  accessibleMessageUr?: string;
  details: unknown;
  requestId: string | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    accessibleMessage?: string;
    accessibleMessageEn?: string;
    accessibleMessageUr?: string;
    details?: unknown;
    requestId?: string | null;
  }) {
    super(params.accessibleMessage || params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.accessibleMessage = params.accessibleMessage || params.message;
    this.accessibleMessageEn = params.accessibleMessageEn;
    this.accessibleMessageUr = params.accessibleMessageUr;
    this.details = params.details ?? null;
    this.requestId = params.requestId ?? null;
  }
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const ADMIN_TOKEN_STORAGE_KEY = "evoting_admin_access_token";
const ADMIN_REFRESH_STORAGE_KEY = "evoting_admin_refresh_token";
let refreshInFlight: Promise<string | null> | null = null;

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

export function getStoredAdminRefreshToken(): string | null {
  try {
    return window.sessionStorage.getItem(ADMIN_REFRESH_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminRefreshToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_REFRESH_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_REFRESH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors; HttpOnly cookie still works.
  }
}

export function clearStoredAdminTokens(): void {
  setStoredAdminToken(null);
  setStoredAdminRefreshToken(null);
}

async function trySilentAdminRefresh(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const storedRefresh = getStoredAdminRefreshToken();
      const response = await fetch(`${API_BASE}/accounts/auth/refresh/`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(storedRefresh ? { refresh_token: storedRefresh } : {}),
      });
      if (!response.ok) {
        clearStoredAdminTokens();
        return null;
      }
      const data = (await response.json()) as { access_token?: string; refresh_token?: string };
      if (data.access_token) {
        setStoredAdminToken(data.access_token);
      }
      if (data.refresh_token) {
        setStoredAdminRefreshToken(data.refresh_token);
      }
      return data.access_token ?? null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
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

export async function apiRequest<T>(path: string, init?: RequestInit, allowRefreshRetry = true): Promise<T> {
  const token = getStoredAdminToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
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
      accessibleMessage: "Cannot connect to the server right now. Please try again in a moment.",
      accessibleMessageEn: "Cannot connect to the server right now. Please try again in a moment.",
      accessibleMessageUr: "اس وقت سرور سے رابطہ نہیں ہو سکا۔ براہ کرم لمحے بعد دوبارہ کوشش کریں۔",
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
    if (
      allowRefreshRetry &&
      response.status === 401 &&
      envelope?.code === "ADMIN_ACCESS_TOKEN_EXPIRED" &&
      !path.startsWith("/accounts/auth/login/") &&
      !path.startsWith("/accounts/auth/refresh/")
    ) {
      const refreshedToken = await trySilentAdminRefresh();
      if (refreshedToken) {
        return apiRequest<T>(path, init, false);
      }
    }
    throw new ApiError({
      status: response.status,
      code: envelope?.code ?? `HTTP_${response.status}`,
      message: envelope?.message ?? `Request failed with status ${response.status}.`,
      accessibleMessage:
        envelope?.accessible_message ?? envelope?.message ?? `Request failed with status ${response.status}.`,
      accessibleMessageEn: envelope?.accessible_message_en,
      accessibleMessageUr: envelope?.accessible_message_ur,
      details: envelope?.details ?? null,
      requestId: envelope?.request_id ?? response.headers.get("X-Request-ID"),
    });
  }

  return payload as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health/");
}
