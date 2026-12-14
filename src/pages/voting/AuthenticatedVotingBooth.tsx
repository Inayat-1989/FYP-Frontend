import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  buildAssemblyConfirmPrompt,
  buildBallotIntroNarration,
  buildCandidateFullReadout,
  buildCandidateSelectedDraftScript,
  buildFinalCombinedReviewScript,
  buildVoteCastSuccessScript,
  buildVoterDashboardNarration,
  type BallotCandidateSpeechInput,
} from "@/accessibility/boothScripts";
import { playEarcon } from "@/accessibility/earcons";
import type { TtsLanguage } from "@/accessibility/tts";
import type { TtsQueueEngine } from "@/accessibility/ttsEngine";
import { interpretVoiceUtterance, type AiScreenName } from "@/api/ai";
import { ApiError } from "@/api/client";
import {
  authorizeBlindBallot,
  castAnonymousBallot,
  fetchVoterBallotsMe,
  updateVoterParticipationProgress,
  type AssemblyBallot,
  type AssemblyType,
  type NumberedBallotCandidate,
  type VoterBallotsOverview,
} from "@/api/voting";
import { BallotProgressBar, type AssemblyVoteStatus, type BoothProgressStep } from "@/components/booth/BallotProgressBar";
import { Button } from "@/components/ui/Button";
import {
  blindBallotToken,
  cryptoShuffle,
  generateRandomBallotToken,
  unblindBallotSignature,
} from "@/lib/blindCrypto";
import { cn } from "@/lib/cn";
import { BallotSelectionView } from "@/pages/voting/BallotSelectionView";
import { FinalReviewCastView } from "@/pages/voting/FinalReviewCastView";
import { VoterDashboardView } from "@/pages/voting/VoterDashboardView";
import { VoteReceiptView } from "@/pages/voting/VoteReceiptView";

export type VoterBoothStep =
  | "DASHBOARD"
  | "NA_BALLOT"
  | "NA_CONFIRM"
  | "PA_BALLOT"
  | "PA_CONFIRM"
  | "FINAL_REVIEW"
  | "RECEIPT";

export interface AuthenticatedVotingBoothHandle {
  handleVoiceUtterance: (utterance: string) => Promise<void>;
  repeatCurrentScreen: () => void;
}

export interface AuthenticatedVotingBoothProps {
  language: TtsLanguage;
  highContrast: boolean;
  ttsEngine: TtsQueueEngine;
  remainingSeconds: number;
  assistantOpen: boolean;
  onScreenChange?: (screen: AiScreenName) => void;
  onOpenAssistant: () => void;
  onToggleLanguage: () => void;
  onLogout: (silent?: boolean) => Promise<void>;
  loggingOut: boolean;
}

function toSpeechInput(c: NumberedBallotCandidate): BallotCandidateSpeechInput {
  return {
    displayNumber: c.display_number,
    fullNameEn: c.full_name,
    fullNameUr: c.full_name_ur,
    partyNameEn: c.party_name,
    partyNameUr: c.party_name_ur,
    symbolNameEn: c.symbol_name,
    symbolNameUr: c.symbol_name_ur,
  };
}

