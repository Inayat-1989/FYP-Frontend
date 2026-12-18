import { playEarcon } from "@/accessibility/earcons";
import type { TtsLanguage } from "@/accessibility/tts";
import type { TtsQueueEngine } from "@/accessibility/ttsEngine";
import { transcribeVoiceClip } from "@/api/ai";

export type SttStatus =
  | "idle"
  | "listening"
  | "paused_for_tts"
  | "processing"
  | "unsupported"
  | "denied";

export type SttBargeInMode = "headphone_full_duplex" | "speaker_echo_safe";

export interface SttSnapshot {
  status: SttStatus;
  supported: boolean;
  continuousWakeWord: boolean;
  bargeInMode: SttBargeInMode;
  interimTranscript: string;
  lastTranscript: string;
  errorMessage: string | null;
}

export interface SttCallbacks {
  onWakeWord?: (strippedUtterance: string) => void;
  onFinalTranscript?: (transcript: string) => void;
  onBargeIn?: () => void;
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
  onspeechstart: (() => void) | null;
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
const WATCHDOG_INTERVAL_MS = 4000;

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
 * Production STT Engine with Headphone Full-Duplex Barge-In, Speaker Echo-Safe Toggle,
 * Self-Healing Watchdog, and Optional Backend /api/v1/ai/stt/ Fallback (ADR-021 / EVOT-88).
 */
export class SttVoiceEngine {
  private readonly supported: boolean;
  private backendSttEnabled = false;
  private recognition: BrowserSpeechRecognition | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaChunks: Blob[] = [];
  private language: TtsLanguage = "ur";
  private status: SttStatus;
  private continuousWakeWord = false;
  private bargeInMode: SttBargeInMode = "headphone_full_duplex";
  private userRequestedActive = false;
  private ttsCurrentlySpeaking = false;
  private interimTranscript = "";
  private lastTranscript = "";
  private errorMessage: string | null = null;
  private consecutiveErrors = 0;

