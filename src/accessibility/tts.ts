export interface TtsMetadata {
  tts_label: string;
  accessible_description?: string;
  confirmation_prompt?: string;
}

export type TtsLanguage = "ur" | "en";

export interface SpeakOptions {
  lang?: TtsLanguage;
  rate?: number;
  volume?: number;
  muted?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onBlocked?: () => void;
  onError?: () => void;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const audioBlobUrlCache = new Map<string, string>();
const inFlightFetches = new Map<string, Promise<string>>();
let activeAudio: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let activeSpeakSequence = 0;

let livePlaybackRate = 1.12;
let liveVolume = 1;
let liveMuted = false;

const URDU_DIGIT_WORDS: Record<string, string> = {
  "0": "صفر",
  "1": "ایک",
  "2": "دو",
  "3": "تین",
  "4": "چار",
  "5": "پانچ",
  "6": "چھ",
  "7": "سات",
  "8": "آٹھ",
  "9": "نو",
};

export function getSpokenDigit(digit: string, lang: TtsLanguage): string {
  if (lang === "ur") {
    return URDU_DIGIT_WORDS[digit] ?? digit;
  }
  return digit;
}

/**
 * Immediately update playback speed (0.5x - 2x) even on currently playing audio.
 */
export function setActivePlaybackRate(rate: number): void {
  livePlaybackRate = Math.min(2, Math.max(0.5, rate));
  if (activeAudio) {
    activeAudio.preservesPitch = true;
    activeAudio.playbackRate = livePlaybackRate;
  }
}

/**
 * Immediately update volume (0.2 - 1.0) even on currently playing audio.
 */
export function setActiveVolume(volume: number): void {
  liveVolume = Math.min(1, Math.max(0.1, Math.round(volume * 100) / 100));
  if (activeAudio) {
    activeAudio.volume = liveVolume;
  }
}

/**
 * Immediately mute or unmute active audio playback.
 */
export function setActiveMuted(muted: boolean): void {
  liveMuted = muted;
  if (activeAudio) {
    activeAudio.muted = muted;
  }
  if (muted) {
    stopSpeaking();
  }
}

export function stopSpeaking(): void {
  activeSpeakSequence += 1;
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    activeAudio.onplay = null;
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
}

async function fetchTtsBlobUrl(text: string, lang: TtsLanguage, signal?: AbortSignal): Promise<string> {
  const cacheKey = `v3::${lang}::${text}`;
  const cached = audioBlobUrlCache.get(cacheKey);
  if (cached) return cached;

  const existing = inFlightFetches.get(cacheKey);
  if (existing && !signal) return existing;

  const work = (async () => {
    const response = await fetch(`${API_BASE}/voters/auth/tts/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "audio/mpeg, application/json" },
      body: JSON.stringify({ text, lang }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`TTS endpoint failed with HTTP ${response.status}`);
    }

    const blob = await response.blob();
    if (!blob.size) {
      throw new Error("TTS endpoint returned empty audio");
    }
    const objectUrl = URL.createObjectURL(blob);
    audioBlobUrlCache.set(cacheKey, objectUrl);
    return objectUrl;
  })();

  if (!signal) {
    inFlightFetches.set(cacheKey, work);
    work.finally(() => inFlightFetches.delete(cacheKey));
  }
  return work;
}

/**
 * Pre-warm digit & core cue clips gently (2 at a time) so the single neural TTS upstream
 * is never rate-limited by a 13-request burst on page load.
 */
export async function prewarmDigitClips(lang: TtsLanguage): Promise<void> {
  const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => getSpokenDigit(d, lang));
  const coreCues =
    lang === "ur"
      ? ["آخری ہندسہ مٹا دیا گیا۔", "تصدیق کر دی گئی ہے۔", "منسوخ کر دیا گیا۔"]
      : ["Deleted the last digit.", "Confirmed.", "Cancelled."];
  const phrases = [...digits, ...coreCues];

  for (let i = 0; i < phrases.length; i += 2) {
    const batch = phrases.slice(i, i + 2);
    await Promise.allSettled(batch.map((phrase) => fetchTtsBlobUrl(phrase, lang)));
  }
}

/**
 * Strict Single-Voice Neural TTS Player:
 * Locked 100% to backend neural voice (ur-PK-UzmaNeural / en-GB-SoniaNeural).
 * Never switches to browser window.speechSynthesis or secondary voices.
 */
export async function speakText(text: string, langOrOptions: TtsLanguage | SpeakOptions = "ur"): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned || typeof window === "undefined") return;

  const opts: SpeakOptions = typeof langOrOptions === "string" ? { lang: langOrOptions } : langOrOptions;
  if (opts.muted || liveMuted) {
    opts.onEnd?.();
    return;
  }

  const lang: TtsLanguage = opts.lang ?? "ur";
  const rate = Math.min(2, Math.max(0.5, opts.rate ?? livePlaybackRate));
  const volume = Math.min(1, Math.max(0.1, opts.volume ?? liveVolume));

  stopSpeaking();
  const seq = activeSpeakSequence;
  const controller = new AbortController();
  activeAbortController = controller;

  let blobUrl: string | null = null;
  const retryDelays = [0, 260, 650];
  for (const delay of retryDelays) {
    if (delay > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, delay));
    }
    if (controller.signal.aborted || seq !== activeSpeakSequence) return;
    try {
      blobUrl = await fetchTtsBlobUrl(cleaned, lang, controller.signal);
      break;
    } catch {
      if (controller.signal.aborted || seq !== activeSpeakSequence) return;
    }
  }

  if (!blobUrl) {
    if (seq === activeSpeakSequence) {
      opts.onError?.();
    }
    return;
  }

  if (controller.signal.aborted || seq !== activeSpeakSequence || liveMuted) return;

  const audio = new Audio(blobUrl);
  audio.preload = "auto";
  audio.preservesPitch = true;
  audio.playbackRate = rate;
  audio.volume = volume;
  audio.muted = liveMuted;
  activeAudio = audio;

  audio.onplay = () => {
    if (seq === activeSpeakSequence) {
      // Re-apply playbackRate on play for strict Chromium consistency across cached blobs
      audio.playbackRate = livePlaybackRate;
      audio.volume = liveVolume;
      opts.onStart?.();
    }
  };
  audio.onended = () => {
    if (seq === activeSpeakSequence) {
      activeAudio = null;
      opts.onEnd?.();
    }
  };
  audio.onerror = () => {
    if (seq === activeSpeakSequence) {
      activeAudio = null;
      opts.onError?.();
    }
  };

  try {
    await audio.play();
  } catch (err) {
    if (seq !== activeSpeakSequence) return;
    activeAudio = null;
    if (err instanceof DOMException && err.name === "NotAllowedError") {
      opts.onBlocked?.();
      return;
    }
    opts.onError?.();
  }
}

export function speakCandidateMetadata(meta: TtsMetadata, lang: TtsLanguage = "ur"): void {
  const parts = [meta.tts_label, meta.accessible_description, meta.confirmation_prompt].filter(Boolean);
  void speakText(parts.join(". "), lang);
}
