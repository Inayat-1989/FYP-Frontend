import { CheckCircle2, Clock, LogOut, ShieldCheck, Vote, Volume2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { TtsLanguage } from "@/accessibility/tts";
import type { VoterBallotsOverview } from "@/api/voting";
import type { AssemblyVoteStatus } from "@/components/booth/BallotProgressBar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Kbd } from "@/components/ui/Kbd";
import { cn } from "@/lib/cn";
import { cardFadeVariants } from "@/styles/motion";

export interface VoterDashboardViewProps {
  language: TtsLanguage;
  highContrast: boolean;
  overview: VoterBallotsOverview;
  naStatus: AssemblyVoteStatus;
  paStatus: AssemblyVoteStatus;
  remainingSeconds: number;
  onStartVoting: () => void;
  onRepeat: () => void;
  onLogout: () => void;
  onCountdownCue?: (secondsLeft: number) => void;
  loggingOut: boolean;
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function statusBadgeTone(status: AssemblyVoteStatus): "emerald" | "brand" | "amber" | "neutral" {
  switch (status) {
    case "CAST":
      return "emerald";
    case "CONFIRMED":
      return "brand";
    case "DRAFT":
      return "amber";
    default:
      return "neutral";
  }
}

function statusText(status: AssemblyVoteStatus, isUrdu: boolean): string {
  switch (status) {
    case "CAST":
      return isUrdu ? "ووٹ کاسٹ ہو چکا" : "Cast";
    case "CONFIRMED":
      return isUrdu ? "تصدیق شدہ" : "Confirmed";
    case "DRAFT":
      return isUrdu ? "ڈرافٹ" : "Draft";
    default:
      return isUrdu ? "ووٹ باقی ہے" : "Not Started";
  }
}

const ALREADY_VOTED_LOGOUT_SECONDS = 10;

export function VoterDashboardView({
  language,
  highContrast,
  overview,
  naStatus,
  paStatus,
  remainingSeconds,
  onStartVoting,
  onRepeat,
  onLogout,
  onCountdownCue,
  loggingOut,
}: VoterDashboardViewProps) {
  const isUrdu = language === "ur";
  const bothCast = naStatus === "CAST" && paStatus === "CAST";
  const timerLow = remainingSeconds > 0 && remainingSeconds <= 60;
  const [autoLogoutLeft, setAutoLogoutLeft] = useState(ALREADY_VOTED_LOGOUT_SECONDS);

  // Keep latest callbacks in refs so parent 1s session ticks NEVER reset this 10s countdown interval
  const onLogoutRef = useRef(onLogout);
  const onCountdownCueRef = useRef(onCountdownCue);
  const logoutTriggeredRef = useRef(false);
  onLogoutRef.current = onLogout;
  onCountdownCueRef.current = onCountdownCue;

  useEffect(() => {
    if (!bothCast) {
      logoutTriggeredRef.current = false;
      setAutoLogoutLeft(ALREADY_VOTED_LOGOUT_SECONDS);
      return;
    }
    logoutTriggeredRef.current = false;
    setAutoLogoutLeft(ALREADY_VOTED_LOGOUT_SECONDS);
    const timer = window.setInterval(() => {
      setAutoLogoutLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [bothCast]);

  useEffect(() => {
    if (!bothCast) return;
    if (autoLogoutLeft === 5) {
      onCountdownCueRef.current?.(5);
    }
    if (autoLogoutLeft === 0 && !logoutTriggeredRef.current) {
      logoutTriggeredRef.current = true;
      onLogoutRef.current();
    }
  }, [autoLogoutLeft, bothCast]);

  return (
    <motion.section
      key="voter-dashboard"
      variants={cardFadeVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={cn(
        "w-full rounded-[var(--radius-card)] border p-6 sm:p-8",
        highContrast
          ? "border-2 border-white bg-black text-white"
          : "border-hairline bg-card text-ink shadow-[var(--shadow-card)]",
      )}
    >
      {/* Top Row: Election Title + Minimal Session Timer */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-brand">
            <ShieldCheck className="size-4" />
            <span className={cn(isUrdu && "font-urdu-text text-sm")}>
              {isUrdu ? "تصدیق شدہ ووٹر سیشن" : "Verified Voter Session"}
            </span>
          </div>
          <h2 className={cn("text-xl font-semibold text-ink sm:text-2xl", isUrdu && "font-urdu-text text-2xl sm:text-3xl")}>
            {isUrdu ? overview.election_title_ur || overview.election_title : overview.election_title}
          </h2>
        </div>

        <div
          dir="ltr"
          className={cn(
            "inline-flex items-center gap-2 rounded-[var(--radius-control)] border px-3.5 py-2 text-sm font-semibold tabular-nums",
            highContrast
              ? timerLow
                ? "border-2 border-[#FFD60A] bg-[#FFD60A] text-black"
                : "border-white text-white"
              : timerLow
                ? "border-danger bg-danger-soft text-danger"
                : "border-hairline bg-subtle text-ink",
          )}
        >
          <Clock className={cn("size-4", timerLow && "animate-pulse")} />
          <span>{formatTimer(remainingSeconds)}</span>
        </div>
      </div>

      {/* Minimal Assembly Status Cards */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div
          className={cn(
            "rounded-[var(--radius-card)] border p-4",
            highContrast ? "border-white/70 bg-black" : "border-hairline bg-subtle/50",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={cn("text-xs font-medium text-ink-muted", isUrdu && "font-urdu-text text-sm")}>
              {isUrdu ? "قومی اسمبلی" : "National Assembly"}
            </span>
            <Badge tone={statusBadgeTone(naStatus)} className={cn(isUrdu && "font-urdu-text text-xs")}>
              {statusText(naStatus, isUrdu)}
            </Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span dir="ltr" className="text-lg font-semibold text-ink tabular-nums">
              {overview.national_ballot.constituency_code}
            </span>
            <span className={cn("truncate text-xs text-ink-secondary", isUrdu && "font-urdu-text text-sm")}>
              {isUrdu
                ? overview.national_ballot.constituency_name_ur || overview.national_ballot.constituency_name
                : overview.national_ballot.constituency_name}
            </span>
          </div>
        </div>

        <div
          className={cn(
            "rounded-[var(--radius-card)] border p-4",
            highContrast ? "border-white/70 bg-black" : "border-hairline bg-subtle/50",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={cn("text-xs font-medium text-ink-muted", isUrdu && "font-urdu-text text-sm")}>
              {isUrdu ? "صوبائی اسمبلی" : "Provincial Assembly"}
            </span>
            <Badge tone={statusBadgeTone(paStatus)} className={cn(isUrdu && "font-urdu-text text-xs")}>
              {statusText(paStatus, isUrdu)}
            </Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span dir="ltr" className="text-lg font-semibold text-ink tabular-nums">
              {overview.provincial_ballot.constituency_code}
            </span>
            <span className={cn("truncate text-xs text-ink-secondary", isUrdu && "font-urdu-text text-sm")}>
              {isUrdu
                ? overview.provincial_ballot.constituency_name_ur || overview.provincial_ballot.constituency_name
                : overview.provincial_ballot.constituency_name}
            </span>
          </div>
        </div>
      </div>

      {/* Already Voted Guard with Automatic 10s Logout Countdown */}
      {bothCast ? (
        <div
          role="status"
          aria-live="assertive"
          className={cn(
            "mt-6 space-y-3 rounded-[var(--radius-control)] border p-4",
            highContrast ? "border-2 border-[#FFD60A] bg-black text-white" : "border-success/30 bg-success-soft text-success",
          )}
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            <div className="space-y-1">
              <p className={cn("text-sm font-medium", isUrdu && "font-urdu-text text-base leading-relaxed")}>
                {isUrdu
                  ? "آپ قومی اور صوبائی اسمبلی دونوں کے ووٹ پہلے ہی کاسٹ کر چکے ہیں۔"
                  : "You have already cast both your National Assembly and Provincial Assembly votes for this election."}
              </p>
              <p className={cn("text-xs font-semibold tabular-nums", isUrdu && "font-urdu-text text-sm")}>
                {isUrdu
                  ? `${autoLogoutLeft} سیکنڈ میں خودکار لاگ آؤٹ ہو جائے گا، یا فوراً نکلنے کے لیے انٹر دبائیں۔`
                  : `Signing out automatically in ${autoLogoutLeft}s — press Enter or L to sign out immediately.`}
              </p>
            </div>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-[var(--radius-control)] bg-black/15">
            <div
              className={cn("h-full transition-all duration-1000 ease-linear", highContrast ? "bg-[#FFD60A]" : "bg-brand")}
              style={{ width: `${Math.round(((ALREADY_VOTED_LOGOUT_SECONDS - autoLogoutLeft) / ALREADY_VOTED_LOGOUT_SECONDS) * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={onRepeat}
            leftIcon={<Volume2 />}
            rightIcon={<Kbd>R</Kbd>}
            className={cn(isUrdu && "font-urdu-text text-base")}
          >
            {isUrdu ? "ہدایات سنیں" : "Repeat"}
          </Button>
          <Button
            type="button"
            variant={bothCast ? "primary" : "secondary"}
            size="lg"
            loading={loggingOut}
            onClick={onLogout}
            leftIcon={<LogOut />}
            rightIcon={<Kbd>{bothCast ? "Enter" : "L"}</Kbd>}
            className={cn(isUrdu && "font-urdu-text text-base")}
          >
            {bothCast ? (isUrdu ? "ابھی لاگ آؤٹ کریں" : "Sign Out Now") : isUrdu ? "لاگ آؤٹ" : "Logout"}
          </Button>
        </div>

        {!bothCast ? (
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onStartVoting}
            leftIcon={<Vote />}
            rightIcon={<Kbd>Enter</Kbd>}
            className={cn("max-w-full sm:min-w-[180px]", isUrdu && "font-urdu-text text-lg")}
          >
            {naStatus === "CAST"
              ? isUrdu
                ? "صوبائی اسمبلی ووٹ جاری رکھیں"
                : "Continue to PA Ballot"
              : paStatus === "CAST"
                ? isUrdu
                  ? "قومی اسمبلی ووٹ جاری رکھیں"
                  : "Continue to NA Ballot"
                : isUrdu
                  ? "ووٹ دیں"
                  : "Vote Now"}
          </Button>
        ) : null}
      </div>
    </motion.section>
  );
}
