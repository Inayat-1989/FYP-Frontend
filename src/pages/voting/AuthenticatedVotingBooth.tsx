import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  buildAssemblyConfirmPrompt,
  buildAuthenticatedRepeatingGuidanceScript,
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
import { routeVoiceUtterance, type AiScreenName } from "@/api/ai";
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
import { resolveBilingualError } from "@/lib/bilingualErrors";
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
  justVerified?: boolean;
  onScreenChange?: (screen: AiScreenName) => void;
  onOpenAssistant: () => void;
  onRecordAssistantExchange?: (userText: string, replyText: string, refusedPartisan?: boolean) => void;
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

export const AuthenticatedVotingBooth = forwardRef<AuthenticatedVotingBoothHandle, AuthenticatedVotingBoothProps>(
  function AuthenticatedVotingBooth(
    {
      language,
      highContrast,
      ttsEngine,
      remainingSeconds,
      assistantOpen,
      justVerified = false,
      onScreenChange,
      onOpenAssistant,
      onRecordAssistantExchange,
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
    // Optional bilingual auto-resume prefix spoken once when smart routing jumps directly to a pending step (EVOT-92)
    const resumeCueRef = useRef<{ en: string; ur: string } | null>(null);
    const verifiedWelcomePendingRef = useRef(justVerified);
    const hasAutoRoutedRef = useRef(false);
    // Session timer urgent warning markers (P1_URGENT + REQUEUE_ON_PREEMPT so warnings never vanish)
    const warned120Ref = useRef(false);
    const warned30Ref = useRef(false);

    useEffect(() => {
      if (remainingSeconds <= 0 || step === "RECEIPT") return;
      if (remainingSeconds <= 120 && remainingSeconds > 30 && !warned120Ref.current) {
        warned120Ref.current = true;
        const lang = languageRef.current;
        const msg =
          lang === "ur"
            ? "توجہ فرمائیں: آپ کے ووٹنگ سیشن میں دو منٹ باقی ہیں۔"
            : "Attention: Two minutes remaining in your voting session.";
        ttsEngine.enqueue(msg, lang, {
          priority: "P1_URGENT",
          persistence: "REQUEUE_ON_PREEMPT",
          coalesceKey: "session-timer-warn",
        });
      } else if (remainingSeconds <= 30 && !warned30Ref.current) {
        warned30Ref.current = true;
        const lang = languageRef.current;
        const msg =
          lang === "ur"
            ? "فوری توجہ: آپ کے ووٹنگ سیشن میں صرف تیس سیکنڈ باقی ہیں۔ براہ کرم اپنا ووٹ مکمل کریں۔"
            : "Urgent notice: Only thirty seconds remaining in your voting session. Please complete your vote.";
        ttsEngine.enqueue(msg, lang, {
          priority: "P1_URGENT",
          persistence: "REQUEUE_ON_PREEMPT",
          coalesceKey: "session-timer-warn",
        });
      }
    }, [remainingSeconds, step, ttsEngine]);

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

        // EVOT-92: Vote-status-driven auto-resume & smart step routing
        if (!hasAutoRoutedRef.current) {
          hasAutoRoutedRef.current = true;
          if (data.already_voted_na && data.already_voted_pa) {
            setStep("DASHBOARD");
          } else if (data.already_voted_na && !data.already_voted_pa) {
            resumeCueRef.current = {
              en: "Your National Assembly vote is already recorded. Taking you directly to your Provincial Assembly ballot.",
              ur: "آپ کا قومی اسمبلی کا ووٹ پہلے ہی محفوظ ہے۔ اب آپ کو براہ راست صوبائی اسمبلی کے بیلٹ پیپر پر لے جایا جا رہا ہے۔",
            };
            setStep("PA_BALLOT");
          } else if (!data.already_voted_na && data.already_voted_pa) {
            resumeCueRef.current = {
              en: "Your Provincial Assembly vote is already recorded. Taking you directly to your National Assembly ballot.",
              ur: "آپ کا صوبائی اسمبلی کا ووٹ پہلے ہی محفوظ ہے۔ اب آپ کو براہ راست قومی اسمبلی کے بیلٹ پیپر پر لے جایا جا رہا ہے۔",
            };
            setStep("NA_BALLOT");
          } else if (
            data.na_participation_stage === "DRAFT" ||
            data.na_participation_stage === "CONFIRMED" ||
            data.pa_participation_stage === "DRAFT" ||
            data.pa_participation_stage === "CONFIRMED"
          ) {
            resumeCueRef.current = {
              en: "Welcome back. Resuming your voting session at the National Assembly ballot.",
              ur: "خوش آمدید۔ آپ کا ووٹنگ سیشن قومی اسمبلی کے بیلٹ پیپر سے دوبارہ شروع کیا جا رہا ہے۔",
            };
            setStep("NA_BALLOT");
          } else {
            setStep("DASHBOARD");
          }
        }
      } catch (err) {
        const currentLang = languageRef.current;
        const msg = resolveBilingualError(err, currentLang);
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

        const baseIntro = buildBallotIntroNarration({
          lang,
          assemblyType,
          constituencyCode,
          candidateCount: list.length,
        });
        const pendingCue = resumeCueRef.current;
        resumeCueRef.current = null;
        const intro = pendingCue ? `${lang === "ur" ? pendingCue.ur : pendingCue.en} ${baseIntro}` : baseIntro;
        ttsEngine.setDefaultMessage(baseIntro, lang);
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
          const baseText = buildVoterDashboardNarration({
            lang,
            electionTitleEn: overview.election_title,
            electionTitleUr: overview.election_title_ur,
            naCode: overview.national_ballot.constituency_code,
            paCode: overview.provincial_ballot.constituency_code,
            naDone: naStatus === "CAST",
            paDone: paStatus === "CAST",
          });
          const verifiedPrefix = verifiedWelcomePendingRef.current
            ? lang === "ur"
              ? "فنگر پرنٹ کی تصدیق کامیاب ہو گئی۔ "
              : "Fingerprint verified successfully. "
            : "";
          verifiedWelcomePendingRef.current = false;
          const text = `${verifiedPrefix}${baseText}`;
          ttsEngine.unlockAutoplay();
          // Stage 1: Full welcome spoken once; Stage 2: Concise repeating guidance
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({
              step: "DASHBOARD",
              lang,
              naDone: naStatus === "CAST",
              paDone: paStatus === "CAST",
            }),
            lang,
          );
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
          return;
        }

        if (targetStep === "NA_BALLOT") {
          if (verifiedWelcomePendingRef.current) {
            verifiedWelcomePendingRef.current = false;
            const prev = resumeCueRef.current;
            resumeCueRef.current = {
              en: `Fingerprint verified successfully. ${prev?.en ?? ""}`.trim(),
              ur: `فنگر پرنٹ کی تصدیق کامیاب ہو گئی۔ ${prev?.ur ?? ""}`.trim(),
            };
          }
          ttsEngine.unlockAutoplay();
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({
              step: "NA_BALLOT",
              lang,
              candidateCount: naCandidates.length,
              selectedCandidate: naSelected ? toSpeechInput(naSelected) : null,
            }),
            lang,
          );
          startSequentialBallotReadout("NATIONAL", overview.national_ballot.constituency_code, naCandidates, lang);
          return;
        }

        if (targetStep === "NA_CONFIRM" && naSelected) {
          const text = buildAssemblyConfirmPrompt(toSpeechInput(naSelected), "NATIONAL", lang);
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({ step: "NA_CONFIRM", lang }),
            lang,
          );
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
          return;
        }

        if (targetStep === "PA_BALLOT") {
          if (verifiedWelcomePendingRef.current) {
            verifiedWelcomePendingRef.current = false;
            const prev = resumeCueRef.current;
            resumeCueRef.current = {
              en: `Fingerprint verified successfully. ${prev?.en ?? ""}`.trim(),
              ur: `فنگر پرنٹ کی تصدیق کامیاب ہو گئی۔ ${prev?.ur ?? ""}`.trim(),
            };
          }
          ttsEngine.unlockAutoplay();
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({
              step: "PA_BALLOT",
              lang,
              candidateCount: paCandidates.length,
              selectedCandidate: paSelected ? toSpeechInput(paSelected) : null,
            }),
            lang,
          );
          startSequentialBallotReadout("PROVINCIAL", overview.provincial_ballot.constituency_code, paCandidates, lang);
          return;
        }

        if (targetStep === "PA_CONFIRM" && paSelected) {
          const text = buildAssemblyConfirmPrompt(toSpeechInput(paSelected), "PROVINCIAL", lang);
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({ step: "PA_CONFIRM", lang }),
            lang,
          );
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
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
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({ step: "FINAL_REVIEW", lang }),
            lang,
          );
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
          return;
        }

        if (targetStep === "RECEIPT") {
          const text = buildVoteCastSuccessScript(lang);
          ttsEngine.setDefaultMessage(
            buildAuthenticatedRepeatingGuidanceScript({ step: "RECEIPT", lang }),
            lang,
          );
          ttsEngine.enqueue(text, lang, { priority: "CRITICAL", interrupt: true, clearPreviousLatest: true });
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
          if (naStatus === "PENDING") {
            setNaStatus("DRAFT");
            void updateVoterParticipationProgress("NATIONAL", "DRAFT").catch(() => undefined);
          }
        } else {
          setPaSelectedId(candidate.id);
          if (paStatus === "PENDING") {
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
        const msg = resolveBilingualError(err, language);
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
        if (event.repeat) return;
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
          const result = await routeVoiceUtterance({
            utterance,
            screen: aiScreen,
            language,
            option_count: optionCount,
            screen_state: {
              step,
              na_status: naStatus,
              pa_status: paStatus,
              has_selection: Boolean(step === "NA_BALLOT" ? naSelectedId : paSelectedId),
            },
          });

          const spoken = isUrdu ? result.reply_ur || result.reply : result.reply_en || result.reply;

          if (result.mode !== "ACTION") {
            if (spoken) {
              playEarcon(result.refused_partisan ? "error" : "confirm");
              onRecordAssistantExchange?.(utterance, spoken, result.refused_partisan);
              ttsEngine.enqueue(spoken, language, {
                priority: "P2_ACTION",
                persistence: "REQUEUE_ON_PREEMPT",
                interrupt: true,
                coalesceKey: "booth-ai-answer",
              });
            }
            return;
          }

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
                    { priority: "P0_CRITICAL", interrupt: true },
                  );
                }
              }
              break;
            }
            case "NEXT":
            case "NEXT_OPTION":
            case "PREVIOUS":
            case "PREV_OPTION": {
              if (step === "NA_BALLOT" || step === "PA_BALLOT") {
                const assembly: AssemblyType = step === "NA_BALLOT" ? "NATIONAL" : "PROVINCIAL";
                const list = assembly === "NATIONAL" ? naCandidates : paCandidates;
                const currentId = assembly === "NATIONAL" ? naSelectedId : paSelectedId;
                if (list.length > 0) {
                  const currentIdx = list.findIndex((c) => c.id === currentId);
                  const isNext = result.action === "NEXT" || result.action === "NEXT_OPTION";
                  const nextIdx = isNext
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
            case "OPEN_ASSISTANT":
            case "OPEN_CHATBOT": {
              onOpenAssistant();
              break;
            }
            case "TOGGLE_LANGUAGE":
            case "SWITCH_LANGUAGE": {
              onToggleLanguage();
              break;
            }
            case "LOGOUT":
            case "SIGN_OUT": {
              void onLogout();
              break;
            }
            default: {
              if (spoken) {
                ttsEngine.enqueue(spoken, language, { priority: "P2_ACTION", interrupt: true });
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
        onRecordAssistantExchange,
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
