import {
  AlertCircle,
  CornerDownLeft,
  Fingerprint,
  HelpCircle,
  Info,
  Languages,
  Volume2,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  buildBackspaceScript,
  buildButtonClickScript,
  buildCnicMaxLengthScript,
  buildEscClearScript,
  buildInvalidKeyScript,
  buildLoginDefaultNarration,
  buildLoginRepeatingGuidanceScript,
  buildLoginWelcomeOnceScript,
  buildVerifiedBoothDefaultNarration,
} from "@/accessibility/boothScripts";
import { playEarcon } from "@/accessibility/earcons";
import { SttVoiceEngine, type SttSnapshot } from "@/accessibility/sttEngine";
import { getSpokenDigit, prewarmDigitClips } from "@/accessibility/tts";
import { TtsQueueEngine, type TtsEngineSnapshot } from "@/accessibility/ttsEngine";
import { performWebAuthnAuthentication } from "@/accessibility/webauthn";
import { fetchAiHealth, routeVoiceUtterance, type AiScreenName } from "@/api/ai";
import {
  fetchPreVotingGuidance,
  fetchVoterSessionMe,
  getStoredVoterToken,
  logoutVoterSession,
  requestVoterAuthOptions,
  setStoredVoterToken,
  verifyVoterAuth,
  type PreVotingGuidanceResponse,
  type PreferredLanguage,
  type VoterSessionMeResponse,
} from "@/api/voters";
import { BiometricScanRing } from "@/components/booth/BiometricScanRing";
import { BoothHeader } from "@/components/booth/BoothHeader";
import { TactileKeybar } from "@/components/booth/TactileKeybar";
import { TtsCaptionStrip } from "@/components/booth/TtsCaptionStrip";
import { VoiceAssistantSheet, type VoiceAssistantSheetHandle } from "@/components/booth/VoiceAssistantSheet";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useBoothAccessibility } from "@/context/BoothAccessibilityContext";
import { resolveBilingualError } from "@/lib/bilingualErrors";
import { cn } from "@/lib/cn";
import {
  AuthenticatedVotingBooth,
  type AuthenticatedVotingBoothHandle,
} from "@/pages/voting/AuthenticatedVotingBooth";
import { cardFadeVariants, errorShakeVariants } from "@/styles/motion";