function resolveFriendlyError(err: unknown, lang: TtsLanguage): string {
  if (err instanceof ApiError) {
    const details = err.details && typeof err.details === "object" ? (err.details as Record<string, unknown>) : null;
    if (lang === "ur" && typeof details?.accessible_message_ur === "string" && details.accessible_message_ur.trim()) {
      return details.accessible_message_ur;
    }
    if (lang === "en" && typeof details?.accessible_message_en === "string" && details.accessible_message_en.trim()) {
      return details.accessible_message_en;
    }
    return err.accessibleMessage;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return lang === "ur"
    ? "ووٹنگ کے دوران خرابی پیش آئی۔ براہ کرم دوبارہ کوشش کریں۔"
    : "Something went wrong while processing your ballot. Please try again.";
}

export const AuthenticatedVotingBooth = forwardRef<AuthenticatedVotingBoothHandle, AuthenticatedVotingBoothProps>(
  function AuthenticatedVotingBooth(
    {
      language,
      highContrast,
      ttsEngine,
      remainingSeconds,
      assistantOpen,
      onScreenChange,
      onOpenAssistant,
      onToggleLanguage,
      onLogout,
      loggingOut,
    },
    ref,
  ) {
    const isUrdu = language === "ur";
    const languageRef = useRef<TtsLanguage>(language);
    languageRef.current = language;

    const [overview, setOverview] = useState<VoterBallotsOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Strictly in-memory per-session shuffled candidate lists & selections (ZERO sessionStorage)
    const [naCandidates, setNaCandidates] = useState<NumberedBallotCandidate[]>([]);
    const [paCandidates, setPaCandidates] = useState<NumberedBallotCandidate[]>([]);
    const [naSelectedId, setNaSelectedId] = useState<string | null>(null);
    const [paSelectedId, setPaSelectedId] = useState<string | null>(null);
    const [naStatus, setNaStatus] = useState<AssemblyVoteStatus>("PENDING");
    const [paStatus, setPaStatus] = useState<AssemblyVoteStatus>("PENDING");

    const [step, setStep] = useState<VoterBoothStep>("DASHBOARD");
    const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);

    useEffect(() => {
      const mapped: AiScreenName =
        step === "DASHBOARD"
          ? "DASHBOARD"
          : step === "NA_BALLOT"
            ? "NA_BALLOT"
            : step === "PA_BALLOT"
              ? "PA_BALLOT"
              : step === "NA_CONFIRM" || step === "PA_CONFIRM"
                ? "CONFIRMATION"
                : step === "FINAL_REVIEW"
                  ? "FINAL_REVIEW"
                  : "RECEIPT";
      onScreenChange?.(mapped);
    }, [onScreenChange, step]);

    const [casting, setCasting] = useState(false);
    const [castingStageText, setCastingStageText] = useState<string | null>(null);
    const [castError, setCastError] = useState<string | null>(null);

    // Token incremented whenever sequential candidate narration must be interrupted
    const narrationRunIdRef = useRef(0);

    const naSelected = useMemo(
      () => naCandidates.find((c) => c.id === naSelectedId) ?? null,
      [naCandidates, naSelectedId],
    );
    const paSelected = useMemo(
      () => paCandidates.find((c) => c.id === paSelectedId) ?? null,
      [paCandidates, paSelectedId],
    );

    const cancelSequentialNarration = useCallback(() => {
      narrationRunIdRef.current += 1;
      setSpeakingIndex(null);
    }, []);

    // Load voter's NA & PA ballots once on mount and cryptographically shuffle candidates 1..N
    const loadBallots = useCallback(async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await fetchVoterBallotsMe();
        setOverview(data);

        const mapCandidates = (ballot: AssemblyBallot): NumberedBallotCandidate[] => {
          if (ballot.randomized_for_session && ballot.candidates.every((c) => typeof c.display_number === "number")) {
            return ballot.candidates.map((cand, idx) => ({
              ...cand,
              display_number: cand.display_number ?? idx + 1,
            }));
          }
          return cryptoShuffle(ballot.candidates).map((cand, idx) => ({
            ...cand,
            display_number: idx + 1,
          }));
        };

        const shuffledNa = mapCandidates(data.national_ballot);
        const shuffledPa = mapCandidates(data.provincial_ballot);

        setNaCandidates(shuffledNa);
        setPaCandidates(shuffledPa);
        setNaStatus(data.already_voted_na ? "CAST" : "PENDING");
        setPaStatus(data.already_voted_pa ? "CAST" : "PENDING");
      } catch (err) {
        const currentLang = languageRef.current;
        const msg = resolveFriendlyError(err, currentLang);
        setLoadError(msg);
        ttsEngine.enqueue(msg, currentLang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
      } finally {
        setLoading(false);
      }
    }, [ttsEngine]);

    useEffect(() => {
      void loadBallots();
      return () => {
        narrationRunIdRef.current += 1;
      };
    }, [loadBallots]);

    // Sequential interruptible candidate readout (1..N) with live visual highlight
    const startSequentialBallotReadout = useCallback(
      (assemblyType: AssemblyType, constituencyCode: string, list: NumberedBallotCandidate[], lang: TtsLanguage) => {
        narrationRunIdRef.current += 1;
        const runId = narrationRunIdRef.current;
        setSpeakingIndex(null);

        const intro = buildBallotIntroNarration({
          lang,
          assemblyType,
          constituencyCode,
          candidateCount: list.length,
        });
        ttsEngine.setDefaultMessage(intro, lang);
        ttsEngine.enqueue(intro, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: false });

        // Queue each candidate sequentially using a lightweight subscriber chain so visual highlight tracks audio
        let nextIdx = 0;
        let waitingForIdle = true;

        const unsubscribe = ttsEngine.subscribe((snap) => {
          if (narrationRunIdRef.current !== runId) {
            unsubscribe();
            return;
          }
          if (waitingForIdle && !snap.isSpeaking && snap.queueLength === 0) {
            if (nextIdx >= list.length) {
              setSpeakingIndex(null);
              unsubscribe();
              return;
            }
            const currentIdx = nextIdx;
            const candidate = list[currentIdx];
            nextIdx += 1;
            waitingForIdle = false;

            window.setTimeout(() => {
              if (narrationRunIdRef.current !== runId) {
                unsubscribe();
                return;
              }
              setSpeakingIndex(currentIdx);
              ttsEngine.enqueue(buildCandidateFullReadout(toSpeechInput(candidate), lang), lang, {
                priority: "ACTION",
              });
              waitingForIdle = true;
            }, 650);
          }
        });
      },
      [ttsEngine],
    );

    // Speak screen-specific background narration whenever step or language changes
    const speakCurrentStep = useCallback(
      (targetStep: VoterBoothStep, lang: TtsLanguage) => {
        if (!overview) return;
        cancelSequentialNarration();

        if (targetStep === "DASHBOARD") {
          const text = buildVoterDashboardNarration({
            lang,
            electionTitleEn: overview.election_title,
            electionTitleUr: overview.election_title_ur,
            naCode: overview.national_ballot.constituency_code,
            paCode: overview.provincial_ballot.constituency_code,
            naDone: naStatus === "CAST",
            paDone: paStatus === "CAST",
          });
          ttsEngine.setDefaultMessage(text, lang);
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: false });
          return;
        }

        if (targetStep === "NA_BALLOT") {
          startSequentialBallotReadout("NATIONAL", overview.national_ballot.constituency_code, naCandidates, lang);
          return;
        }

        if (targetStep === "NA_CONFIRM" && naSelected) {
          const text = buildAssemblyConfirmPrompt(toSpeechInput(naSelected), "NATIONAL", lang);
          ttsEngine.setDefaultMessage(text, lang);
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
          return;
        }

        if (targetStep === "PA_BALLOT") {
          startSequentialBallotReadout("PROVINCIAL", overview.provincial_ballot.constituency_code, paCandidates, lang);
          return;
        }

        if (targetStep === "PA_CONFIRM" && paSelected) {
          const text = buildAssemblyConfirmPrompt(toSpeechInput(paSelected), "PROVINCIAL", lang);
          ttsEngine.setDefaultMessage(text, lang);
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
          return;
        }

        if (targetStep === "FINAL_REVIEW") {
          const text = buildFinalCombinedReviewScript({
            lang,
            naCandidate: naSelected ? toSpeechInput(naSelected) : null,
            paCandidate: paSelected ? toSpeechInput(paSelected) : null,
            naAlreadyCast: naStatus === "CAST",
            paAlreadyCast: paStatus === "CAST",
          });
          ttsEngine.setDefaultMessage(text, lang);
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
          return;
        }

        if (targetStep === "RECEIPT") {
          const text = buildVoteCastSuccessScript(lang);
          ttsEngine.setDefaultMessage(text, lang);
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
        }
      },
      [
        cancelSequentialNarration,
        naCandidates,
        naSelected,
        naStatus,
        overview,
        paCandidates,
        paSelected,
        paStatus,
        startSequentialBallotReadout,
        ttsEngine,
      ],
    );

    useEffect(() => {
      if (!loading && overview) {
        speakCurrentStep(step, language);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, language, loading, Boolean(overview)]);

    // Navigation & Selection Handlers
    const handleStartVoting = useCallback(() => {
      cancelSequentialNarration();
      playEarcon("confirm");
      if (naStatus !== "CAST") {
        setStep("NA_BALLOT");
      } else if (paStatus !== "CAST") {
        setStep("PA_BALLOT");
      }
    }, [cancelSequentialNarration, naStatus, paStatus]);

    const handleSelectCandidate = useCallback(
      (assembly: AssemblyType, candidate: NumberedBallotCandidate) => {
        cancelSequentialNarration();
        playEarcon("tick");
        if (assembly === "NATIONAL") {
          setNaSelectedId(candidate.id);
          if (naStatus !== "CAST") {
            setNaStatus("DRAFT");
            void updateVoterParticipationProgress("NATIONAL", "DRAFT").catch(() => undefined);
          }
        } else {
          setPaSelectedId(candidate.id);
          if (paStatus !== "CAST") {
            setPaStatus("DRAFT");
            void updateVoterParticipationProgress("PROVINCIAL", "DRAFT").catch(() => undefined);
          }
        }
        const spoken = buildCandidateSelectedDraftScript(toSpeechInput(candidate), assembly, language);
        ttsEngine.enqueue(spoken, language, { priority: "ACTION", interrupt: true, rememberAsLatest: true });
      },
      [cancelSequentialNarration, language, naStatus, paStatus, ttsEngine],
    );

    const handleAdvanceFromBallot = useCallback(
      (assembly: AssemblyType) => {
        cancelSequentialNarration();
        if (assembly === "NATIONAL") {
          if (!naSelected) {
            playEarcon("error");
            ttsEngine.enqueue(
              isUrdu ? "براہ کرم پہلے کسی امیدوار کا نمبر منتخب کریں۔" : "Please select a candidate number first.",
              language,
              { priority: "CRITICAL", interrupt: true },
            );
            return;
          }
          playEarcon("confirm");
          setStep("NA_CONFIRM");
        } else {
          if (!paSelected) {
            playEarcon("error");
            ttsEngine.enqueue(
              isUrdu ? "براہ کرم پہلے کسی امیدوار کا نمبر منتخب کریں۔" : "Please select a candidate number first.",
              language,
              { priority: "CRITICAL", interrupt: true },
            );
            return;
          }
          playEarcon("confirm");
          setStep("PA_CONFIRM");
        }
      },
      [cancelSequentialNarration, isUrdu, language, naSelected, paSelected, ttsEngine],
    );

    const handleConfirmAssembly = useCallback(
      (assembly: AssemblyType) => {
        cancelSequentialNarration();
        playEarcon("confirm");
        if (assembly === "NATIONAL") {
          setNaStatus("CONFIRMED");
          void updateVoterParticipationProgress("NATIONAL", "CONFIRMED").catch(() => undefined);
          if (paStatus === "CAST") {
            setStep("FINAL_REVIEW");
          } else {
            setStep("PA_BALLOT");
          }
        } else {
          setPaStatus("CONFIRMED");
          void updateVoterParticipationProgress("PROVINCIAL", "CONFIRMED").catch(() => undefined);
          setStep("FINAL_REVIEW");
        }
      },
      [cancelSequentialNarration, paStatus],
    );

    const handleBack = useCallback(() => {
      cancelSequentialNarration();
      playEarcon("tick");
      setCastError(null);
      switch (step) {
        case "NA_BALLOT":
          setStep("DASHBOARD");
          break;
        case "NA_CONFIRM":
          setStep("NA_BALLOT");
          break;
        case "PA_BALLOT":
          setStep(naStatus === "CAST" ? "DASHBOARD" : "NA_BALLOT");
          break;
        case "PA_CONFIRM":
          setStep("PA_BALLOT");
          break;
        case "FINAL_REVIEW":
          setStep(paStatus === "CAST" ? "NA_BALLOT" : "PA_BALLOT");
          break;
        default:
          break;
      }
    }, [cancelSequentialNarration, naStatus, paStatus, step]);

    const handleJumpStep = useCallback(
      (target: BoothProgressStep) => {
        if (casting) return;
        cancelSequentialNarration();
        setCastError(null);
        if (target === "NA" && naStatus !== "CAST") setStep("NA_BALLOT");
        if (target === "PA" && paStatus !== "CAST") setStep("PA_BALLOT");
        if (target === "FINAL") setStep("FINAL_REVIEW");
      },
      [cancelSequentialNarration, casting, naStatus, paStatus],
    );

    // Execute real 2048-bit RSA Blind-Signing -> Unblinding -> Unauthenticated Anonymous Cast (ADR-012)
    const castSingleAssembly = useCallback(
      async (ballot: AssemblyBallot, candidateId: string): Promise<void> => {
        const tokenHex = generateRandomBallotToken();
        const { blindedTokenHex, blindingFactorHex } = await blindBallotToken({
          tokenHex,
          publicModulusHex: ballot.signing_public_key.public_modulus_hex,
          publicExponent: ballot.signing_public_key.public_exponent,
        });

        const authResp = await authorizeBlindBallot(ballot.assembly_type, blindedTokenHex);
        const unblindedSignatureHex = unblindBallotSignature({
          blindedSignatureHex: authResp.blinded_signature_hex,
          blindingFactorHex,
          publicModulusHex: ballot.signing_public_key.public_modulus_hex,
        });

        await castAnonymousBallot({
          election_constituency: ballot.election_constituency_id,
          election_candidate: candidateId,
          token_hex: tokenHex,
          unblinded_signature_hex: unblindedSignatureHex,
        });
      },
      [],
    );

    const handleCastFinal = useCallback(async () => {
      if (!overview || casting) return;
      cancelSequentialNarration();
      setCastError(null);
      setCasting(true);

      try {
        if (naStatus !== "CAST" && naSelected) {
          const msg = isUrdu
            ? "قومی اسمبلی کا خفیہ ووٹ محفوظ طریقے سے کاسٹ کیا جا رہا ہے..."
            : "Securing and casting your anonymous National Assembly ballot...";
          setCastingStageText(msg);
          ttsEngine.enqueue(msg, language, { priority: "CRITICAL", interrupt: true });
          await castSingleAssembly(overview.national_ballot, naSelected.id);
          setNaStatus("CAST");
        }

        if (paStatus !== "CAST" && paSelected) {
          const msg = isUrdu
            ? "صوبائی اسمبلی کا خفیہ ووٹ محفوظ طریقے سے کاسٹ کیا جا رہا ہے..."
            : "Securing and casting your anonymous Provincial Assembly ballot...";
          setCastingStageText(msg);
          ttsEngine.enqueue(msg, language, { priority: "CRITICAL", interrupt: true });
          await castSingleAssembly(overview.provincial_ballot, paSelected.id);
          setPaStatus("CAST");
        }

        // Wipe in-memory candidate selections immediately after casting for maximum privacy
        setNaSelectedId(null);
        setPaSelectedId(null);
        setCastingStageText(null);
        playEarcon("confirm");
        setStep("RECEIPT");
      } catch (err) {
        const msg = resolveFriendlyError(err, language);
        setCastError(msg);
        setCastingStageText(null);
        playEarcon("error");
        ttsEngine.enqueue(msg, language, { priority: "CRITICAL", interrupt: true, rememberAsLatest: true });
      } finally {
        setCasting(false);
      }
    }, [
      cancelSequentialNarration,
      casting,
      castSingleAssembly,
      isUrdu,
      language,
      naSelected,
      naStatus,
      overview,
      paSelected,
      paStatus,
      ttsEngine,
    ]);

    const handleFinishAndExit = useCallback(() => {
      cancelSequentialNarration();
      setNaSelectedId(null);
      setPaSelectedId(null);
      void onLogout(true);
    }, [cancelSequentialNarration, onLogout]);

    const handleAutoLogoutCountdownCue = useCallback(
      (secondsLeft: number) => {
        playEarcon("tick");
        const msg =
          language === "ur"
            ? `${secondsLeft} سیکنڈ میں خودکار لاگ آؤٹ ہو جائے گا۔`
            : `Signing out automatically in ${secondsLeft} seconds.`;
        ttsEngine.enqueue(msg, language, { priority: "ACTION", interrupt: true, coalesceKey: "auto-logout-cue" });
      },
      [language, ttsEngine],
    );

    // Global Keyboard Navigation across all authenticated voter screens
    useEffect(() => {
      if (assistantOpen || loading || !overview) return;

      function onKeyDown(event: KeyboardEvent) {
        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

        const key = event.key;

        if (key === "Escape") {
          event.preventDefault();
          if (step === "RECEIPT" || (step === "DASHBOARD" && naStatus === "CAST" && paStatus === "CAST")) {
            handleFinishAndExit();
          } else if (step !== "DASHBOARD" && !casting) {
            handleBack();
          }
          return;
        }

        if ((key === "l" || key === "L") && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          if (!casting) {
            handleFinishAndExit();
          }
          return;
        }

        if (key === "Enter" || key === " ") {
          // Don't hijack Space/Enter if focus is already on a button (browser click handles it cleanly)
          if (target?.tagName === "BUTTON") return;
          event.preventDefault();
          if (step === "DASHBOARD") {
            if (naStatus === "CAST" && paStatus === "CAST") {
              handleFinishAndExit();
            } else {
              handleStartVoting();
            }
          } else if (step === "NA_BALLOT") {
            handleAdvanceFromBallot("NATIONAL");
          } else if (step === "NA_CONFIRM") {
            handleConfirmAssembly("NATIONAL");
          } else if (step === "PA_BALLOT") {
            handleAdvanceFromBallot("PROVINCIAL");
          } else if (step === "PA_CONFIRM") {
            handleConfirmAssembly("PROVINCIAL");
          } else if (step === "FINAL_REVIEW" && !casting) {
            void handleCastFinal();
          } else if (step === "RECEIPT") {
            handleFinishAndExit();
          }
          return;
        }

        // Ballot candidate selection via digits 1..9 or ArrowUp / ArrowDown
        if (step === "NA_BALLOT" || step === "PA_BALLOT") {
          const assembly: AssemblyType = step === "NA_BALLOT" ? "NATIONAL" : "PROVINCIAL";
          const list = assembly === "NATIONAL" ? naCandidates : paCandidates;
          const currentId = assembly === "NATIONAL" ? naSelectedId : paSelectedId;

          if (/^[1-9]$/.test(key)) {
            const num = Number(key);
            const match = list.find((c) => c.display_number === num);
            if (match) {
              event.preventDefault();
              handleSelectCandidate(assembly, match);
            }
            return;
          }

          if ((key === "ArrowDown" || key === "ArrowUp") && list.length > 0) {
            event.preventDefault();
            const currentIdx = list.findIndex((c) => c.id === currentId);
            const nextIdx =
              key === "ArrowDown"
                ? currentIdx < 0
                  ? 0
                  : (currentIdx + 1) % list.length
                : currentIdx <= 0
                  ? list.length - 1
                  : currentIdx - 1;
            handleSelectCandidate(assembly, list[nextIdx]);
          }
        }
      }

      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [
      assistantOpen,
      casting,
      handleAdvanceFromBallot,
      handleBack,
      handleCastFinal,
      handleConfirmAssembly,
      handleFinishAndExit,
      handleSelectCandidate,
      handleStartVoting,
      language,
      loading,
      naCandidates,
      naSelectedId,
      naStatus,
      overview,
      paCandidates,
      paSelectedId,
      paStatus,
      speakCurrentStep,
      step,
    ]);

    // AI Brain Voice Command Routing for all authenticated voter screens
    const handleVoiceUtterance = useCallback(
      async (utterance: string) => {
        if (!overview || casting) return;
        const lower = utterance.trim().toLowerCase();

        // Fast-path for Dashboard ("vote now" / "start" / "ووٹ دیں" / "شروع")
        if (step === "DASHBOARD") {
          if (
            lower.includes("vote") ||
            lower.includes("start") ||
            lower.includes("begin") ||
            lower.includes("ووٹ") ||
            lower.includes("شروع")
          ) {
            if (!(naStatus === "CAST" && paStatus === "CAST")) {
              handleStartVoting();
              return;
            }
          }
        }

        const aiScreen: AiScreenName =
          step === "DASHBOARD"
            ? "DASHBOARD"
            : step === "NA_BALLOT"
              ? "NA_BALLOT"
              : step === "PA_BALLOT"
                ? "PA_BALLOT"
                : step === "NA_CONFIRM" || step === "PA_CONFIRM"
                  ? "CONFIRMATION"
                  : step === "FINAL_REVIEW"
                    ? "FINAL_REVIEW"
                    : "RECEIPT";

        const optionCount =
          step === "NA_BALLOT" ? naCandidates.length : step === "PA_BALLOT" ? paCandidates.length : undefined;

        try {
          const result = await interpretVoiceUtterance({
            utterance,
            screen: aiScreen,
            language,
            option_count: optionCount,
          });

          switch (result.action) {
            case "SELECT_OPTION": {
              const optionNum = Number(result.payload?.option_number ?? result.payload?.number);
              if (step === "NA_BALLOT" || step === "PA_BALLOT") {
                const assembly: AssemblyType = step === "NA_BALLOT" ? "NATIONAL" : "PROVINCIAL";
                const list = assembly === "NATIONAL" ? naCandidates : paCandidates;
                const match = list.find((c) => c.display_number === optionNum);
                if (match) {
                  handleSelectCandidate(assembly, match);
                } else {
                  playEarcon("error");
                  ttsEngine.enqueue(
                    isUrdu
                      ? `نمبر ${optionNum} فہرست میں موجود نہیں۔ براہ کرم 1 سے ${list.length} کے درمیان نمبر بولیں۔`
                      : `Number ${optionNum} is not on this ballot. Please say a number between 1 and ${list.length}.`,
                    language,
                    { priority: "CRITICAL", interrupt: true },
                  );
                }
              }
              break;
            }
            case "NEXT":
            case "PREVIOUS": {
              if (step === "NA_BALLOT" || step === "PA_BALLOT") {
                const assembly: AssemblyType = step === "NA_BALLOT" ? "NATIONAL" : "PROVINCIAL";
                const list = assembly === "NATIONAL" ? naCandidates : paCandidates;
                const currentId = assembly === "NATIONAL" ? naSelectedId : paSelectedId;
                if (list.length > 0) {
                  const currentIdx = list.findIndex((c) => c.id === currentId);
                  const nextIdx =
                    result.action === "NEXT"
                      ? currentIdx < 0
                        ? 0
                        : (currentIdx + 1) % list.length
                      : currentIdx <= 0
                        ? list.length - 1
                        : currentIdx - 1;
                  handleSelectCandidate(assembly, list[nextIdx]);
                }
              }
              break;
            }
            case "CONFIRM": {
              if (step === "DASHBOARD" && !(naStatus === "CAST" && paStatus === "CAST")) {
                handleStartVoting();
              } else if (step === "NA_BALLOT") {
                handleAdvanceFromBallot("NATIONAL");
              } else if (step === "NA_CONFIRM") {
                handleConfirmAssembly("NATIONAL");
              } else if (step === "PA_BALLOT") {
                handleAdvanceFromBallot("PROVINCIAL");
              } else if (step === "PA_CONFIRM") {
                handleConfirmAssembly("PROVINCIAL");
              } else if (step === "FINAL_REVIEW") {
                void handleCastFinal();
              } else if (step === "RECEIPT") {
                handleFinishAndExit();
              }
              break;
            }
            case "BACK": {
              if (step !== "DASHBOARD" && step !== "RECEIPT") {
                handleBack();
              }
              break;
            }
            case "REPEAT": {
              speakCurrentStep(step, language);
              break;
            }
            case "OPEN_ASSISTANT": {
              onOpenAssistant();
              break;
            }
            case "TOGGLE_LANGUAGE": {
              onToggleLanguage();
              break;
            }
            case "LOGOUT": {
              void onLogout();
              break;
            }
            default: {
              const fb = isUrdu ? result.spoken_feedback_ur : result.spoken_feedback_en;
              if (fb) {
                ttsEngine.enqueue(fb, language, { priority: "ACTION", interrupt: true });
              }
              break;
            }
          }
        } catch {
          // Graceful fallback: stay silent on transient network errors so voter isn't disrupted
        }
      },
      [
        casting,
        handleAdvanceFromBallot,
        handleBack,
        handleCastFinal,
        handleConfirmAssembly,
        handleFinishAndExit,
        handleSelectCandidate,
        handleStartVoting,
        isUrdu,
        language,
        naCandidates,
        naSelectedId,
        naStatus,
        onLogout,
        onOpenAssistant,
        onToggleLanguage,
        overview,
        paCandidates,
        paSelectedId,
        paStatus,
        speakCurrentStep,
        step,
        ttsEngine,
      ],
    );

    useImperativeHandle(
      ref,
      () => ({
        handleVoiceUtterance,
        repeatCurrentScreen: () => speakCurrentStep(step, language),
      }),
      [handleVoiceUtterance, language, speakCurrentStep, step],
    );

    if (loading) {
      return (
        <div className="flex w-full items-center justify-center rounded-[var(--radius-card)] border border-hairline bg-card p-12 text-ink-secondary">
          <Loader2 className="mr-2 size-5 animate-spin text-brand" />
          <span className={cn("text-sm font-medium", isUrdu && "font-urdu-text text-base")}>
            {isUrdu ? "آپ کے حلقے کے بیلٹ پیپر لوڈ ہو رہے ہیں..." : "Loading your constituency ballots..."}
          </span>
        </div>
      );
    }

    if (loadError || !overview) {
      return (
        <div
          role="alert"
          className="flex w-full flex-col items-center gap-4 rounded-[var(--radius-card)] border border-danger/30 bg-card p-8 text-center"
        >
          <AlertCircle className="size-8 text-danger" />
          <p className={cn("text-sm font-medium text-ink", isUrdu && "font-urdu-text text-base")}>
            {loadError ?? (isUrdu ? "بیلٹ پیپر لوڈ نہیں ہو سکے۔" : "Unable to load your ballots.")}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="primary" size="md" leftIcon={<RefreshCw />} onClick={() => void loadBallots()}>
              {isUrdu ? "دوبارہ کوشش کریں" : "Retry"}
            </Button>
            <Button variant="secondary" size="md" onClick={() => void onLogout()}>
              {isUrdu ? "لاگ آؤٹ" : "Sign Out"}
            </Button>
          </div>
        </div>
      );
    }

    const activeProgressStep: BoothProgressStep | null =
      step === "NA_BALLOT" || step === "NA_CONFIRM"
        ? "NA"
        : step === "PA_BALLOT" || step === "PA_CONFIRM"
          ? "PA"
          : step === "FINAL_REVIEW"
            ? "FINAL"
            : null;

    return (
      <div className="flex w-full flex-col gap-4">
        {activeProgressStep ? (
          <BallotProgressBar
            language={language}
            activeStep={activeProgressStep}
            naStatus={naStatus}
            paStatus={paStatus}
            remainingSeconds={remainingSeconds}
            highContrast={highContrast}
            onJumpToStep={handleJumpStep}
          />
        ) : null}

        {step === "DASHBOARD" ? (
          <VoterDashboardView
            language={language}
            highContrast={highContrast}
            overview={overview}
            naStatus={naStatus}
            paStatus={paStatus}
            remainingSeconds={remainingSeconds}
            onStartVoting={handleStartVoting}
            onRepeat={() => speakCurrentStep("DASHBOARD", language)}
            onLogout={handleFinishAndExit}
            onCountdownCue={handleAutoLogoutCountdownCue}
            loggingOut={loggingOut}
          />
        ) : null}

        {step === "NA_BALLOT" || step === "NA_CONFIRM" ? (
          <BallotSelectionView
            language={language}
            highContrast={highContrast}
            assemblyType="NATIONAL"
            constituencyCode={overview.national_ballot.constituency_code}
            constituencyName={overview.national_ballot.constituency_name}
            constituencyNameUr={overview.national_ballot.constituency_name_ur}
            candidates={naCandidates}
            selectedCandidateId={naSelectedId}
            speakingIndex={speakingIndex}
            confirming={step === "NA_CONFIRM"}
            onSelectCandidate={(cand) => handleSelectCandidate("NATIONAL", cand)}
            onPrimaryAction={() =>
              step === "NA_CONFIRM" ? handleConfirmAssembly("NATIONAL") : handleAdvanceFromBallot("NATIONAL")
            }
            onBack={handleBack}
            onRepeat={() => speakCurrentStep(step, language)}
          />
        ) : null}

        {step === "PA_BALLOT" || step === "PA_CONFIRM" ? (
          <BallotSelectionView
            language={language}
            highContrast={highContrast}
            assemblyType="PROVINCIAL"
            constituencyCode={overview.provincial_ballot.constituency_code}
            constituencyName={overview.provincial_ballot.constituency_name}
            constituencyNameUr={overview.provincial_ballot.constituency_name_ur}
            candidates={paCandidates}
            selectedCandidateId={paSelectedId}
            speakingIndex={speakingIndex}
            confirming={step === "PA_CONFIRM"}
            onSelectCandidate={(cand) => handleSelectCandidate("PROVINCIAL", cand)}
            onPrimaryAction={() =>
              step === "PA_CONFIRM" ? handleConfirmAssembly("PROVINCIAL") : handleAdvanceFromBallot("PROVINCIAL")
            }
            onBack={handleBack}
            onRepeat={() => speakCurrentStep(step, language)}
          />
        ) : null}

        {step === "FINAL_REVIEW" ? (
          <FinalReviewCastView
            language={language}
            highContrast={highContrast}
            naConstituencyCode={overview.national_ballot.constituency_code}
            paConstituencyCode={overview.provincial_ballot.constituency_code}
            naCandidate={naSelected}
            paCandidate={paSelected}
            naAlreadyCast={naStatus === "CAST"}
            paAlreadyCast={paStatus === "CAST"}
            casting={casting}
            castingStageText={castingStageText}
            errorText={castError}
            onEditNA={() => {
              cancelSequentialNarration();
              setCastError(null);
              setStep("NA_BALLOT");
            }}
            onEditPA={() => {
              cancelSequentialNarration();
              setCastError(null);
              setStep("PA_BALLOT");
            }}
            onBack={handleBack}
            onRepeat={() => speakCurrentStep("FINAL_REVIEW", language)}
            onCastFinal={() => void handleCastFinal()}
          />
        ) : null}

        {step === "RECEIPT" ? (
          <VoteReceiptView
            language={language}
            highContrast={highContrast}
            onExitNow={handleFinishAndExit}
            onRepeat={() => speakCurrentStep("RECEIPT", language)}
            onCountdownCue={handleAutoLogoutCountdownCue}
          />
        ) : null}
      </div>
    );
  },
);