  private resumeTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private boundTtsEngine: TtsQueueEngine | null = null;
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
      supported: this.supported || this.backendSttEnabled,
      continuousWakeWord: this.continuousWakeWord,
      bargeInMode: this.bargeInMode,
      interimTranscript: this.interimTranscript,
      lastTranscript: this.lastTranscript,
      errorMessage: this.errorMessage,
    };
  }

  setCallbacks(callbacks: SttCallbacks): void {
    this.callbacks = callbacks;
  }

  setBackendSttEnabled(enabled: boolean): void {
    this.backendSttEnabled = enabled;
    if (!this.supported && enabled && this.status === "unsupported") {
      this.status = "idle";
    }
    this.emit();
  }

  setBargeInMode(mode: SttBargeInMode): void {
    if (this.bargeInMode === mode) {
      return;
    }
    this.bargeInMode = mode;
    if (mode === "headphone_full_duplex" && this.userRequestedActive && this.status === "paused_for_tts") {
      this.clearResumeTimer();
      this.startRecognitionInstance();
    } else if (mode === "speaker_echo_safe" && this.ttsCurrentlySpeaking && this.status === "listening") {
      this.stopRecognitionInstance();
      this.status = "paused_for_tts";
    }
    this.emit();
  }

  setLanguage(lang: TtsLanguage): void {
    if (this.language === lang) {
      return;
    }
    this.language = lang;
    this.interimTranscript = "";
    this.lastTranscript = "";
    if (this.status === "listening" && this.recognition) {
      this.stopRecognitionInstance();
      this.startRecognitionInstance();
    }
    this.emit();
  }

  clearTranscript(): void {
    if (!this.interimTranscript && !this.lastTranscript) {
      return;
    }
    this.interimTranscript = "";
    this.lastTranscript = "";
    this.emit();
  }

  /**
   * Bind to TtsQueueEngine:
   * - In `headphone_full_duplex` (default): mic stays live while TTS speaks; speech immediately triggers barge-in.
   * - In `speaker_echo_safe`: mic auto-pauses while TTS speaks and resumes after 250ms guard window.
   */
  bindToTtsEngine(ttsEngine: TtsQueueEngine): () => void {
    this.ttsUnsubscribe?.();
    this.boundTtsEngine = ttsEngine;
    this.ttsUnsubscribe = ttsEngine.subscribe((snap) => {
      const wasSpeaking = this.ttsCurrentlySpeaking;
      this.ttsCurrentlySpeaking = snap.isSpeaking;

      if (this.bargeInMode === "headphone_full_duplex") {
        // Keep mic continuously listening for instant blind-voter barge-in
        return;
      }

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
      this.boundTtsEngine = null;
    };
  }

  setContinuousWakeWord(enabled: boolean): void {
    this.continuousWakeWord = enabled;
    if (!this.supported && !this.backendSttEnabled) {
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
    if (!this.supported && !this.backendSttEnabled) {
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
      if (this.backendSttEnabled) {
        this.userRequestedActive = true;
        void this.captureSingleBackendClip();
        return;
      }
      this.status = "unsupported";
      this.emit();
      return;
    }
    this.errorMessage = null;
    this.userRequestedActive = true;
    this.startWatchdog();
    if (!silent) {
      playEarcon("mic-open");
    }
    if (this.bargeInMode === "speaker_echo_safe" && this.ttsCurrentlySpeaking) {
      this.status = "paused_for_tts";
      this.emit();
      return;
    }
    this.startRecognitionInstance();
  }

  stopListening(silent = false): void {
    this.clearResumeTimer();
    this.stopWatchdog();
    this.userRequestedActive = false;
    this.stopRecognitionInstance();
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore recorder stop race
      }
    }
    this.interimTranscript = "";
    if ((this.supported || this.backendSttEnabled) && this.status !== "denied") {
      this.status = "idle";
    }
    if (!silent) {
      playEarcon("mic-close");
    }
    this.emit();
  }

  setProcessing(processing: boolean): void {
    if (!this.supported && !this.backendSttEnabled) {
      return;
    }
    if (processing) {
      this.status = "processing";
      this.emit();
    } else if (this.userRequestedActive) {
      this.status =
        this.bargeInMode === "speaker_echo_safe" && this.ttsCurrentlySpeaking ? "paused_for_tts" : "listening";
      this.emit();
    } else {
      this.status = "idle";
      this.emit();
    }
  }

  destroy(): void {
    this.clearResumeTimer();
    this.stopWatchdog();
    this.ttsUnsubscribe?.();
    this.ttsUnsubscribe = null;
    this.boundTtsEngine = null;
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

  private startWatchdog(): void {
    this.stopWatchdog();
    this.watchdogTimer = window.setInterval(() => {
      if (!this.userRequestedActive || !this.supported || this.status === "denied") {
        return;
      }
      if (this.bargeInMode === "speaker_echo_safe" && this.ttsCurrentlySpeaking) {
        return;
      }
      if (this.status !== "processing" && !this.recognition && this.consecutiveErrors < 5) {
        this.startRecognitionInstance();
      }
    }, WATCHDOG_INTERVAL_MS);
  }

  private stopWatchdog(): void {
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private triggerBargeIn(): void {
    if (this.bargeInMode === "headphone_full_duplex" && this.ttsCurrentlySpeaking) {
      this.boundTtsEngine?.bargeInStop();
      this.callbacks.onBargeIn?.();
    }
  }

  private async captureSingleBackendClip(): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      this.status = "unsupported";
      this.emit();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      this.mediaChunks = [];
      const recorder = new MediaRecorder(stream);
      this.mediaRecorder = recorder;
      this.status = "listening";
      this.emit();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.mediaChunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(this.mediaChunks, { type: "audio/webm" });
        this.mediaChunks = [];
        if (!blob.size) {
          this.status = "idle";
          this.emit();
          return;
        }
        this.status = "processing";
        this.emit();
        void transcribeVoiceClip(blob, this.language)
          .then((res) => {
            if (res.transcript.trim()) {
              this.lastTranscript = res.transcript.trim();
              this.handleFinalUtterance(this.lastTranscript);
            }
          })
          .catch(() => {
            this.errorMessage = "Voice transcription unavailable.";
          })
          .finally(() => {
            this.userRequestedActive = false;
            this.status = "idle";
            this.emit();
          });
      };

      recorder.start();
      window.setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
        }
      }, 4500);
    } catch {
      this.status = "denied";
      this.userRequestedActive = false;
      this.emit();
    }
  }

  private stopRecognitionInstance(): void {
    if (this.recognition) {
      this.recognition.onstart = null;
      this.recognition.onspeechstart = null;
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
      this.status = this.backendSttEnabled ? "idle" : "unsupported";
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

    rec.onspeechstart = () => {
      this.triggerBargeIn();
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

      if (interim.trim() || finalChunk.trim()) {
        this.triggerBargeIn();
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
        this.stopWatchdog();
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
      const shouldRestart =
        this.userRequestedActive &&
        this.continuousWakeWord &&
        (this.bargeInMode === "headphone_full_duplex" || !this.ttsCurrentlySpeaking);

      if (shouldRestart) {
        if (this.consecutiveErrors >= 5) {
          this.status = "idle";
          this.userRequestedActive = false;
          this.continuousWakeWord = false;
          this.emit();
          return;
        }
        const backoffMs =
          this.consecutiveErrors === 0 ? 200 : Math.min(6000, 600 * 2 ** (this.consecutiveErrors - 1));
        this.clearResumeTimer();
        this.resumeTimer = window.setTimeout(() => {
          if (
            this.userRequestedActive &&
            (this.bargeInMode === "headphone_full_duplex" || !this.ttsCurrentlySpeaking)
          ) {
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
