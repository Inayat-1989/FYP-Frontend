import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { TtsLanguage } from "@/accessibility/tts";

export type BoothTextScale = 100 | 125 | 150;
export type BoothTtsRate = 0.5 | 1 | 1.5 | 2;
export type BoothBrightness = "normal" | "dim";

const TTS_RATE_ORDER: BoothTtsRate[] = [0.5, 1, 1.5, 2];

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
  setLanguage: (lang: TtsLanguage) => void;
  toggleLanguage: () => TtsLanguage;
  setHighContrast: (enabled: boolean) => void;
  toggleHighContrast: () => boolean;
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
}

const CONTRAST_KEY = "evoting_booth_contrast";
const BRIGHTNESS_KEY = "evoting_booth_brightness";
const SCALE_KEY = "evoting_booth_scale";
const RATE_KEY = "evoting_booth_tts_rate";
const VOLUME_KEY = "evoting_booth_volume";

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
  if (typeof window === "undefined") return 1;
  const raw = window.localStorage.getItem(RATE_KEY);
  if (raw === "0.5") return 0.5;
  if (raw === "1.5") return 1.5;
  if (raw === "2") return 2;
  return 1;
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
  // Default-on continuous Half-Duplex STT mic so blind voters never have to locate a mic button first
  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(true);

  const setLanguage = useCallback((lang: TtsLanguage) => {
    setLanguageState(lang);
  }, []);

  const toggleLanguage = useCallback((): TtsLanguage => {
    let next: TtsLanguage = "ur";
    setLanguageState((prev) => {
      next = prev === "ur" ? "en" : "ur";
      return next;
    });
    return next;
  }, []);

  const setHighContrast = useCallback((enabled: boolean) => {
    setHighContrastState(enabled);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONTRAST_KEY, enabled ? "high" : "standard");
    }
  }, []);

  const toggleHighContrast = useCallback((): boolean => {
    let next = false;
    setHighContrastState((prev) => {
      next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(CONTRAST_KEY, next ? "high" : "standard");
      }
      return next;
    });
    return next;
  }, []);

  const toggleBrightness = useCallback((): BoothBrightness => {
    let next: BoothBrightness = "normal";
    setBrightnessState((prev) => {
      next = prev === "normal" ? "dim" : "normal";
      if (typeof window !== "undefined") {
        window.localStorage.setItem(BRIGHTNESS_KEY, next);
      }
      return next;
    });
    return next;
  }, []);

  const setTextScale = useCallback((scale: BoothTextScale) => {
    setTextScaleState(scale);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SCALE_KEY, String(scale));
    }
  }, []);

  const cycleTextScale = useCallback((): BoothTextScale => {
    let next: BoothTextScale = 100;
    setTextScaleState((prev) => {
      next = prev === 100 ? 125 : prev === 125 ? 150 : 100;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SCALE_KEY, String(next));
      }
      return next;
    });
    return next;
  }, []);

  const increaseTextScale = useCallback((): BoothTextScale => {
    let next: BoothTextScale = 150;
    setTextScaleState((prev) => {
      next = prev === 100 ? 125 : 150;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SCALE_KEY, String(next));
      }
      return next;
    });
    return next;
  }, []);

  const decreaseTextScale = useCallback((): BoothTextScale => {
    let next: BoothTextScale = 100;
    setTextScaleState((prev) => {
      next = prev === 150 ? 125 : 100;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SCALE_KEY, String(next));
      }
      return next;
    });
    return next;
  }, []);

  const setTtsRate = useCallback((rate: BoothTtsRate) => {
    setTtsRateState(rate);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(RATE_KEY, String(rate));
    }
  }, []);

  const cycleTtsRate = useCallback((): BoothTtsRate => {
    let next: BoothTtsRate = 1;
    setTtsRateState((prev) => {
      const idx = TTS_RATE_ORDER.indexOf(prev);
      next = TTS_RATE_ORDER[(idx + 1) % TTS_RATE_ORDER.length];
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RATE_KEY, String(next));
      }
      return next;
    });
    return next;
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.min(1, Math.max(0.2, Math.round(vol * 10) / 10));
    setVolumeState(clamped);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOLUME_KEY, String(clamped));
    }
  }, []);

  const increaseVolume = useCallback((): number => {
    let next = 1;
    setVolumeState((prev) => {
      next = Math.min(1, Math.round((prev + 0.2) * 10) / 10);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(VOLUME_KEY, String(next));
      }
      return next;
    });
    setMutedState(false);
    return next;
  }, []);

  const decreaseVolume = useCallback((): number => {
    let next = 0.2;
    setVolumeState((prev) => {
      next = Math.max(0.2, Math.round((prev - 0.2) * 10) / 10);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(VOLUME_KEY, String(next));
      }
      return next;
    });
    return next;
  }, []);

  const setMuted = useCallback((nextMuted: boolean) => {
    setMutedState(nextMuted);
  }, []);

  const toggleMuted = useCallback((): boolean => {
    let next = false;
    setMutedState((prev) => {
      next = !prev;
      return next;
    });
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
      setLanguage,
      toggleLanguage,
      setHighContrast,
      toggleHighContrast,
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
      setLanguage,
      toggleLanguage,
      setHighContrast,
      toggleHighContrast,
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