function formatCnicDisplay(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

const SPOKEN_DIGIT_MAP: Record<string, string> = {
  "0": "0",
  zero: "0",
  oh: "0",
  sifr: "0",
  sifar: "0",
  صفر: "0",
  "1": "1",
  one: "1",
  aik: "1",
  ek: "1",
  ایک: "1",
  "2": "2",
  two: "2",
  to: "2",
  do: "2",
  دو: "2",
  "3": "3",
  three: "3",
  teen: "3",
  تین: "3",
  "4": "4",
  four: "4",
  for: "4",
  chaar: "4",
  char: "4",
  چار: "4",
  "5": "5",
  five: "5",
  paanch: "5",
  panch: "5",
  پانچ: "5",
  "6": "6",
  six: "6",
  chay: "6",
  che: "6",
  چھ: "6",
  "7": "7",
  seven: "7",
  saat: "7",
  sat: "7",
  سات: "7",
  "8": "8",
  eight: "8",
  aath: "8",
  ath: "8",
  آٹھ: "8",
  "9": "9",
  nine: "9",
  nau: "9",
  نو: "9",
};

const SPOKEN_DIGIT_FILLERS = new Set([
  "enter",
  "type",
  "add",
  "number",
  "digit",
  "digits",
  "cnic",
  "my",
  "is",
  "dash",
  "نمبر",
  "ہندسہ",
  "ہندسے",
  "درج",
  "لکھیں",
]);

/**
 * Instant <1ms local parser for spoken CNIC digits (ASCII 0-9, Urdu ۰-۹, EN/UR/Roman-UR digit words).
 * Returns extracted digits if the utterance is purely/mostly digits or a full 13-digit CNIC.
 */
function extractSpokenCnicDigits(transcript: string): string | null {
  const normalized = transcript
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .trim()
    .toLowerCase();
  if (!normalized) return null;

  const tokens = normalized
    .split(/[\s-]+/)
    .map((t) => t.replace(/^[.,!؟?۔'"-]+|[.,!؟?۔'"-]+$/g, ""))
    .filter(Boolean);
  if (tokens.length === 0) return null;

  let collected = "";
  let nonDigitTokens = 0;
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      collected += tok;
    } else if (SPOKEN_DIGIT_MAP[tok]) {
      collected += SPOKEN_DIGIT_MAP[tok];
    } else if (SPOKEN_DIGIT_FILLERS.has(tok)) {
      continue;
    } else {
      nonDigitTokens += 1;
    }
  }

  if (!collected) return null;
  if (collected.length === 13) return collected;
  if (nonDigitTokens === 0 && collected.length >= 1 && collected.length <= 13) {
    return collected;
  }
  return null;
}

export function GuidedPreVotingPage() {
  const booth = useBoothAccessibility();
  const language = booth.language;
  const isUrdu = language === "ur";

  const [guidance, setGuidance] = useState<PreVotingGuidanceResponse | null>(null);
  const [guidanceLoaded, setGuidanceLoaded] = useState(false);

  const [cnicDigits, setCnicDigits] = useState("");
  const [phase, setPhase] = useState<"cnic" | "checking" | "scanning">("cnic");
  const [feedback, setFeedback] = useState<{ kind: "error" | "info" | "warn"; text: string } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const [boothSession, setBoothSession] = useState<VoterSessionMeResponse | null>(null);
  const [justVerifiedLogin, setJustVerifiedLogin] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [loggingOut, setLoggingOut] = useState(false);

  const ttsEngineRef = useRef<TtsQueueEngine | null>(null);
  if (ttsEngineRef.current === null) {
    ttsEngineRef.current = new TtsQueueEngine();
  }
  const ttsEngine = ttsEngineRef.current;

  const sttEngineRef = useRef<SttVoiceEngine | null>(null);
  if (sttEngineRef.current === null) {
    sttEngineRef.current = new SttVoiceEngine();
  }
  const sttEngine = sttEngineRef.current;

  const [ttsSnap, setTtsSnap] = useState<TtsEngineSnapshot>(() => ttsEngine.getSnapshot());
  const [sttSnap, setSttSnap] = useState<SttSnapshot>(() => sttEngine.getSnapshot());

  const cnicZoneRef = useRef<HTMLDivElement | null>(null);
  const cnicInputRef = useRef<HTMLInputElement | null>(null);
  const votingBoothRef = useRef<AuthenticatedVotingBoothHandle | null>(null);
  const assistantSheetRef = useRef<VoiceAssistantSheetHandle | null>(null);
  const [activeAiScreen, setActiveAiScreen] = useState<AiScreenName>("PRE_VOTING_LOGIN");
  const languageRef = useRef<PreferredLanguage>(language);
  const guidanceRef = useRef<PreVotingGuidanceResponse | null>(null);
  const boothSessionRef = useRef<VoterSessionMeResponse | null>(null);
  const phaseRef = useRef<"cnic" | "checking" | "scanning">("cnic");
  const cnicDigitsRef = useRef<string>("");
  const feedbackRef = useRef<{ kind: "error" | "info" | "warn"; text: string } | null>(null);
  const assistantOpenRef = useRef<boolean>(false);

  languageRef.current = language;
  guidanceRef.current = guidance;
  boothSessionRef.current = boothSession;
  phaseRef.current = phase;
  cnicDigitsRef.current = cnicDigits;
  feedbackRef.current = feedback;
  assistantOpenRef.current = assistantOpen;

  const focusAndScrollToCnic = useCallback((smooth = false) => {
    if (assistantOpenRef.current) return;
    const input = cnicInputRef.current;
    const zone = cnicZoneRef.current;
    if (zone) {
      zone.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
    }
    if (input && !input.disabled) {
      input.focus({ preventScroll: true });
      const end = input.value.length;
      try {
        input.setSelectionRange(end, end);
      } catch {
        // Ignore selection errors on non-focusable states
      }
    }
  }, []);

  // Subscribe to 3-tier Queue TTS + Half-Duplex STT Engine and pre-warm digit clips (0-9)
  useEffect(() => {
    const unsubTts = ttsEngine.subscribe(setTtsSnap);
    const unsubStt = sttEngine.subscribe(setSttSnap);
    const unbindHalfDuplex = sttEngine.bindToTtsEngine(ttsEngine);

    sttEngine.setCallbacks({
      onWakeWord: () => {
        setAssistantOpen(true);
      },
    });

    void prewarmDigitClips("ur");
    void fetchAiHealth()
      .then((health) => {
        sttEngine.setBackendSttEnabled(Boolean(health.stt_enabled));
      })
      .catch(() => {
        // Browser Web Speech API remains primary when offline
      });
    return () => {
      unsubTts();
      unsubStt();
      unbindHalfDuplex();
      ttsEngine.destroy();
      sttEngine.destroy();
    };
  }, [sttEngine, ttsEngine]);

  // Apply live root <html> text scaling so ALL rem-based English & Urdu typography scales cleanly
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-scale", String(booth.textScale));
    return () => {
      root.removeAttribute("data-scale");
    };
  }, [booth.textScale]);

  // Sync live TTS rate (0.5/1/1.5/2x), volume (20%-100%), and mute immediately
  useEffect(() => {
    ttsEngine.setPlaybackRate(booth.ttsRate);
  }, [booth.ttsRate, ttsEngine]);

  useEffect(() => {
    ttsEngine.setVolume(booth.volume);
  }, [booth.volume, ttsEngine]);

  useEffect(() => {
    ttsEngine.setMuted(booth.muted);
  }, [booth.muted, ttsEngine]);

  useEffect(() => {
    sttEngine.setLanguage(language);
  }, [language, sttEngine]);

  useEffect(() => {
    sttEngine.setBargeInMode(booth.bargeInMode);
  }, [booth.bargeInMode, sttEngine]);

  // Sync root <html> data-contrast cleanly (and clear any stale admin data-theme) so the entire page,
  // body canvas, buttons, and portaled Drawer ALWAYS switch together between High and Standard contrast.
  useEffect(() => {
    const root = document.documentElement;
    root.removeAttribute("data-theme");
    if (booth.highContrast) {
      root.setAttribute("data-contrast", "high");
    } else {
      root.removeAttribute("data-contrast");
    }
    return () => {
      root.removeAttribute("data-contrast");
    };
  }, [booth.highContrast]);

  // Keep repeat explicitly enabled by default & unlock browser autoplay on ANY key/pointer/touch gesture (non-swallowing)
  useEffect(() => {
    ttsEngine.setRepeatEnabled(true);
    const unlock = () => {
      ttsEngine.unlockAutoplay();
    };
    window.addEventListener("pointerdown", unlock, { capture: true, passive: true });
    window.addEventListener("keydown", unlock, { capture: true, passive: true });
    window.addEventListener("touchstart", unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
      window.removeEventListener("touchstart", unlock, { capture: true });
    };
  }, [ttsEngine]);

  // Note: Continuous auto-mic / STT debugging is deferred to post-core backlog (EVOT-78) so it never interferes with TTS autoplay.

  // Synchronous post-paint focus + multi-stage focus guard so CNIC input is ALWAYS focused
  useLayoutEffect(() => {
    if (!boothSession && phase === "cnic" && !assistantOpen) {
      focusAndScrollToCnic(false);
    }
  }, [boothSession, phase, guidanceLoaded, assistantOpen, focusAndScrollToCnic]);

  useEffect(() => {
    if (boothSession || phase !== "cnic" || assistantOpen) return;
    const raf = window.requestAnimationFrame(() => focusAndScrollToCnic(true));
    const t1 = window.setTimeout(() => focusAndScrollToCnic(false), 120);
    const t2 = window.setTimeout(() => focusAndScrollToCnic(false), 380);
    const onRefocus = () => {
      if (!boothSessionRef.current && phaseRef.current === "cnic" && !assistantOpenRef.current) {
        focusAndScrollToCnic(false);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onRefocus();
    };

    window.addEventListener("focus", onRefocus);
    window.addEventListener("pageshow", onRefocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("focus", onRefocus);
      window.removeEventListener("pageshow", onRefocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [boothSession, phase, assistantOpen, focusAndScrollToCnic]);

  // Fetch live election guidance + restore any active voter session, and start continuous 3-tier TTS immediately
  useEffect(() => {
    let active = true;

    // Stage 1: Speak full welcome ONCE on landing; Stage 2: Repeat concise state-aware guidance (or full entered CNIC)
    const bootLang = languageRef.current;
    if (!getStoredVoterToken()) {
      ttsEngine.setDefaultMessage(buildLoginRepeatingGuidanceScript("", bootLang), bootLang);
      ttsEngine.enqueue(buildLoginWelcomeOnceScript(bootLang, null), bootLang, {
        priority: "P0_CRITICAL",
        interrupt: true,
        clearPreviousLatest: true,
      });
    }

    void (async () => {
      try {
        const res = await fetchPreVotingGuidance();
        if (!active) return;
        setGuidance(res);

        let restoredSession: VoterSessionMeResponse | null = null;
        if (getStoredVoterToken()) {
          try {
            restoredSession = await fetchVoterSessionMe();
            if (active) {
              setBoothSession(restoredSession);
              setRemainingSeconds(restoredSession.session.remaining_seconds);
            }
          } catch {
            setStoredVoterToken(null);
            if (active) setBoothSession(null);
          }
        }

        const lang = languageRef.current;
        const repeatingDefault = restoredSession
          ? buildVerifiedBoothDefaultNarration(lang, restoredSession.voter)
          : buildLoginRepeatingGuidanceScript(cnicDigitsRef.current, lang);
        ttsEngine.setDefaultMessage(repeatingDefault, lang);
      } catch (err) {
        if (!active) return;
        const lang = languageRef.current;
        const errMsg = resolveBilingualError(err, lang);
        setFeedback({ kind: "error", text: errMsg });
        ttsEngine.setDefaultMessage(buildLoginDefaultNarration(lang, null), lang);
        ttsEngine.enqueue(errMsg, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
      } finally {
        if (active) setGuidanceLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [ttsEngine]);

  // Non-swallowing autoplay unlock on ANY user gesture (keydown, pointerdown, touchstart) if Chrome blocks fresh-tab audio
  useEffect(() => {
    if (!ttsSnap.autoplayWaiting) return;
    const unlock = () => {
      ttsEngine.unlockAutoplay();
    };
    window.addEventListener("pointerdown", unlock, { capture: true, once: true });
    window.addEventListener("keydown", unlock, { capture: true, once: true });
    window.addEventListener("touchstart", unlock, { capture: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
      window.removeEventListener("touchstart", unlock, { capture: true });
    };
  }, [ttsSnap.autoplayWaiting, ttsEngine]);

  // Live countdown ticker for active timed voter booth session
  useEffect(() => {
    if (!boothSession) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === 61) {
          const lang = languageRef.current;
          const warnMsg =
            lang === "ur"
              ? "توجہ فرمائیں، آپ کے ووٹنگ سیشن میں صرف ایک منٹ باقی ہے۔"
              : "Attention: one minute remaining in your voting session.";
          playEarcon("tick");
          ttsEngine.enqueue(warnMsg, lang, { priority: "CRITICAL", interrupt: true });
        }
        if (prev <= 1) {
          window.clearInterval(timer);
          setStoredVoterToken(null);
          setBoothSession(null);
          setActiveAiScreen("PRE_VOTING_LOGIN");
          const lang = languageRef.current;
          const expiredMsg =
            lang === "ur"
              ? "آپ کا ووٹنگ سیشن وقت مکمل ہونے پر خودکار طور پر بند ہو گیا ہے۔"
              : "Your timed voting session expired automatically for booth privacy.";
          setFeedback({ kind: "warn", text: expiredMsg });
          ttsEngine.setDefaultMessage(buildLoginDefaultNarration(lang, guidanceRef.current), lang);
          ttsEngine.enqueue(expiredMsg, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [boothSession, ttsEngine]);

  const switchToLanguage = useCallback(
    (next: PreferredLanguage) => {
      if (next === languageRef.current) {
        const msg = next === "ur" ? "اردو زبان پہلے سے منتخب ہے۔" : "English is already selected.";
        ttsEngine.enqueue(msg, next, { priority: "ACTION", interrupt: true, coalesceKey: "lang-already" });
        focusAndScrollToCnic(false);
        return;
      }
      languageRef.current = next;
      booth.setLanguage(next);
      sttEngine.clearTranscript();
      playEarcon("tick");
      void prewarmDigitClips(next);
      const nextDefault = boothSessionRef.current
        ? buildVerifiedBoothDefaultNarration(next, boothSessionRef.current.voter)
        : buildLoginRepeatingGuidanceScript(cnicDigitsRef.current, next);
      ttsEngine.setDefaultMessage(nextDefault, next);
      const switchAck = buildButtonClickScript(next === "ur" ? "SWITCH_TO_URDU" : "SWITCH_TO_ENGLISH", next);
      ttsEngine.enqueue(`${switchAck} ${nextDefault}`, next, {
        priority: "CRITICAL",
        interrupt: true,
        clearPreviousLatest: true,
      });
      setFeedback(null);
      window.setTimeout(() => focusAndScrollToCnic(false), 10);
    },
    [booth, focusAndScrollToCnic, ttsEngine],
  );

  const handleToggleLanguage = useCallback(() => {
    const next: PreferredLanguage = languageRef.current === "ur" ? "en" : "ur";
    switchToLanguage(next);
  }, [switchToLanguage]);

  const handleRepeatNow = useCallback(() => {
    if (boothSessionRef.current && votingBoothRef.current) {
      votingBoothRef.current.repeatCurrentScreen();
      return;
    }
    ttsEngine.repeatNow();
    focusAndScrollToCnic(false);
  }, [focusAndScrollToCnic, ttsEngine]);

  const handleCancelOrClear = useCallback(() => {
    // Esc is STRICTLY Clear / Cancel — NEVER silences audio!
    const lang = languageRef.current;
    const wasEmpty = cnicDigitsRef.current.length === 0 && feedbackRef.current === null;
    cnicDigitsRef.current = "";
    setCnicDigits("");
    setFeedback(null);
    setPhase("cnic");
    playEarcon("tick");

    ttsEngine.setDefaultMessage(buildLoginRepeatingGuidanceScript("", lang), lang);
    const script = buildEscClearScript(wasEmpty, lang);
    ttsEngine.enqueue(script, lang, {
      priority: wasEmpty ? "ACTION" : "CRITICAL",
      interrupt: true,
      clearPreviousLatest: true,
      coalesceKey: wasEmpty ? "esc-empty" : undefined,
    });
    window.setTimeout(() => focusAndScrollToCnic(true), 10);
  }, [focusAndScrollToCnic, ttsEngine]);

  const applyCnicDigitsUpdate = useCallback(
    (nextRaw: string) => {
      const prev = cnicDigitsRef.current;
      const next = nextRaw.replace(/\D/g, "").slice(0, 13);
      const lang = languageRef.current;

      cnicDigitsRef.current = next;
      setCnicDigits(next);
      setFeedback(null);
      ttsEngine.clearLatestContext();

      // Queue EVERY newly entered/spoken digit non-interruptibly in exact order
      // so the blind voter clearly hears every single digit as they enter it.
      if (next.length > prev.length) {
        const addedSlice = next.slice(prev.length);
        for (const ch of addedSlice) {
          ttsEngine.enqueue(getSpokenDigit(ch, lang), lang, {
            priority: "P2_ACTION",
            interrupt: false,
            nonInterruptible: true,
          });
        }
      } else if (next.length < prev.length) {
        const deletedDigit = prev[prev.length - 1] ?? null;
        ttsEngine.enqueue(buildBackspaceScript(deletedDigit, lang), lang, {
          priority: "P2_ACTION",
          interrupt: true,
          nonInterruptible: true,
        });
      }

      // Stage 2 repeating guidance + 2.5s idle full-CNIC digit-by-digit read-back (interruptible by barge-in/typing)
      const fullReadback = buildLoginRepeatingGuidanceScript(next, lang);
      ttsEngine.setDefaultMessage(fullReadback, lang);
      ttsEngine.notifyUserTyping(next.length > 0 ? { text: fullReadback, lang } : null, 2500);
    },
    [ttsEngine],
  );

  const handleVerifyCnicAndFingerprint = useCallback(
    async (event?: FormEvent) => {
      if (event) event.preventDefault();
      if (phaseRef.current !== "cnic") return;

      const lang = languageRef.current;
      const currentGuidance = guidanceRef.current;
      const digits = cnicDigitsRef.current;

      if (currentGuidance && !currentGuidance.has_open_election) {
        const msg =
          lang === "ur"
            ? "اس وقت کوئی الیکشن ووٹنگ کے لیے کھلا نہیں ہے۔ براہ کرم پولنگ افسر کا انتظار کریں۔"
            : "No election is currently open for voting. Please wait for the polling officer.";
        setFeedback({ kind: "warn", text: msg });
        playEarcon("error");
        ttsEngine.enqueue(msg, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
        return;
      }

      if (digits.length !== 13) {
        const msg =
          lang === "ur"
            ? `براہ کرم پورا تیرہ ہندسوں کا شناختی کارڈ نمبر درج کریں۔ ابھی آپ نے ${digits.length} ہندسے درج کیے ہیں۔`
            : `Please enter a complete 13-digit CNIC number. You have entered ${digits.length} digits so far.`;
        setFeedback({ kind: "error", text: msg });
        setShakeKey((k) => k + 1);
        playEarcon("error");
        ttsEngine.enqueue(msg, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
        focusAndScrollToCnic(false);
        return;
      }

      setPhase("checking");
      const checkingMsg = buildButtonClickScript("VERIFY_SUBMIT", lang);
      setFeedback({ kind: "info", text: checkingMsg });
      ttsEngine.enqueue(checkingMsg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "verify-action" });

      try {
        const options = await requestVoterAuthOptions({
          auth_method: "CNIC_FIRST",
          cnic: digits,
        });

        if (options.has_hardware_biometric === false) {
          const enrollMsg =
            lang === "ur"
              ? "آپ کا شناختی کارڈ اہل ہے، لیکن اس لیپ ٹاپ پر آپ کا فنگر پرنٹ ابھی رجسٹر نہیں ہوا۔ براہ کرم پولنگ افسر سے فنگر پرنٹ رجسٹر کروائیں۔"
              : "Your CNIC is eligible, but your laptop fingerprint is not enrolled yet. Please ask the polling officer to enroll your fingerprint.";
          setPhase("cnic");
          setFeedback({ kind: "warn", text: enrollMsg });
          playEarcon("error");
          ttsEngine.enqueue(enrollMsg, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
          window.setTimeout(() => focusAndScrollToCnic(false), 20);
          return;
        }

        setPhase("scanning");
        const voterLabel =
          lang === "ur" ? options.citizen_name_ur || options.citizen_name || "" : options.citizen_name || "";
        const scanPrompt =
          lang === "ur"
            ? `${voterLabel ? `خوش آمدید ${voterLabel}۔ ` : ""}شناختی کارڈ کی تصدیق ہو گئی۔ اب لیپ ٹاپ کے فنگر پرنٹ سینسر پر اپنی انگلی رکھیں۔`
            : `${voterLabel ? `Welcome ${voterLabel}. ` : ""}CNIC verified. Now place your finger on the laptop fingerprint sensor.`;
        setFeedback({ kind: "info", text: scanPrompt });
        ttsEngine.enqueue(scanPrompt, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });

        const assertion = await performWebAuthnAuthentication(options.public_key_options);
        const verified = await verifyVoterAuth({
          challenge_token: options.challenge_token,
          credential: assertion,
          biometric_provider: "WEBAUTHN",
        });

        setStoredVoterToken(verified.access_token);
        const nextSession: VoterSessionMeResponse = {
          session: verified.session,
          voter: verified.voter,
          navigation_hints: verified.navigation_hints,
        };
        ttsEngine.unlockAutoplay();
        const boothDefault = buildVerifiedBoothDefaultNarration(lang, nextSession.voter);
        ttsEngine.setDefaultMessage(boothDefault, lang);
        setJustVerifiedLogin(true);
        setBoothSession(nextSession);
        setRemainingSeconds(verified.session.remaining_seconds);
        setCnicDigits("");
        setPhase("cnic");
        setFeedback(null);
        playEarcon("confirm");
      } catch (err) {
        const message = resolveBilingualError(err, lang);
        setPhase("cnic");
        setFeedback({ kind: "error", text: message });
        setShakeKey((k) => k + 1);
        playEarcon("error");
        ttsEngine.enqueue(message, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
        window.setTimeout(() => focusAndScrollToCnic(false), 20);
      }
    },
    [focusAndScrollToCnic, ttsEngine],
  );

  const handleBoothLogout = useCallback(
    async (silent = false) => {
      const lang = languageRef.current;
      setLoggingOut(true);
      if (!silent) {
        ttsEngine.enqueue(buildButtonClickScript("SIGN_OUT", lang), lang, {
          priority: "ACTION",
          interrupt: true,
        });
      }
      try {
        await logoutVoterSession();
      } catch {
        // Ignore already-expired session errors during cleanup.
      } finally {
        setStoredVoterToken(null);
        setBoothSession(null);
        setJustVerifiedLogin(false);
        setActiveAiScreen("PRE_VOTING_LOGIN");
        setCnicDigits("");
        setRemainingSeconds(0);
        setLoggingOut(false);
        const loginDefault = buildLoginDefaultNarration(lang, guidanceRef.current);
        ttsEngine.setDefaultMessage(loginDefault, lang);
        const byeMsg =
          lang === "ur"
            ? "آپ کا ووٹنگ سیشن محفوظ طریقے سے بند ہو گیا ہے۔ اگلا ووٹر اپنا شناختی کارڈ نمبر درج کر سکتا ہے۔"
            : "Your voting session has been closed safely. The next voter may enter their CNIC.";
        setFeedback({ kind: "info", text: byeMsg });
        ttsEngine.enqueue(byeMsg, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
        window.setTimeout(() => focusAndScrollToCnic(true), 20);
      }
    },
    [focusAndScrollToCnic, ttsEngine],
  );

  // Spoken feedback helpers for EVERY accessibility control (100% blind-first zero-silence UX)
  const handleToggleMute = useCallback(() => {
    const nextMuted = booth.toggleMuted();
    const lang = languageRef.current;
    if (nextMuted) {
      ttsEngine.setMuted(true);
      playEarcon("mic-close");
    } else {
      ttsEngine.setMuted(false);
      playEarcon("confirm");
      const msg = lang === "ur" ? "آواز آن ہو گئی ہے۔" : "Voice guidance unmuted.";
      ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    }
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const handleIncreaseVolume = useCallback(() => {
    const nextVol = booth.increaseVolume();
    const pct = Math.round(nextVol * 100);
    ttsEngine.setMuted(false);
    ttsEngine.setVolume(nextVol);
    playEarcon("tick");
    const lang = languageRef.current;
    const msg = lang === "ur" ? `آواز کا والیوم ${pct} فیصد کر دیا گیا۔` : `Volume set to ${pct} percent.`;
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const handleDecreaseVolume = useCallback(() => {
    const nextVol = booth.decreaseVolume();
    const pct = Math.round(nextVol * 100);
    ttsEngine.setVolume(nextVol);
    playEarcon("tick");
    const lang = languageRef.current;
    const msg = lang === "ur" ? `آواز کا والیوم ${pct} فیصد کر دیا گیا۔` : `Volume set to ${pct} percent.`;
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const handleCycleTtsRate = useCallback(() => {
    const nextRate = booth.cycleTtsRate();
    ttsEngine.setPlaybackRate(nextRate);
    playEarcon("tick");
    const lang = languageRef.current;
    const msg = lang === "ur" ? `آواز کی رفتار ${nextRate} گنا کر دی گئی۔` : `Speech speed set to ${nextRate}x.`;
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const handleIncreaseTextScale = useCallback(() => {
    const nextScale = booth.increaseTextScale();
    playEarcon("tick");
    const lang = languageRef.current;
    const msg = lang === "ur" ? `متن کا سائز ${nextScale} فیصد کر دیا گیا۔` : `Text size set to ${nextScale} percent.`;
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const handleDecreaseTextScale = useCallback(() => {
    const nextScale = booth.decreaseTextScale();
    playEarcon("tick");
    const lang = languageRef.current;
    const msg = lang === "ur" ? `متن کا سائز ${nextScale} فیصد کر دیا گیا۔` : `Text size set to ${nextScale} percent.`;
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const setExplicitHighContrast = useCallback(
    (enabled: boolean) => {
      booth.setHighContrast(enabled);
      playEarcon("tick");
      const lang = languageRef.current;
      const msg =
        lang === "ur"
          ? enabled
            ? "ہائی کنٹراسٹ موڈ آن ہو گیا۔"
            : "عام کلر موڈ بحال ہو گیا۔"
          : enabled
            ? "High contrast mode enabled."
            : "Standard contrast restored.";
      ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
      focusAndScrollToCnic(false);
    },
    [booth, focusAndScrollToCnic, ttsEngine],
  );

  const handleToggleHighContrast = useCallback(() => {
    const next = booth.toggleHighContrast();
    playEarcon("tick");
    const lang = languageRef.current;
    const msg =
      lang === "ur"
        ? next
          ? "ہائی کنٹراسٹ موڈ آن ہو گیا۔"
          : "عام کلر موڈ بحال ہو گیا۔"
        : next
          ? "High contrast mode enabled."
          : "Standard contrast restored.";
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  const handleToggleBrightness = useCallback(() => {
    const next = booth.toggleBrightness();
    playEarcon("tick");
    const lang = languageRef.current;
    const msg =
      lang === "ur"
        ? next === "dim"
          ? "اسکرین کی روشنی کم کر دی گئی۔"
          : "اسکرین کی روشنی معمول پر بحال ہو گئی۔"
        : next === "dim"
          ? "Screen brightness dimmed."
          : "Normal screen brightness restored.";
    ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  // Dedicated CNIC input key handling: zero-silence coverage for EVERY key press
  const handleToggleMic = useCallback(() => {
    const snap = sttEngine.getSnapshot();
    const currentlyActive =
      snap.status === "listening" || snap.status === "paused_for_tts" || snap.status === "processing";
    const lang = languageRef.current;
    if (currentlyActive) {
      sttEngine.setContinuousWakeWord(false);
      sttEngine.stopListening();
      const msg = lang === "ur" ? "مائیک بند کر دیا گیا۔" : "Microphone paused.";
      ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "mic-ctrl" });
    } else {
      sttEngine.setContinuousWakeWord(true);
      const msg =
        lang === "ur"
          ? "مائیک آن کر دیا گیا۔ اب آپ بول کر کنٹرول کر سکتے ہیں۔"
          : "Microphone active. Voice commands enabled.";
      ttsEngine.enqueue(msg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "mic-ctrl" });
    }
    focusAndScrollToCnic(false);
  }, [focusAndScrollToCnic, sttEngine, ttsEngine]);

  const handleToggleBargeInMode = useCallback(() => {
    const next = booth.toggleBargeInMode();
    const lang = languageRef.current;
    const msg =
      next === "headphone_full_duplex"
        ? lang === "ur"
          ? "ہیڈ فون موڈ فعال ہو گیا۔ آپ بول کر کسی بھی وقت آواز روک سکتے ہیں۔"
          : "Headphone Barge-In mode enabled. Speaking immediately interrupts voice playback."
        : lang === "ur"
          ? "اسپیکر ایکو سیف موڈ فعال ہو گیا۔ آواز چلتے وقت مائیک خودکار رکے گا۔"
          : "Speaker Echo-Safe mode enabled. Microphone pauses while voice speaks.";
    ttsEngine.enqueue(msg, lang, { priority: "P2_ACTION", interrupt: true, coalesceKey: "barge-in-ctrl" });
    focusAndScrollToCnic(false);
  }, [booth, focusAndScrollToCnic, ttsEngine]);

  // Unified blind-first accessibility keyboard dispatcher (works everywhere including inside #voter-cnic-entry)
  const tryHandleAccessibilityShortcut = useCallback(
    (event: {
      code: string;
      key: string;
      ctrlKey: boolean;
      metaKey: boolean;
      altKey: boolean;
      preventDefault: () => void;
    }): boolean => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyB") {
        event.preventDefault();
        handleToggleBargeInMode();
        return true;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      if (event.code === "Tab") {
        event.preventDefault();
        handleToggleLanguage();
        return true;
      }
      if (event.key === "F1") {
        event.preventDefault();
        setAssistantOpen((o) => !o);
        return true;
      }
      if (event.code === "KeyR") {
        event.preventDefault();
        handleRepeatNow();
        return true;
      }
      if (event.code === "KeyV") {
        event.preventDefault();
        handleToggleMute();
        return true;
      }
      if (event.code === "BracketLeft" || event.key === "[") {
        event.preventDefault();
        handleDecreaseVolume();
        return true;
      }
      if (event.code === "BracketRight" || event.key === "]") {
        event.preventDefault();
        handleIncreaseVolume();
        return true;
      }
      if (event.code === "KeyS") {
        event.preventDefault();
        handleCycleTtsRate();
        return true;
      }
      if (event.code === "Minus" || event.code === "NumpadSubtract") {
        event.preventDefault();
        handleDecreaseTextScale();
        return true;
      }
      if (event.code === "Equal" || event.code === "NumpadAdd" || event.key === "+") {
        event.preventDefault();
        handleIncreaseTextScale();
        return true;
      }
      if (event.code === "KeyB") {
        event.preventDefault();
        handleToggleBrightness();
        return true;
      }
      if (event.code === "KeyH") {
        event.preventDefault();
        handleToggleHighContrast();
        return true;
      }
      if (event.code === "KeyM") {
        event.preventDefault();
        handleToggleMic();
        return true;
      }
      return false;
    },
    [
      handleCycleTtsRate,
      handleDecreaseTextScale,
      handleDecreaseVolume,
      handleIncreaseTextScale,
      handleIncreaseVolume,
      handleRepeatNow,
      handleToggleBargeInMode,
      handleToggleBrightness,
      handleToggleHighContrast,
      handleToggleLanguage,
      handleToggleMic,
      handleToggleMute,
    ],
  );

  const handleCnicInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    const lang = languageRef.current;
    if (tryHandleAccessibilityShortcut(event)) {
      event.stopPropagation();
      return;
    }
    if (event.code === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      handleCancelOrClear();
      return;
    }
    if (event.key === "Backspace" && cnicDigitsRef.current.length === 0) {
      event.preventDefault();
      ttsEngine.enqueue(buildBackspaceScript(null, lang), lang, {
        priority: "ACTION",
        interrupt: true,
        coalesceKey: "empty-backspace",
      });
      return;
    }
    if (/^[0-9]$/.test(event.key) && cnicDigitsRef.current.length >= 13) {
      event.preventDefault();
      ttsEngine.enqueue(buildCnicMaxLengthScript(lang), lang, {
        priority: "ACTION",
        interrupt: true,
        coalesceKey: "invalid-key",
      });
      return;
    }
    if (
      event.key.length === 1 &&
      !/^[0-9]$/.test(event.key) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      playEarcon("error");
      ttsEngine.enqueue(buildInvalidKeyScript(lang), lang, {
        priority: "ACTION",
        interrupt: true,
        coalesceKey: "invalid-key",
      });
    }
  };

  const handleCnicInputBlur = () => {
    window.setTimeout(() => {
      if (boothSessionRef.current || phaseRef.current !== "cnic" || assistantOpenRef.current) return;
      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body || active.tagName !== "BUTTON") {
        cnicInputRef.current?.focus({ preventScroll: true });
      }
    }, 0);
  };

  // Global keyboard capture so ALL accessibility shortcuts and digits work anywhere on the booth
  useEffect(() => {
    function onWindowKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.target === cnicInputRef.current) return;
      if (assistantOpenRef.current) {
        if (event.key === "F1") {
          event.preventDefault();
          setAssistantOpen(false);
        }
        return;
      }
      if (tryHandleAccessibilityShortcut(event)) {
        return;
      }
      if (event.code === "Escape" && !boothSessionRef.current) {
        event.preventDefault();
        handleCancelOrClear();
        return;
      }
      if (!boothSessionRef.current && phaseRef.current === "cnic" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const lang = languageRef.current;
        if (/^[0-9]$/.test(event.key)) {
          event.preventDefault();
          if (cnicDigitsRef.current.length >= 13) {
            ttsEngine.enqueue(buildCnicMaxLengthScript(lang), lang, {
              priority: "ACTION",
              interrupt: true,
              coalesceKey: "invalid-key",
            });
          } else {
            applyCnicDigitsUpdate(cnicDigitsRef.current + event.key);
          }
          focusAndScrollToCnic(false);
        } else if (event.key === "Backspace") {
          event.preventDefault();
          if (cnicDigitsRef.current.length === 0) {
            ttsEngine.enqueue(buildBackspaceScript(null, lang), lang, {
              priority: "ACTION",
              interrupt: true,
              coalesceKey: "empty-backspace",
            });
          } else {
            applyCnicDigitsUpdate(cnicDigitsRef.current.slice(0, -1));
          }
          focusAndScrollToCnic(false);
        } else if (event.key === "Enter" && (event.target as HTMLElement | null)?.tagName !== "BUTTON") {
          event.preventDefault();
          void handleVerifyCnicAndFingerprint();
        } else if (event.key.length === 1 && !/^[0-9]$/.test(event.key)) {
          event.preventDefault();
          playEarcon("error");
          ttsEngine.enqueue(buildInvalidKeyScript(lang), lang, {
            priority: "ACTION",
            interrupt: true,
            coalesceKey: "invalid-key",
          });
          focusAndScrollToCnic(false);
        }
      }
    }
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [
    applyCnicDigitsUpdate,
    focusAndScrollToCnic,
    handleCancelOrClear,
    handleVerifyCnicAndFingerprint,
    tryHandleAccessibilityShortcut,
    ttsEngine,
  ]);

  // Universal Always-Available Command Executor: works on EVERY screen AND inside the open Chat Drawer
  // without closing the chat (except close chat / logout) and without polluting Q&A chat history.
  const tryExecuteGlobalCommand = useCallback(
    (rawText: string): boolean => {
      const lower = rawText.trim().toLowerCase();
      if (!lower) return false;

      if (
        /\b(close chat|close help|close assistant|exit chat|hide chat)\b/.test(lower) ||
        lower.includes("مدد بند") ||
        lower.includes("چیٹ بند")
      ) {
        setAssistantOpen(false);
        return true;
      }
      if (
        !assistantOpenRef.current &&
        (/\b(open chat|open help|open assistant|show help)\b/.test(lower) ||
          lower.includes("مدد کھول") ||
          lower.includes("چیٹ کھول"))
      ) {
        setAssistantOpen(true);
        return true;
      }
      if (
        /\b(change language|switch language|toggle language)\b/.test(lower) ||
        lower.includes("زبان تبدیل")
      ) {
        handleToggleLanguage();
        return true;
      }
      if (
        /^(english|switch to english|change to english|in english|speak english)$/.test(lower) ||
        lower === "انگریزی" ||
        lower.includes("انگریزی میں")
      ) {
        switchToLanguage("en");
        return true;
      }
      if (
        /^(urdu|switch to urdu|change to urdu|in urdu|speak urdu)$/.test(lower) ||
        lower === "اردو" ||
        lower.includes("اردو میں")
      ) {
        switchToLanguage("ur");
        return true;
      }
      if (/\b(mute|unmute|silence)\b/.test(lower) || lower.includes("میوٹ") || lower.includes("خاموش")) {
        handleToggleMute();
        return true;
      }
      if (/\b(volume up|louder|increase volume)\b/.test(lower) || lower.includes("آواز تیز") || lower.includes("والیوم زیادہ")) {
        handleIncreaseVolume();
        return true;
      }
      if (/\b(volume down|quieter|decrease volume|lower volume)\b/.test(lower) || lower.includes("آواز کم") || lower.includes("والیوم کم")) {
        handleDecreaseVolume();
        return true;
      }
      if (/\b(change speed|speed up|slow down|faster|slower)\b/.test(lower) || lower === "speed" || lower.includes("رفتار")) {
        handleCycleTtsRate();
        return true;
      }
      if (/\b(zoom in|bigger text|larger text|increase text)\b/.test(lower) || lower.includes("زوم ان") || lower.includes("تحریر بڑی")) {
        handleIncreaseTextScale();
        return true;
      }
      if (/\b(zoom out|smaller text|decrease text)\b/.test(lower) || lower.includes("زوم آؤٹ") || lower.includes("تحریر چھوٹی")) {
        handleDecreaseTextScale();
        return true;
      }
      if (
        /\b(low contrast|normal contrast|standard contrast|default contrast|light mode|light theme|contrast off|turn off high contrast|disable high contrast)\b/.test(
          lower,
        ) ||
        lower.includes("کم کنٹراسٹ") ||
        lower.includes("عام کنٹراسٹ") ||
        lower.includes("کنٹراسٹ بند")
      ) {
        setExplicitHighContrast(false);
        return true;
      }
      if (
        /\b(enable high contrast|turn on high contrast|high contrast on|dark mode|dark theme)\b/.test(lower) ||
        lower.includes("ہائی کنٹراسٹ آن")
      ) {
        setExplicitHighContrast(true);
        return true;
      }
      if (
        /\b(high contrast|change theme|switch theme|toggle theme|toggle contrast|contrast)\b/.test(lower) ||
        lower.includes("ہائی کنٹراسٹ") ||
        lower.includes("تھیم تبدیل")
      ) {
        handleToggleHighContrast();
        return true;
      }
      if (
        /\b(change brightness|toggle brightness|dim screen|normal brightness|brightness|brighter|darker)\b/.test(
          lower,
        ) ||
        lower.includes("روشنی")
      ) {
        handleToggleBrightness();
        return true;
      }
      if (
        /\b(speaker mode|echo safe|headphone mode|barge in)\b/.test(lower) ||
        lower.includes("اسپیکر موڈ") ||
        lower.includes("ہیڈ فون موڈ")
      ) {
        handleToggleBargeInMode();
        return true;
      }
      if (
        boothSessionRef.current &&
        (/\b(logout|log out|sign out|exit booth)\b/.test(lower) || lower.includes("لاگ آؤٹ"))
      ) {
        setAssistantOpen(false);
        void handleBoothLogout();
        return true;
      }
      return false;
    },
    [
      handleBoothLogout,
      handleCycleTtsRate,
      handleDecreaseTextScale,
      handleDecreaseVolume,
      handleIncreaseTextScale,
      handleIncreaseVolume,
      handleToggleBargeInMode,
      handleToggleBrightness,
      handleToggleHighContrast,
      handleToggleLanguage,
      handleToggleMute,
      setExplicitHighContrast,
      switchToLanguage,
    ],
  );

  // Wire voice command interpretation via /api/v1/ai/route/ + universal always-available command executor
  useEffect(() => {
    sttEngine.setCallbacks({
      onWakeWord: () => {
        setAssistantOpen(true);
      },
      onFinalTranscript: (transcript) => {
        const lang = languageRef.current;
        const lower = transcript.trim().toLowerCase();

        // 1. Universal Global Command Executor — works EVERYWHERE (chat open OR closed, any screen)
        if (tryExecuteGlobalCommand(transcript)) {
          return;
        }

        // 2. Instant <1ms local spoken CNIC digit capture & core login commands when chat is closed
        if (!assistantOpenRef.current && !boothSessionRef.current && phaseRef.current === "cnic") {
          const spokenDigits = extractSpokenCnicDigits(transcript);
          if (spokenDigits) {
            const current = cnicDigitsRef.current;
            if (current.length >= 13 && spokenDigits.length < 13) {
              playEarcon("error");
              ttsEngine.enqueue(buildCnicMaxLengthScript(lang), lang, {
                priority: "ACTION",
                interrupt: true,
                coalesceKey: "digit",
              });
              return;
            }
            const merged =
              spokenDigits.length === 13 ? spokenDigits : `${current}${spokenDigits}`.slice(0, 13);
            playEarcon("tick");
            applyCnicDigitsUpdate(merged);
            focusAndScrollToCnic(false);
            return;
          }
          if (
            /\b(backspace|delete last|remove last|erase last)\b/.test(lower) ||
            lower === "delete" ||
            lower.includes("آخری ہندسہ")
          ) {
            if (cnicDigitsRef.current.length > 0) {
              applyCnicDigitsUpdate(cnicDigitsRef.current.slice(0, -1));
            }
            return;
          }
          if (/\b(clear all|clear cnic|clear|cancel|reset)\b/.test(lower) || lower.includes("صاف") || lower.includes("منسوخ")) {
            handleCancelOrClear();
            return;
          }
          if (/\b(repeat|again)\b/.test(lower) || lower.includes("دوبارہ")) {
            handleRepeatNow();
            return;
          }
          if (
            /^(confirm|submit|continue|verify|yes|proceed|ok)$/.test(lower) ||
            lower === "ہاں" ||
            lower === "تصدیق"
          ) {
            void handleVerifyCnicAndFingerprint();
            return;
          }
        }

        void (async () => {
          sttEngine.setProcessing(true);
          try {
            if (assistantOpenRef.current && assistantSheetRef.current) {
              await assistantSheetRef.current.submitVoiceQuestion(transcript);
              return;
            }
            if (boothSessionRef.current && votingBoothRef.current) {
              await votingBoothRef.current.handleVoiceUtterance(transcript);
              return;
            }
            const res = await Promise.race([
              routeVoiceUtterance({
                utterance: transcript,
                screen: "PRE_VOTING_LOGIN",
                language: lang,
                screen_state: {
                  digits_entered: cnicDigitsRef.current.length,
                  phase: phaseRef.current,
                },
              }),
              new Promise<never>((_, reject) =>
                window.setTimeout(() => reject(new Error("AI_ROUTE_TIMEOUT")), 8500),
              ),
            ]);
            const spoken = lang === "ur" ? res.reply_ur || res.reply : res.reply_en || res.reply;

            if (res.mode === "ACTION") {
              const payloadDigits =
                typeof res.payload?.cnic === "string"
                  ? res.payload.cnic
                  : typeof res.payload?.digits === "string"
                    ? res.payload.digits
                    : null;
              if (payloadDigits && payloadDigits.replace(/\D/g, "").length > 0) {
                const cleaned = payloadDigits.replace(/\D/g, "").slice(0, 13);
                const merged =
                  cleaned.length === 13 ? cleaned : `${cnicDigitsRef.current}${cleaned}`.slice(0, 13);
                playEarcon("tick");
                applyCnicDigitsUpdate(merged);
                return;
              }
              switch (res.action) {
                case "DELETE_LAST_DIGIT":
                  if (cnicDigitsRef.current.length > 0) {
                    applyCnicDigitsUpdate(cnicDigitsRef.current.slice(0, -1));
                  } else if (spoken) {
                    ttsEngine.enqueue(spoken, lang, { priority: "P2_ACTION", interrupt: true, coalesceKey: "stt-reply" });
                  }
                  return;
                case "REPEAT":
                  handleRepeatNow();
                  return;
                case "OPEN_HELP":
                case "HELP":
                case "OPEN_ASSISTANT":
                case "OPEN_CHATBOT":
                  setAssistantOpen(true);
                  break;
                case "CLOSE_CHATBOT":
                  setAssistantOpen(false);
                  break;
                case "BACK":
                case "CANCEL":
                case "CLEAR":
                case "CANCEL_CLEAR":
                  handleCancelOrClear();
                  return;
                case "CONFIRM":
                case "APPROVE":
                  void handleVerifyCnicAndFingerprint();
                  return;
                case "SWITCH_LANGUAGE":
                case "TOGGLE_LANGUAGE":
                  handleToggleLanguage();
                  return;
                case "TOGGLE_MUTE":
                  handleToggleMute();
                  return;
                case "SPEED_UP":
                case "SPEED_DOWN":
                  handleCycleTtsRate();
                  return;
                case "VOLUME_UP":
                  handleIncreaseVolume();
                  return;
                case "VOLUME_DOWN":
                  handleDecreaseVolume();
                  return;
                case "TOGGLE_CONTRAST":
                  handleToggleHighContrast();
                  return;
                case "TOGGLE_BRIGHTNESS":
                  handleToggleBrightness();
                  return;
                case "ZOOM_IN":
                  handleIncreaseTextScale();
                  return;
                case "ZOOM_OUT":
                  handleDecreaseTextScale();
                  return;
                case "TOGGLE_BARGE_IN":
                  handleToggleBargeInMode();
                  return;
                default:
                  break;
              }
              if (spoken) {
                ttsEngine.enqueue(spoken, lang, { priority: "P2_ACTION", interrupt: true, coalesceKey: "stt-reply" });
              }
              return;
            }

            // Silent Background Assistant Answer (EVOT-88): speak immediately + archive in drawer without popping open
            if (spoken) {
              playEarcon(res.refused_partisan ? "error" : "confirm");
              assistantSheetRef.current?.recordBackgroundExchange(transcript, spoken, res.refused_partisan);
              ttsEngine.enqueue(spoken, lang, {
                priority: "P2_ACTION",
                persistence: "REQUEUE_ON_PREEMPT",
                interrupt: true,
                coalesceKey: "stt-answer",
              });
            }
          } catch {
            // Silently ignore transient STT interpretation failures so typing stays uninterrupted
          } finally {
            sttEngine.setProcessing(false);
          }
        })();
      },
    });
  }, [
    applyCnicDigitsUpdate,
    handleBoothLogout,
    handleCancelOrClear,
    handleCycleTtsRate,
    handleDecreaseTextScale,
    handleDecreaseVolume,
    handleIncreaseTextScale,
    handleIncreaseVolume,
    handleRepeatNow,
    handleToggleBargeInMode,
    handleToggleBrightness,
    handleToggleHighContrast,
    handleToggleLanguage,
    handleToggleMute,
    handleVerifyCnicAndFingerprint,
    setExplicitHighContrast,
    sttEngine,
    switchToLanguage,
    tryExecuteGlobalCommand,
    ttsEngine,
  ]);

  const formattedCnic = formatCnicDisplay(cnicDigits);
  const electionClosed = guidanceLoaded && guidance !== null && !guidance.has_open_election;
  const progressPct = Math.round((cnicDigits.length / 13) * 100);

  return (
    <div
      data-contrast={booth.highContrast ? "high" : undefined}
      data-brightness={booth.brightness === "dim" ? "dim" : undefined}
      data-scale={String(booth.textScale)}
      data-reduced-motion={booth.reducedMotion ? "true" : undefined}
      className="ds-root ds-scaled flex min-h-screen flex-col overflow-x-hidden bg-canvas text-ink"
    >
      <BoothHeader
        titleUr={guidance?.has_open_election ? guidance.election_title_ur || "قومی ای ووٹنگ سسٹم" : "قومی ای ووٹنگ سسٹم"}
        titleEn={guidance?.has_open_election ? guidance.election_title || "National E-Voting System" : "National E-Voting System"}
        language={language}
        onLanguageChange={switchToLanguage}
        highContrast={booth.highContrast}
        onToggleHighContrast={handleToggleHighContrast}
        brightness={booth.brightness}
        onToggleBrightness={handleToggleBrightness}
        textScale={booth.textScale}
        onIncreaseTextScale={handleIncreaseTextScale}
        onDecreaseTextScale={handleDecreaseTextScale}
        ttsSpeaking={ttsSnap.isSpeaking}
        ttsRate={booth.ttsRate}
        onCycleTtsRate={handleCycleTtsRate}
        volume={booth.volume}
        muted={booth.muted}
        onToggleMute={handleToggleMute}
        onIncreaseVolume={handleIncreaseVolume}
        onDecreaseVolume={handleDecreaseVolume}
        sttStatus={sttSnap.status}
        onToggleMic={handleToggleMic}
        bargeInMode={booth.bargeInMode}
        onToggleBargeInMode={handleToggleBargeInMode}
        onLogout={boothSession ? () => void handleBoothLogout() : undefined}
        loggingOut={loggingOut}
      />

      <main
        dir={isUrdu ? "rtl" : "ltr"}
        aria-label={isUrdu ? "ای ووٹنگ بوتھ" : "Accessible Voting Booth"}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-4 px-4 py-6 sm:px-6"
      >
        {boothSession ? (
          <div className="w-full max-w-4xl">
            <AuthenticatedVotingBooth
              ref={votingBoothRef}
              language={language}
              highContrast={booth.highContrast}
              ttsEngine={ttsEngine}
              remainingSeconds={remainingSeconds}
              assistantOpen={assistantOpen}
              justVerified={justVerifiedLogin}
              onScreenChange={setActiveAiScreen}
              onOpenAssistant={() => setAssistantOpen(true)}
              onRecordAssistantExchange={(u, a, refused) =>
                assistantSheetRef.current?.recordBackgroundExchange(u, a, refused)
              }
              onToggleLanguage={handleToggleLanguage}
              onLogout={handleBoothLogout}
              loggingOut={loggingOut}
            />
          </div>
        ) : (
        <motion.section
          variants={cardFadeVariants}
          initial="initial"
          animate="animate"
          className="w-full max-w-[540px] rounded-[var(--radius-card)] border border-hairline bg-card shadow-[var(--shadow-card)]"
        >
            <form onSubmit={(e) => void handleVerifyCnicAndFingerprint(e)} noValidate className="space-y-5 p-6">
              {/* Top Heading */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={electionClosed ? "amber" : "brand"} dot={!electionClosed}>
                    <span className={isUrdu ? "font-urdu-text text-xs leading-normal" : undefined}>
                      {electionClosed
                        ? isUrdu
                          ? "الیکشن بند ہے"
                          : "Election Closed"
                        : isUrdu
                          ? "ووٹر شناخت"
                          : "Voter Verification"}
                    </span>
                  </Badge>
                  {ttsSnap.autoplayWaiting ? (
                    <span className="text-xs text-ink-muted">
                      {isUrdu ? "آواز کے لیے کوئی بٹن دبائیں" : "Press any key for audio"}
                    </span>
                  ) : null}
                </div>

                <h1
                  className={cn(
                    "text-xl font-semibold tracking-[-0.015em] text-ink",
                    isUrdu && "font-urdu-text text-2xl",
                  )}
                >
                  {isUrdu ? "ووٹر لاگ ان" : "Voter Sign In"}
                </h1>
                <p className={cn("text-sm text-ink-secondary", isUrdu && "font-urdu-text text-[15px]")}>
                  {electionClosed
                    ? isUrdu
                      ? "اس وقت کوئی الیکشن کھلا نہیں ہے۔"
                      : "No election is currently open."
                    : isUrdu
                      ? "اپنا 13 ہندسوں کا شناختی کارڈ نمبر درج کریں۔"
                      : "Enter your 13-digit CNIC to continue."}
                </p>
              </div>

              {/* Scanning state visual ring */}
              {phase === "scanning" ? (
                <div className="rounded-[var(--radius-control)] border border-brand-soft-border bg-brand-soft/40 py-5">
                  <BiometricScanRing
                    state="scanning"
                    isUrdu={isUrdu}
                    label={isUrdu ? "فنگر پرنٹ اسکین جاری ہے..." : "Scanning Fingerprint..."}
                    sublabel={
                      isUrdu
                        ? "اپنی انگلی لیپ ٹاپ کے فنگر پرنٹ سینسر پر رکھیں"
                        : "Place your finger on the laptop fingerprint sensor"
                    }
                  />
                </div>
              ) : null}

              {/* Always-Mounted Auto-Focused CNIC Input Zone */}
              <div ref={cnicZoneRef} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="voter-cnic-entry"
                    className={cn(
                      "text-xs font-medium text-ink-secondary",
                      isUrdu && "font-urdu-text text-[15px] text-ink leading-normal",
                    )}
                  >
                    {isUrdu ? "تیرہ ہندسوں کا شناختی کارڈ نمبر (CNIC)" : "13-Digit CNIC Number"}
                  </label>
                  <span
                    dir="ltr"
                    className={cn(
                      "rounded-[var(--radius-control)] border px-2 py-0.5 text-xs font-medium tabular-nums transition-colors",
                      cnicDigits.length === 13
                        ? "border-brand bg-brand text-brand-fg"
                        : "border-hairline bg-subtle text-ink-secondary",
                    )}
                  >
                    {cnicDigits.length} / 13
                  </span>
                </div>

                <motion.div
                  key={shakeKey}
                  variants={errorShakeVariants}
                  initial="idle"
                  animate={shakeKey > 0 ? "shake" : "idle"}
                  dir="ltr"
                  className={cn(
                    "overflow-hidden rounded-[var(--radius-control)] border bg-card transition-[border-color,box-shadow] duration-150",
                    feedback?.kind === "error"
                      ? "border-danger"
                      : "border-border-strong focus-within:border-brand focus-within:shadow-[var(--focus-ring)]",
                  )}
                >
                  <input
                    ref={cnicInputRef}
                    id="voter-cnic-entry"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    dir="ltr"
                    maxLength={15}
                    placeholder="xxxxx-xxxxxxx-x"
                    value={formattedCnic}
                    disabled={phase !== "cnic" || electionClosed}
                    onChange={(e) => applyCnicDigitsUpdate(e.target.value)}
                    onKeyDown={handleCnicInputKeyDown}
                    onBlur={handleCnicInputBlur}
                    aria-describedby="voter-cnic-feedback"
                    className="h-12 w-full bg-transparent px-4 text-center text-xl font-medium tabular-nums tracking-[0.14em] text-ink placeholder:text-ink-muted/45 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                  />
                  <div className="h-[2px] w-full bg-subtle">
                    <motion.div
                      className={cn("h-full", feedback?.kind === "error" ? "bg-danger" : "bg-brand")}
                      initial={false}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                    />
                  </div>
                </motion.div>

                <Button
                  type="submit"
                  variant="civic-xl"
                  size="xl"
                  className="w-full"
                  loading={phase === "checking"}
                  disabled={phase !== "cnic" || electionClosed}
                  leftIcon={<Fingerprint />}
                >
                  <span className={isUrdu ? "font-urdu-text text-[15px] leading-normal" : undefined}>
                    {phase === "checking"
                      ? isUrdu
                        ? "تصدیق جاری ہے..."
                        : "Checking..."
                      : phase === "scanning"
                        ? isUrdu
                          ? "فنگر پرنٹ لگائیں..."
                          : "Scan Fingerprint..."
                        : isUrdu
                          ? "تصدیق کریں"
                          : "Continue"}
                  </span>
                </Button>
              </div>

              {/* Inline Status / Error Feedback */}
              <div id="voter-cnic-feedback" aria-live="assertive">
                {feedback ? (
                  <div
                    role={feedback.kind === "error" ? "alert" : "status"}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-xs",
                      feedback.kind === "error"
                        ? "border-danger-border bg-danger-soft text-danger"
                        : feedback.kind === "warn"
                          ? "border-warning-border bg-warning-soft text-warning"
                          : "border-brand-soft-border bg-brand-soft text-brand",
                      isUrdu && "font-urdu-text text-sm leading-relaxed",
                    )}
                  >
                    {feedback.kind === "error" ? (
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    ) : (
                      <Info className="mt-0.5 size-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                ) : null}
              </div>
            </form>
        </motion.section>
        )}

        {/* Live TTS Subtitle Strip */}
        <div className={cn("w-full", boothSession ? "max-w-4xl" : "max-w-[540px]")}>
          <TtsCaptionStrip
            text={ttsSnap.currentText}
            isSpeaking={ttsSnap.isSpeaking}
            priority={ttsSnap.currentPriority}
            language={language}
            interimVoiceTranscript={sttSnap.interimTranscript}
          />
        </div>

        {/* Reactive ADR-022 Tactile Keyboard Bar (Login screen only; authenticated flow uses BallotActionBar) */}
        {!boothSession ? (
        <div className="w-full max-w-2xl">
          <TactileKeybar
            dir={isUrdu ? "rtl" : "ltr"}
            actions={[
              {
                keyCode: "Enter",
                keyLabel: "Enter",
                label: isUrdu ? "تصدیق کریں" : "Confirm",
                icon: <CornerDownLeft />,
                emphasis: "primary",
                onTrigger: () => void handleVerifyCnicAndFingerprint(),
              },
              {
                keyCode: "Tab",
                keyLabel: "Tab",
                label: isUrdu ? "English" : "اردو",
                icon: <Languages />,
                onTrigger: handleToggleLanguage,
              },
              {
                keyCode: "r",
                keyLabel: "R",
                label: isUrdu ? "دوبارہ سنیں" : "Repeat",
                icon: <Volume2 />,
                onTrigger: handleRepeatNow,
              },
              {
                keyCode: "Escape",
                keyLabel: "Esc",
                label: isUrdu ? "صاف کریں" : "Clear",
                icon: <X />,
                onTrigger: handleCancelOrClear,
              },
              {
                keyCode: "f1",
                keyLabel: "F1",
                label: isUrdu ? "مددگار" : "Help",
                icon: <HelpCircle />,
                onTrigger: () => setAssistantOpen(true),
              },
            ]}
          />
        </div>
        ) : null}
      </main>

      <VoiceAssistantSheet
        ref={assistantSheetRef}
        open={assistantOpen}
        onOpenChange={(open) => {
          setAssistantOpen(open);
          if (!open) {
            const lang = languageRef.current;
            const closedMsg =
              lang === "ur"
                ? "مددگار بند کر دیا گیا۔ آپ واپس ووٹنگ اسکرین پر ہیں۔"
                : "Assistant closed. Returning to your voting screen.";
            ttsEngine.enqueue(closedMsg, lang, { priority: "ACTION", interrupt: true, coalesceKey: "assistant-close" });
            window.setTimeout(() => focusAndScrollToCnic(false), 30);
          }
        }}
        language={language}
        screen={boothSession ? activeAiScreen : "PRE_VOTING_LOGIN"}
        screenState={
          boothSession
            ? {
                logged_in: true,
                active_screen: activeAiScreen,
                election_title: guidance?.election_title ?? "",
                session_remaining_seconds: remainingSeconds,
              }
            : {
                logged_in: false,
                cnic_digits_entered: cnicDigits.length,
                cnic_digits_remaining: Math.max(0, 13 - cnicDigits.length),
                election_open: Boolean(guidance?.has_open_election),
                election_title: guidance?.election_title ?? "",
              }
        }
        sttStatus={sttSnap.status}
        onToggleMic={handleToggleMic}
        onTryGlobalCommand={tryExecuteGlobalCommand}
        onSpeakReply={(reply, lang) => {
          ttsEngine.enqueue(reply, lang, { priority: "P0_CRITICAL", interrupt: true });
        }}
        onExecuteAction={(action, payload, spokenReply) => {
          const lang = languageRef.current;
          if (action === "CLOSE_CHATBOT") {
            setAssistantOpen(false);
            if (spokenReply) {
              ttsEngine.enqueue(spokenReply, lang, { priority: "P2_ACTION", interrupt: true });
            }
            return;
          }
          if (action === "SWITCH_LANGUAGE") {
            const target = payload.target_language;
            if (target === "en" || target === "ur") {
              switchToLanguage(target);
            } else {
              handleToggleLanguage();
            }
            return;
          }
          if (action === "TOGGLE_MUTE") {
            handleToggleMute();
            return;
          }
          if (action === "SPEED_UP" || action === "SPEED_DOWN") {
            handleCycleTtsRate();
            return;
          }
          if (action === "VOLUME_UP") {
            handleIncreaseVolume();
            return;
          }
          if (action === "VOLUME_DOWN") {
            handleDecreaseVolume();
            return;
          }
          if (action === "TOGGLE_CONTRAST") {
            handleToggleHighContrast();
            return;
          }
          if (action === "TOGGLE_BRIGHTNESS") {
            handleToggleBrightness();
            return;
          }
          if (action === "ZOOM_IN") {
            handleIncreaseTextScale();
            return;
          }
          if (action === "ZOOM_OUT") {
            handleDecreaseTextScale();
            return;
          }
          if (action === "TOGGLE_BARGE_IN") {
            handleToggleBargeInMode();
            return;
          }
          if (action === "SIGN_OUT" && boothSessionRef.current) {
            setAssistantOpen(false);
            void handleBoothLogout();
            return;
          }
          if (action === "REPEAT") {
            setAssistantOpen(false);
            handleRepeatNow();
            return;
          }
          if (!boothSessionRef.current) {
            if (action === "DELETE_LAST_DIGIT") {
              if (cnicDigitsRef.current.length > 0) {
                applyCnicDigitsUpdate(cnicDigitsRef.current.slice(0, -1));
              } else if (spokenReply) {
                ttsEngine.enqueue(spokenReply, lang, { priority: "P2_ACTION", interrupt: true });
              }
              return;
            }
            if (action === "CANCEL_CLEAR" || action === "BACK") {
              handleCancelOrClear();
              return;
            }
            if (action === "ENTER_CNIC") {
              const rawDigits =
                typeof payload.digits === "string"
                  ? payload.digits
                  : typeof payload.cnic === "string"
                    ? payload.cnic
                    : "";
              const cleaned = rawDigits.replace(/\D/g, "").slice(0, 13);
              if (cleaned) {
                const merged =
                  cleaned.length === 13 ? cleaned : `${cnicDigitsRef.current}${cleaned}`.slice(0, 13);
                cnicDigitsRef.current = merged;
                setCnicDigits(merged);
                playEarcon("tick");
                if (spokenReply) {
                  ttsEngine.enqueue(spokenReply, lang, { priority: "P2_ACTION", interrupt: true });
                }
              }
              return;
            }
            if (action === "CONFIRM") {
              setAssistantOpen(false);
              void handleVerifyCnicAndFingerprint();
              return;
            }
          } else if (votingBoothRef.current) {
            setAssistantOpen(false);
            void votingBoothRef.current.handleVoiceUtterance(
              action === "SELECT_OPTION" && payload.option_number
                ? String(payload.option_number)
                : action.toLowerCase(),
            );
            return;
          }
          if (spokenReply) {
            ttsEngine.enqueue(spokenReply, lang, { priority: "P2_ACTION", interrupt: true });
          }
        }}
      />
    </div>
  );
}
