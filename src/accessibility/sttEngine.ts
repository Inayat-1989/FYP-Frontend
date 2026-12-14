import { playEarcon } from "@/accessibility/earcons";
import type { TtsLanguage } from "@/accessibility/tts";
import type { TtsQueueEngine } from "@/accessibility/ttsEngine";

export type SttStatus =
  | "idle"
  | "listening"
  | "paused_for_tts"
  | "processing"
  | "unsupported"
  | "denied";

export interface SttSnapshot {
  status: SttStatus;
  supported: boolean;
  continuousWakeWord: boolean;
  interimTranscript: string;
  lastTranscript: string;
  errorMessage: string | null;
}

export interface SttCallbacks {
  onWakeWord?: (strippedUtterance: string) => void;
  onFinalTranscript?: (transcript: string) => void;
}

type SttListener = (snapshot: SttSnapshot) => void;

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const WAKE_WORD_PATTERNS = [
  /^(?:hey|hi|hello)\s+(?:assistant|chatbot|booth|madad)\b[\s,:-]*/i,
  /^(?:hey|chatbot|madad|help me)\b[\s,:-]*/i,
  /^(?:مدد|ہیلپ|چیٹ بوٹ|اسسٹنٹ)\s*/u,
];

const POST_TTS_RESUME_GUARD_MS = 250;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Echo-Safe Half-Duplex STT Engine (ADR-021):
 * - Automatically pauses recognition while TtsQueueEngine is speaking and resumes after 250ms.
 * - Supports both explicit Mic Toggle (M / F1) and optional continuous Wake-Word mode.
 * - Strictly ephemeral in-memory transcripts (zero storage or ballot transcript logging).
 */
export class SttVoiceEngine {
  private readonly supported: boolean;
  private recognition: BrowserSpeechRecognition | null = null;
  private language: TtsLanguage = "ur";
  private status: SttStatus;
  private continuousWakeWord = false;
  private userRequestedActive = false;
  private ttsCurrentlySpeaking = false;
  private interimTranscript = "";
  private lastTranscript = "";
  private errorMessage: string | null = null;
  private consecutiveErrors = 0;

  private resumeTimer: number | null = null;
  private ttsUnsubscribe: (() => void) | null = null;
  private listeners = new Set<SttListener>();
  private callbacks: SttCallbacks = {};

  constructor(callbacks?: SttCallbacks) {
    this.supported = getSpeechRecognitionCtor() !== null;
    this.status = this.supported ? "idle" : "unsupported";
    if (callbacks) {
      this.callbacks = callbacks;
    }
  }

  subscribe(listener: SttListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): SttSnapshot {
    return {
      status: this.status,
      supported: this.supported,
      continuousWakeWord: this.continuousWakeWord,
      interimTranscript: this.interimTranscript,
      lastTranscript: this.lastTranscript,
      errorMessage: this.errorMessage,
    };
  }

  setCallbacks(callbacks: SttCallbacks): void {
    this.callbacks = callbacks;
  }

  setLanguage(lang: TtsLanguage): void {
    if (this.language === lang) {
      return;
    }
    this.language = lang;
    if (this.status === "listening" && this.recognition) {
      this.stopRecognitionInstance();
      this.startRecognitionInstance();
    }
  }

  /**
   * Bind half-duplex echo guard to TtsQueueEngine so TTS playback NEVER feeds back into the mic.
   */
  bindToTtsEngine(ttsEngine: TtsQueueEngine): () => void {
    this.ttsUnsubscribe?.();
    this.ttsUnsubscribe = ttsEngine.subscribe((snap) => {
      const wasSpeaking = this.ttsCurrentlySpeaking;
      this.ttsCurrentlySpeaking = snap.isSpeaking;

      if (snap.isSpeaking && !wasSpeaking) {
        this.clearResumeTimer();
        if (this.userRequestedActive && this.status === "listening") {
          this.stopRecognitionInstance();
          this.status = "paused_for_tts";
          this.interimTranscript = "";
          this.emit();
        }
      } else if (!snap.isSpeaking && wasSpeaking) {
        if (this.userRequestedActive && this.status === "paused_for_tts") {
          this.clearResumeTimer();
          this.resumeTimer = window.setTimeout(() => {
            if (this.userRequestedActive && !this.ttsCurrentlySpeaking) {
              this.startRecognitionInstance();
            }
          }, POST_TTS_RESUME_GUARD_MS);
        }
      }
    });

    return () => {
      this.ttsUnsubscribe?.();
      this.ttsUnsubscribe = null;
    };
  }

  setContinuousWakeWord(enabled: boolean): void {
    this.continuousWakeWord = enabled;
    if (!this.supported) {
      this.emit();
      return;
    }
    if (enabled) {
      this.startListening(true);
    } else if (this.userRequestedActive) {
      this.stopListening(true);
    } else {
      this.emit();
    }
  }

