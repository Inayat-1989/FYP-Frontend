import type { TtsLanguage } from "@/accessibility/tts";
import { ApiError } from "@/api/client";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export type AiScreenName =
  | "PRE_VOTING_LOGIN"
  | "DASHBOARD"
  | "NA_BALLOT"
  | "PA_BALLOT"
  | "CONFIRMATION"
  | "FINAL_REVIEW"
  | "RECEIPT";

export interface AiHealthResponse {
  status: string;
  brain_provider: string;
  fast_path_enabled: boolean;
  ballot_transcript_logging: boolean;
  supported_languages: string[];
}

export interface AiInterpretRequest {
  utterance: string;
  screen: AiScreenName;
  language: TtsLanguage;
  option_count?: number;
}

export interface AiInterpretResponse {
  action: string;
  payload: Record<string, unknown>;
  confidence: number;
  tier: string;
  language: TtsLanguage;
  spoken_feedback_en: string;
  spoken_feedback_ur: string;
}

export interface AiConversationTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AiAssistantRequest {
  question: string;
  language: TtsLanguage;
  screen?: AiScreenName;
  history?: AiConversationTurn[];
}

export interface AiAssistantResponse {
  reply: string;
  reply_en: string;
  reply_ur: string;
  topic_id: string;
  refused_partisan: boolean;
  grounded: boolean;
  provider: string;
}

async function aiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object" && "error" in payload
        ? (payload as { error?: { code?: string; message?: string; accessible_message?: string; details?: unknown; request_id?: string } }).error
        : undefined;
    throw new ApiError({
      status: response.status,
      code: errObj?.code ?? `HTTP_${response.status}`,
      message: errObj?.message ?? response.statusText,
      accessibleMessage: errObj?.accessible_message ?? errObj?.message ?? "Voice assistant request failed.",
      details: errObj?.details ?? null,
      requestId: errObj?.request_id ?? response.headers.get("X-Request-ID") ?? null,
    });
  }

  return payload as T;
}

export function fetchAiHealth(): Promise<AiHealthResponse> {
  return aiRequest<AiHealthResponse>("/ai/health/", { method: "GET" });
}

export function interpretVoiceUtterance(body: AiInterpretRequest): Promise<AiInterpretResponse> {
  return aiRequest<AiInterpretResponse>("/ai/interpret/", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function askScopedAssistant(body: AiAssistantRequest): Promise<AiAssistantResponse> {
  return aiRequest<AiAssistantResponse>("/ai/assistant/", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
