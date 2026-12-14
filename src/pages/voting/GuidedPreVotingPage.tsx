import {
  AlertCircle,
  CheckCircle2,
  CornerDownLeft,
  Fingerprint,
  HelpCircle,
  Info,
  Languages,
  LogOut,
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
  buildDigitEchoScript,
  buildEscClearScript,
  buildInvalidKeyScript,
  buildLoginDefaultNarration,
  buildTypingIdleReminderScript,
  buildVerifiedBoothDefaultNarration,
} from "@/accessibility/boothScripts";
import { playEarcon } from "@/accessibility/earcons";
import { SttVoiceEngine, type SttSnapshot } from "@/accessibility/sttEngine";
import { prewarmDigitClips } from "@/accessibility/tts";
import { TtsQueueEngine, type TtsEngineSnapshot } from "@/accessibility/ttsEngine";
import { performWebAuthnAuthentication } from "@/accessibility/webauthn";
import { interpretVoiceUtterance } from "@/api/ai";
import { ApiError } from "@/api/client";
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
import { VoiceAssistantSheet } from "@/components/booth/VoiceAssistantSheet";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useBoothAccessibility } from "@/context/BoothAccessibilityContext";
import { cn } from "@/lib/cn";
import { cardFadeVariants, errorShakeVariants } from "@/styles/motion";

