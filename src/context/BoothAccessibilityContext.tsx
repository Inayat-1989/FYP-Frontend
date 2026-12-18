import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { SttBargeInMode } from "@/accessibility/sttEngine";
import type { TtsLanguage } from "@/accessibility/tts";

export type BoothTextScale = 100 | 125 | 150;
export type BoothTtsRate = 0.75 | 1 | 1.12 | 1.5 | 2;
export type BoothBrightness = "normal" | "dim";

const TTS_RATE_ORDER: BoothTtsRate[] = [0.75, 1, 1.12, 1.5, 2];

interface BoothAccessibilityContextValue {
  language: TtsLanguage;
  dir: "rtl" | "ltr";
  highContrast: boolean;
  brightness: BoothBrightness;
  textScale: BoothTextScale;
  ttsRate: BoothTtsRate;
  volume: number;
  muted: boolean;
  reducedMotion: boolean;
  wakeWordEnabled: boolean;
  bargeInMode: SttBargeInMode;
  setLanguage: (lang: TtsLanguage) => void;
  toggleLanguage: () => TtsLanguage;
  setHighContrast: (enabled: boolean) => void;
  toggleHighContrast: () => boolean;
  setBrightness: (mode: BoothBrightness) => void;
  toggleBrightness: () => BoothBrightness;
  setTextScale: (scale: BoothTextScale) => void;
  cycleTextScale: () => BoothTextScale;
  increaseTextScale: () => BoothTextScale;
  decreaseTextScale: () => BoothTextScale;
  setTtsRate: (rate: BoothTtsRate) => void;
  cycleTtsRate: () => BoothTtsRate;
  setVolume: (vol: number) => void;
  increaseVolume: () => number;
  decreaseVolume: () => number;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => boolean;
  setReducedMotion: (enabled: boolean) => void;
  setWakeWordEnabled: (enabled: boolean) => void;
  toggleBargeInMode: () => SttBargeInMode;
}

const CONTRAST_KEY = "evoting_booth_contrast";
const BRIGHTNESS_KEY = "evoting_booth_brightness";
const SCALE_KEY = "evoting_booth_scale";
const RATE_KEY = "evoting_booth_tts_rate_v2";
const VOLUME_KEY = "evoting_booth_volume";
const BARGE_IN_KEY = "evoting_booth_barge_in_mode";

const BoothAccessibilityContext = createContext<BoothAccessibilityContextValue | null>(null);

function readInitialContrast(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(CONTRAST_KEY) === "high";
}

function readInitialBrightness(): BoothBrightness {
  if (typeof window === "undefined") return "normal";
  return window.localStorage.getItem(BRIGHTNESS_KEY) === "dim" ? "dim" : "normal";
}

function readInitialScale(): BoothTextScale {
  if (typeof window === "undefined") return 100;
  const raw = window.localStorage.getItem(SCALE_KEY);
  if (raw === "125") return 125;
  if (raw === "150") return 150;
  return 100;
}

function readInitialRate(): BoothTtsRate {
  if (typeof window === "undefined") return 1.12;
  const raw = window.localStorage.getItem(RATE_KEY);
  if (raw === "0.75") return 0.75;
  if (raw === "1") return 1;
  if (raw === "1.5") return 1.5;
  if (raw === "2") return 2;
  return 1.12;
}

function readInitialBargeInMode(): SttBargeInMode {
  if (typeof window === "undefined") return "headphone_full_duplex";
  return window.localStorage.getItem(BARGE_IN_KEY) === "speaker_echo_safe"
    ? "speaker_echo_safe"
    : "headphone_full_duplex";
}

function readInitialVolume(): number {
  if (typeof window === "undefined") return 1;
  const parsed = Number(window.localStorage.getItem(VOLUME_KEY));
  if (Number.isFinite(parsed) && parsed >= 0.2 && parsed <= 1) {
    return Math.round(parsed * 10) / 10;
  }
  return 1;
}

function readInitialReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function BoothAccessibilityProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<TtsLanguage>("ur");
  const [highContrast, setHighContrastState] = useState<boolean>(readInitialContrast);
  const [brightness, setBrightnessState] = useState<BoothBrightness>(readInitialBrightness);
  const [textScale, setTextScaleState] = useState<BoothTextScale>(readInitialScale);
  const [ttsRate, setTtsRateState] = useState<BoothTtsRate>(readInitialRate);
  const [volume, setVolumeState] = useState<number>(readInitialVolume);
  const [muted, setMutedState] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readInitialReducedMotion);
  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(true);
  const [bargeInMode, setBargeInModeState] = useState<SttBargeInMode>(readInitialBargeInMode);

  // Mirror state in refs so imperative toggle helpers ALWAYS return the exact true next value
  // synchronously in React 19 (where setState updaters are batched asynchronously).
  const languageRef = useRef(language);
  const highContrastRef = useRef(highContrast);
  const brightnessRef = useRef(brightness);
  const textScaleRef = useRef(textScale);
  const ttsRateRef = useRef(ttsRate);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const bargeInRef = useRef(bargeInMode);

  languageRef.current = language;
  highContrastRef.current = highContrast;
  brightnessRef.current = brightness;
  textScaleRef.current = textScale;
  ttsRateRef.current = ttsRate;
  volumeRef.current = volume;
  mutedRef.current = muted;
  bargeInRef.current = bargeInMode;

  const toggleBargeInMode = useCallback((): SttBargeInMode => {
    const next: SttBargeInMode =
      bargeInRef.current === "headphone_full_duplex" ? "speaker_echo_safe" : "headphone_full_duplex";
    bargeInRef.current = next;
    setBargeInModeState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(BARGE_IN_KEY, next);
    }
    return next;
  }, []);

  const setLanguage = useCallback((lang: TtsLanguage) => {
    languageRef.current = lang;
    setLanguageState(lang);
  }, []);

  const toggleLanguage = useCallback((): TtsLanguage => {
    const next: TtsLanguage = languageRef.current === "ur" ? "en" : "ur";
    languageRef.current = next;
    setLanguageState(next);
    return next;
  }, []);

  const setHighContrast = useCallback((enabled: boolean) => {
    highContrastRef.current = enabled;
    setHighContrastState(enabled);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONTRAST_KEY, enabled ? "high" : "standard");
    }
  }, []);

  const toggleHighContrast = useCallback((): boolean => {
    const next = !highContrastRef.current;
    highContrastRef.current = next;
    setHighContrastState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONTRAST_KEY, next ? "high" : "standard");
    }
    return next;
  }, []);

  const setBrightness = useCallback((mode: BoothBrightness) => {
    brightnessRef.current = mode;
    setBrightnessState(mode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(BRIGHTNESS_KEY, mode);
    }
  }, []);

  const toggleBrightness = useCallback((): BoothBrightness => {
    const next: BoothBrightness = brightnessRef.current === "normal" ? "dim" : "normal";
    brightnessRef.current = next;
    setBrightnessState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(BRIGHTNESS_KEY, next);
    }
    return next;
  }, []);

  const setTextScale = useCallback((scale: BoothTextScale) => {
    textScaleRef.current = scale;
    setTextScaleState(scale);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SCALE_KEY, String(scale));
    }
  }, []);

  const cycleTextScale = useCallback((): BoothTextScale => {
    const prev = textScaleRef.current;
    const next: BoothTextScale = prev === 100 ? 125 : prev === 125 ? 150 : 100;
    textScaleRef.current = next;
    setTextScaleState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SCALE_KEY, String(next));
    }
    return next;
  }, []);

  const increaseTextScale = useCallback((): BoothTextScale => {
    const next: BoothTextScale = textScaleRef.current === 100 ? 125 : 150;
    textScaleRef.current = next;
    setTextScaleState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SCALE_KEY, String(next));
    }
    return next;
  }, []);

  const decreaseTextScale = useCallback((): BoothTextScale => {
    const next: BoothTextScale = textScaleRef.current === 150 ? 125 : 100;
    textScaleRef.current = next;
    setTextScaleState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SCALE_KEY, String(next));
    }
    return next;
  }, []);

  const setTtsRate = useCallback((rate: BoothTtsRate) => {
    ttsRateRef.current = rate;
    setTtsRateState(rate);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(RATE_KEY, String(rate));
    }
  }, []);

  const cycleTtsRate = useCallback((): BoothTtsRate => {
    const idx = TTS_RATE_ORDER.indexOf(ttsRateRef.current);
    const next = TTS_RATE_ORDER[(idx + 1) % TTS_RATE_ORDER.length];
    ttsRateRef.current = next;
    setTtsRateState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(RATE_KEY, String(next));
    }
    return next;
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.min(1, Math.max(0.2, Math.round(vol * 10) / 10));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOLUME_KEY, String(clamped));
    }
  }, []);

  const increaseVolume = useCallback((): number => {
    const next = Math.min(1, Math.round((volumeRef.current + 0.2) * 10) / 10);
    volumeRef.current = next;
    mutedRef.current = false;
    setVolumeState(next);
    setMutedState(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOLUME_KEY, String(next));
    }
    return next;
  }, []);

  const decreaseVolume = useCallback((): number => {
    const next = Math.max(0.2, Math.round((volumeRef.current - 0.2) * 10) / 10);
    volumeRef.current = next;
    setVolumeState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOLUME_KEY, String(next));
    }
    return next;
  }, []);

  const setMuted = useCallback((nextMuted: boolean) => {
    mutedRef.current = nextMuted;
    setMutedState(nextMuted);
  }, []);

  const toggleMuted = useCallback((): boolean => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMutedState(next);
    return next;
  }, []);

  const value = useMemo<BoothAccessibilityContextValue>(
    () => ({
      language,
      dir: language === "ur" ? "rtl" : "ltr",
      highContrast,
      brightness,
      textScale,
      ttsRate,
      volume,
      muted,
      reducedMotion,
      wakeWordEnabled,
      bargeInMode,
      setLanguage,
      toggleLanguage,
      setHighContrast,
      toggleHighContrast,
      setBrightness,
      toggleBrightness,
      setTextScale,
      cycleTextScale,
      increaseTextScale,
      decreaseTextScale,
      setTtsRate,
      cycleTtsRate,
      setVolume,
      increaseVolume,
      decreaseVolume,
      setMuted,
      toggleMuted,
      setReducedMotion,
      setWakeWordEnabled,
      toggleBargeInMode,
    }),
    [
      language,
      highContrast,
      brightness,
      textScale,
      ttsRate,
      volume,
      muted,
      reducedMotion,
      wakeWordEnabled,
      bargeInMode,
      setLanguage,
      toggleLanguage,
      setHighContrast,
      toggleHighContrast,
      setBrightness,
      toggleBrightness,
      setTextScale,
      cycleTextScale,
      increaseTextScale,
      decreaseTextScale,
      setTtsRate,
      cycleTtsRate,
      setVolume,
      increaseVolume,
      decreaseVolume,
      setMuted,
      toggleMuted,
      toggleBargeInMode,
    ],
  );

  return <BoothAccessibilityContext.Provider value={value}>{children}</BoothAccessibilityContext.Provider>;
}

export function useBoothAccessibility(): BoothAccessibilityContextValue {
  const ctx = useContext(BoothAccessibilityContext);
  if (!ctx) {
    throw new Error("useBoothAccessibility must be used inside BoothAccessibilityProvider");
  }
  return ctx;
}