  toggleListening(): boolean {
    if (!this.supported) {
      playEarcon("error");
      return false;
    }
    if (this.userRequestedActive) {
      this.stopListening();
      return false;
    }
    this.startListening();
    return true;
  }

  startListening(silent = false): void {
    if (!this.supported) {
      this.status = "unsupported";
      this.emit();
      return;
    }
    this.errorMessage = null;
    this.userRequestedActive = true;
    if (!silent) {
      playEarcon("mic-open");
    }
    if (this.ttsCurrentlySpeaking) {
      this.status = "paused_for_tts";
      this.emit();
      return;
    }
    this.startRecognitionInstance();
  }

  stopListening(silent = false): void {
    this.clearResumeTimer();
    this.userRequestedActive = false;
    this.stopRecognitionInstance();
    this.interimTranscript = "";
    if (this.supported && this.status !== "denied") {
      this.status = "idle";
    }
    if (!silent) {
      playEarcon("mic-close");
    }
    this.emit();
  }

  setProcessing(processing: boolean): void {
    if (!this.supported) {
      return;
    }
    if (processing) {
      this.status = "processing";
      this.emit();
    } else if (this.userRequestedActive) {
      this.status = this.ttsCurrentlySpeaking ? "paused_for_tts" : "listening";
      this.emit();
    } else {
      this.status = "idle";
      this.emit();
    }
  }

  destroy(): void {
    this.clearResumeTimer();
    this.ttsUnsubscribe?.();
    this.ttsUnsubscribe = null;
    this.userRequestedActive = false;
    this.stopRecognitionInstance();
    this.listeners.clear();
  }

  private clearResumeTimer(): void {
    if (this.resumeTimer !== null) {
      window.clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private stopRecognitionInstance(): void {
    if (this.recognition) {
      this.recognition.onstart = null;
      this.recognition.onresult = null;
      this.recognition.onerror = null;
      this.recognition.onend = null;
      try {
        this.recognition.abort();
      } catch {
        // Ignore browser abort race
      }
      this.recognition = null;
    }
  }

  private startRecognitionInstance(): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.status = "unsupported";
      this.emit();
      return;
    }

    this.stopRecognitionInstance();
    const rec = new Ctor();
    rec.lang = this.language === "ur" ? "ur-PK" : "en-US";
    rec.continuous = this.continuousWakeWord;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      this.status = "listening";
      this.errorMessage = null;
      this.consecutiveErrors = 0;
      this.emit();
    };

    rec.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? "";
        if (res.isFinal) {
          finalChunk += text;
        } else {
          interim += text;
        }
      }

      this.interimTranscript = interim.trim();
      if (finalChunk.trim()) {
        const cleaned = finalChunk.trim();
        this.lastTranscript = cleaned;
        this.interimTranscript = "";
        this.handleFinalUtterance(cleaned);
      }
      this.emit();
    };

    rec.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        this.status = "denied";
        this.userRequestedActive = false;
        this.continuousWakeWord = false;
        this.errorMessage = "Microphone permission was denied in this browser.";
        playEarcon("error");
      } else if (event.error === "audio-capture") {
        this.consecutiveErrors += 1;
        this.errorMessage = "No active microphone detected.";
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        this.consecutiveErrors += 1;
        this.errorMessage = `Voice recognition temporarily unavailable (${event.error}).`;
      }
      this.emit();
    };

    rec.onend = () => {
      this.recognition = null;
      if (this.userRequestedActive && !this.ttsCurrentlySpeaking && this.continuousWakeWord) {
        if (this.consecutiveErrors >= 5) {
          this.status = "idle";
          this.userRequestedActive = false;
          this.continuousWakeWord = false;
          this.emit();
          return;
        }
        const backoffMs =
          this.consecutiveErrors === 0 ? 250 : Math.min(8000, 750 * 2 ** (this.consecutiveErrors - 1));
        this.clearResumeTimer();
        this.resumeTimer = window.setTimeout(() => {
          if (this.userRequestedActive && !this.ttsCurrentlySpeaking) {
            this.startRecognitionInstance();
          }
        }, backoffMs);
        return;
      }

      if (!this.continuousWakeWord) {
        this.userRequestedActive = false;
        if (this.status === "listening") {
          this.status = "idle";
        }
      }
      this.interimTranscript = "";
      this.emit();
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.status = "idle";
      this.emit();
    }
  }

  private handleFinalUtterance(cleaned: string): void {
    for (const pattern of WAKE_WORD_PATTERNS) {
      if (pattern.test(cleaned)) {
        const stripped = cleaned.replace(pattern, "").trim();
        playEarcon("confirm");
        this.callbacks.onWakeWord?.(stripped);
        return;
      }
    }
    this.callbacks.onFinalTranscript?.(cleaned);
  }
}