function formatCnicDisplay(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function resolveBilingualError(err: unknown, lang: PreferredLanguage): string {
  if (err instanceof ApiError) {
    const details = err.details && typeof err.details === "object" ? (err.details as Record<string, unknown>) : null;
    if (lang === "ur" && typeof details?.accessible_message_ur === "string" && details.accessible_message_ur.trim()) {
      return details.accessible_message_ur;
    }
    if (lang === "en" && typeof details?.accessible_message_en === "string" && details.accessible_message_en.trim()) {
      return details.accessible_message_en;
    }
    if (lang === "ur") {
      if (err.code === "CITIZEN_NOT_DISABLED_MVP") {
        return "معذرت، آپ کا شناختی کارڈ بصارت سے محروم یا معذور ووٹر کے طور پر درج نہیں ہے، اس لیے آپ لاگ ان نہیں کر سکتے۔";
      }
      if (err.code === "CITIZEN_NOT_FOUND") {
        return "یہ شناختی کارڈ نمبر ووٹر ریکارڈ میں موجود نہیں ہے۔ براہ کرم اپنا تیرہ ہندسوں کا نمبر چیک کر کے دوبارہ درج کریں۔";
      }
      if (err.code === "CITIZEN_DECEASED") {
        return "یہ شناختی کارڈ ریکارڈ وفات شدہ کے طور پر درج ہے، اس لیے لاگ ان ممکن نہیں۔";
      }
      if (err.code === "BIOMETRIC_NOT_ENROLLED") {
        return "آپ کا فنگر پرنٹ ابھی رجسٹر نہیں ہوا۔ براہ کرم پولنگ افسر سے اپنا فنگر پرنٹ رجسٹر کروائیں۔";
      }
      if (err.code === "NO_OPEN_ELECTION") {
        return "اس وقت کوئی الیکشن ووٹنگ کے لیے کھلا نہیں ہے۔ براہ کرم پولنگ افسر کا انتظار کریں۔";
      }
    }
    return err.accessibleMessage;
  }

  if (err instanceof DOMException && err.name === "NotAllowedError") {
    return lang === "ur"
      ? "فنگر پرنٹ کی تصدیق منسوخ ہو گئی یا وقت ختم ہو گیا۔ دوبارہ کوشش کرنے کے لیے انٹر دبائیں۔"
      : "Fingerprint verification was cancelled or timed out. Press Enter to try again.";
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }
  return lang === "ur"
    ? "تصدیق کے دوران خرابی پیش آئی۔ براہ کرم دوبارہ کوشش کریں۔"
    : "Something went wrong during verification. Please try again.";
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

  // Keep repeat explicitly enabled by default & unlock browser autoplay on ANY key/pointer gesture (non-swallowing)
  useEffect(() => {
    ttsEngine.setRepeatEnabled(true);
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

    // Start immediate default narration on mount (repeats every 5s by default) without waiting for network round-trip
    const bootLang = languageRef.current;
    if (!getStoredVoterToken()) {
      ttsEngine.setDefaultMessage(buildLoginDefaultNarration(bootLang, null), bootLang, { speakIfIdle: true });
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
        const initialDefault = restoredSession
          ? buildVerifiedBoothDefaultNarration(lang, restoredSession.voter)
          : buildLoginDefaultNarration(lang, res);
        ttsEngine.setDefaultMessage(initialDefault, lang, { speakIfIdle: true });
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
        if (prev <= 1) {
          window.clearInterval(timer);
          setStoredVoterToken(null);
          setBoothSession(null);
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
      booth.setLanguage(next);
      playEarcon("tick");
      void prewarmDigitClips(next);
      const nextDefault = boothSessionRef.current
        ? buildVerifiedBoothDefaultNarration(next, boothSessionRef.current.voter)
        : buildLoginDefaultNarration(next, guidanceRef.current);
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
    ttsEngine.repeatNow();
    focusAndScrollToCnic(false);
  }, [focusAndScrollToCnic, ttsEngine]);

  const handleCancelOrClear = useCallback(() => {
    // Esc is STRICTLY Clear / Cancel — NEVER silences audio!
    const lang = languageRef.current;
    const wasEmpty = cnicDigitsRef.current.length === 0 && feedbackRef.current === null;
    setCnicDigits("");
    setFeedback(null);
    setPhase("cnic");
    playEarcon("tick");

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

      setCnicDigits(next);
      setFeedback(null);
      ttsEngine.clearLatestContext();

      if (next.length > prev.length) {
        const addedDigit = next[next.length - 1];
        const { digitClip, milestoneClip } = buildDigitEchoScript(addedDigit, next.length, lang);
        ttsEngine.enqueue(digitClip, lang, {
          priority: "ACTION",
          interrupt: true,
          coalesceKey: "digit",
        });
        if (milestoneClip) {
          ttsEngine.enqueue(milestoneClip, lang, {
            priority: "ACTION",
            coalesceKey: "milestone",
          });
        }
      } else if (next.length < prev.length) {
        const deletedDigit = prev[prev.length - 1] ?? null;
        ttsEngine.enqueue(buildBackspaceScript(deletedDigit, lang), lang, {
          priority: "ACTION",
          interrupt: true,
          coalesceKey: "digit",
        });
      }

      const idleText = buildTypingIdleReminderScript(next.length, lang);
      ttsEngine.notifyUserTyping(idleText ? { text: idleText, lang } : null);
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
        setBoothSession(nextSession);
        setRemainingSeconds(verified.session.remaining_seconds);
        setCnicDigits("");
        setPhase("cnic");
        setFeedback(null);
        playEarcon("confirm");

        const boothDefault = buildVerifiedBoothDefaultNarration(lang, nextSession.voter);
        ttsEngine.setDefaultMessage(boothDefault, lang);
        const successMsg =
          lang === "ur"
            ? `فنگر پرنٹ کی تصدیق کامیاب ہو گئی۔ ${boothDefault}`
            : `Fingerprint verified successfully. ${boothDefault}`;
        ttsEngine.enqueue(successMsg, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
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

  const handleBoothLogout = async () => {
    const lang = languageRef.current;
    setLoggingOut(true);
    ttsEngine.enqueue(buildButtonClickScript("SIGN_OUT", lang), lang, {
      priority: "ACTION",
      interrupt: true,
    });
    try {
      await logoutVoterSession();
    } catch {
      // Ignore already-expired session errors during cleanup.
    } finally {
      setStoredVoterToken(null);
      setBoothSession(null);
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
  };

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

  const handleCnicInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    const lang = languageRef.current;
    if (event.code === "Tab") {
      event.preventDefault();
      handleToggleLanguage();
      return;
    }
    if (event.key === "F1") {
      event.preventDefault();
      setAssistantOpen((o) => !o);
      return;
    }
    if (event.code === "KeyR" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      handleRepeatNow();
      return;
    }
    if (event.code === "KeyH" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      booth.toggleHighContrast();
      playEarcon("tick");
      return;
    }
    if (event.code === "KeyM" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      handleToggleMic();
      return;
    }
    if (event.code === "Escape") {
      event.preventDefault();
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
      !/^[0-9-]$/.test(event.key) &&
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

  // Global keyboard capture so shortcuts and digits work even if focus shifted briefly
  useEffect(() => {
    function onWindowKeyDown(event: KeyboardEvent) {
      if (assistantOpenRef.current) return;
      if (event.target === cnicInputRef.current) return;
      if (event.code === "Tab") {
        event.preventDefault();
        handleToggleLanguage();
        return;
      }
      if (event.key === "F1") {
        event.preventDefault();
        setAssistantOpen((o) => !o);
        return;
      }
      if (event.code === "KeyR" && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        handleRepeatNow();
        return;
      }
      if (event.code === "KeyH" && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        booth.toggleHighContrast();
        playEarcon("tick");
        return;
      }
      if (event.code === "KeyM" && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        handleToggleMic();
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
        } else if (event.key.length === 1 && !/^[0-9-]$/.test(event.key)) {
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
    booth,
    focusAndScrollToCnic,
    handleCancelOrClear,
    handleRepeatNow,
    handleToggleLanguage,
    handleToggleMic,
    handleVerifyCnicAndFingerprint,
    ttsEngine,
  ]);

  // Spoken feedback helpers for every audio/zoom/mic control (blind-first zero-silence UX)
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

  // Wire voice command interpretation via /api/v1/ai/interpret/
  useEffect(() => {
    sttEngine.setCallbacks({
      onWakeWord: () => {
        setAssistantOpen(true);
      },
      onFinalTranscript: (transcript) => {
        const lang = languageRef.current;
        void (async () => {
          sttEngine.setProcessing(true);
          try {
            const res = await interpretVoiceUtterance({
              utterance: transcript,
              screen: "PRE_VOTING_LOGIN",
              language: lang,
            });
            const spoken = lang === "ur" ? res.spoken_feedback_ur : res.spoken_feedback_en;
            if (res.action === "REPEAT") {
              handleRepeatNow();
              return;
            }
            if (res.action === "OPEN_HELP" || res.action === "HELP") {
              setAssistantOpen(true);
            } else if (res.action === "BACK" || res.action === "CANCEL" || res.action === "CLEAR") {
              handleCancelOrClear();
              return;
            } else if (res.action === "CONFIRM" || res.action === "APPROVE") {
              void handleVerifyCnicAndFingerprint();
              return;
            } else if (res.action === "SWITCH_LANGUAGE") {
              handleToggleLanguage();
              return;
            }
            if (spoken) {
              ttsEngine.enqueue(spoken, lang, { priority: "ACTION", interrupt: true, coalesceKey: "stt-reply" });
            }
          } catch {
            // Silently ignore transient STT interpretation failures so typing stays uninterrupted
          } finally {
            sttEngine.setProcessing(false);
          }
        })();
      },
    });
  }, [handleCancelOrClear, handleRepeatNow, handleToggleLanguage, handleVerifyCnicAndFingerprint, sttEngine, ttsEngine]);

  const formattedCnic = formatCnicDisplay(cnicDigits);
  const electionClosed = guidanceLoaded && guidance !== null && !guidance.has_open_election;
  const progressPct = Math.round((cnicDigits.length / 13) * 100);

  return (
    <div
      data-contrast={booth.highContrast ? "high" : undefined}
      data-scale={String(booth.textScale)}
      data-reduced-motion={booth.reducedMotion ? "true" : undefined}
      className="ds-root ds-scaled flex min-h-screen flex-col bg-canvas text-ink"
    >
      <BoothHeader
        titleUr={guidance?.has_open_election ? guidance.election_title_ur || "قومی ای ووٹنگ سسٹم" : "قومی ای ووٹنگ سسٹم"}
        titleEn={guidance?.has_open_election ? guidance.election_title || "National E-Voting System" : "National E-Voting System"}
        language={language}
        onLanguageChange={switchToLanguage}
        highContrast={booth.highContrast}
        onToggleHighContrast={() => {
          const next = booth.toggleHighContrast();
          playEarcon("tick");
          const msg = isUrdu
            ? next
              ? "ہائی کنٹراسٹ موڈ آن ہو گیا۔"
              : "عام کلر موڈ بحال ہو گیا۔"
            : next
              ? "High contrast mode enabled."
              : "Standard contrast restored.";
          ttsEngine.enqueue(msg, language, { priority: "ACTION", interrupt: true, coalesceKey: "audio-ctrl" });
        }}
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
      />

      <main
        dir={isUrdu ? "rtl" : "ltr"}
        aria-label={isUrdu ? "ای ووٹنگ بوتھ" : "Accessible Voting Booth"}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-4 px-4 py-6 sm:px-6"
      >
        <motion.section
          variants={cardFadeVariants}
          initial="initial"
          animate="animate"
          className={cn(
            "w-full rounded-[var(--radius-card)] border border-hairline bg-card shadow-[var(--shadow-card)]",
            boothSession ? "max-w-2xl" : "max-w-[540px]",
          )}
        >
          {boothSession ? (
            <div className="space-y-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                <div>
                  <Badge tone="emerald" dot>
                    <span className={isUrdu ? "font-urdu-text text-xs leading-normal" : undefined}>
                      {isUrdu ? "تصدیق مکمل" : "Identity Verified"}
                    </span>
                  </Badge>
                  <h1
                    className={cn(
                      "mt-2 text-xl font-semibold tracking-[-0.015em] text-ink",
                      isUrdu && "font-urdu-text text-2xl",
                    )}
                  >
                    {isUrdu
                      ? `خوش آمدید، ${boothSession.voter.citizen_name}`
                      : `Welcome, ${boothSession.voter.citizen_name}`}
                  </h1>
                  <p className={cn("mt-1 text-sm text-ink-secondary", isUrdu && "font-urdu-text text-[15px]")}>
                    {isUrdu
                      ? "آپ کی شناختی کارڈ اور فنگر پرنٹ کی تصدیق مکمل ہو چکی ہے۔ آپ کا نجی ووٹنگ سیشن فعال ہے۔"
                      : "Your CNIC and fingerprint have been verified. Your private voting session is active."}
                  </p>
                </div>
                <CheckCircle2 className="size-6 shrink-0 text-success" />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3.5">
                  <div className={cn("text-xs text-ink-muted", isUrdu && "font-urdu-text text-sm leading-normal")}>
                    {isUrdu ? "قومی اسمبلی حلقہ" : "National Assembly"}
                  </div>
                  <div className="mt-1 text-lg font-semibold text-ink tabular-nums">
                    {boothSession.voter.na_constituency_code}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {boothSession.voter.na_polling_station_code ?? (isUrdu ? "تفویض شدہ" : "Assigned")}
                  </div>
                </div>

                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3.5">
                  <div className={cn("text-xs text-ink-muted", isUrdu && "font-urdu-text text-sm leading-normal")}>
                    {isUrdu ? "صوبائی اسمبلی حلقہ" : "Provincial Assembly"}
                  </div>
                  <div className="mt-1 text-lg font-semibold text-ink tabular-nums">
                    {boothSession.voter.pa_constituency_code}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {boothSession.voter.pa_polling_station_code ?? (isUrdu ? "تفویض شدہ" : "Assigned")}
                  </div>
                </div>

                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3.5">
                  <div className={cn("text-xs text-ink-muted", isUrdu && "font-urdu-text text-sm leading-normal")}>
                    {isUrdu ? "باقی وقت" : "Time Remaining"}
                  </div>
                  <div
                    dir="ltr"
                    className={cn(
                      "mt-1 text-lg font-semibold tabular-nums",
                      remainingSeconds < 120 ? "text-danger" : "text-brand",
                    )}
                  >
                    {formatCountdown(remainingSeconds)}
                  </div>
                  <div dir="ltr" className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {boothSession.voter.citizen_masked_cnic}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 border-t border-hairline pt-4">
                <Button variant="secondary" size="md" leftIcon={<Volume2 />} onClick={handleRepeatNow}>
                  <span className={isUrdu ? "font-urdu-text text-sm leading-normal" : undefined}>
                    {isUrdu ? "ہدایات دوبارہ سنیں (R)" : "Repeat Guidance (R)"}
                  </span>
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  loading={loggingOut}
                  leftIcon={<LogOut />}
                  onClick={() => void handleBoothLogout()}
                >
                  <span className={isUrdu ? "font-urdu-text text-sm leading-normal" : undefined}>
                    {loggingOut
                      ? isUrdu
                        ? "سیشن بند کیا جا رہا ہے..."
                        : "Closing session..."
                      : isUrdu
                        ? "ووٹنگ بوتھ بند کریں"
                        : "Sign Out of Booth"}
                  </span>
                </Button>
              </div>
            </div>
          ) : (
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
                    placeholder="35202-1111111-1"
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
          )}
        </motion.section>

        {/* Live TTS Subtitle Strip */}
        <div className={cn("w-full", boothSession ? "max-w-2xl" : "max-w-[540px]")}>
          <TtsCaptionStrip
            text={ttsSnap.currentText}
            isSpeaking={ttsSnap.isSpeaking}
            priority={ttsSnap.currentPriority}
            language={language}
            interimVoiceTranscript={sttSnap.interimTranscript}
          />
        </div>

        {/* Reactive ADR-022 Tactile Keyboard Bar */}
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
      </main>

      <VoiceAssistantSheet
        open={assistantOpen}
        onOpenChange={(open) => {
          setAssistantOpen(open);
          if (!open) {
            window.setTimeout(() => focusAndScrollToCnic(false), 30);
          }
        }}
        language={language}
        sttStatus={sttSnap.status}
        onToggleMic={() => sttEngine.toggleListening()}
        onSpeakReply={(reply, lang) => {
          ttsEngine.enqueue(reply, lang, { priority: "ACTION", interrupt: true });
        }}
      />
    </div>
  );
}
