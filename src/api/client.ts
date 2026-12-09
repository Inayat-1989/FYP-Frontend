export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    accessible_message: string;
    details: unknown;
  };
}

export interface HealthResponse {
  status: "ok" | "degraded";
  database: string;
  service: string;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const payload = await response.json();
  if (!response.ok) {
    const err = payload as Partial<ApiErrorEnvelope>;
    throw new Error(err.error?.accessible_message ?? err.error?.message ?? "Request failed.");
  }
  return payload as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health/");
}
