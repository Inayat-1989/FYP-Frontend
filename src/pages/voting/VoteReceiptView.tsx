import { CheckCircle2, LogOut, ShieldCheck, Volume2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { TtsLanguage } from "@/accessibility/tts";
import { Button } from "@/components/ui/Button";
import { Kbd } from "@/components/ui/Kbd";
import { cn } from "@/lib/cn";
import { cardFadeVariants } from "@/styles/motion";

export interface VoteReceiptViewProps {
  language: TtsLanguage;
  highContrast: boolean;
  onExitNow: () => void;
  onRepeat: () => void;
  onCountdownCue?: (secondsLeft: number) => void;
}

const AUTO_LOGOUT_SECONDS = 10;

/**
 * Anonymous Post-Cast Confirmation Screen:
 * Intentionally displays ZERO candidate names, parties, or symbols to guarantee
 * voter privacy and prevent shoulder-surfing (ADR-012 / /grill-me sign-off).
 */
export function VoteReceiptView({
  language,
  highContrast,
  onExitNow,
  onRepeat,
  onCountdownCue,
}: VoteReceiptViewProps) {
  const isUrdu = language === "ur";
  const [countdown, setCountdown] = useState(AUTO_LOGOUT_SECONDS);

  const onExitNowRef = useRef(onExitNow);
  const onCountdownCueRef = useRef(onCountdownCue);
  const exitedRef = useRef(false);
  onExitNowRef.current = onExitNow;
  onCountdownCueRef.current = onCountdownCue;

  useEffect(() => {
    exitedRef.current = false;
    setCountdown(AUTO_LOGOUT_SECONDS);
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (countdown === 5) {
      onCountdownCueRef.current?.(5);
    }
    if (countdown === 0 && !exitedRef.current) {
      exitedRef.current = true;
      onExitNowRef.current();
    }
  }, [countdown]);

  const progressPct = Math.round(((AUTO_LOGOUT_SECONDS - countdown) / AUTO_LOGOUT_SECONDS) * 100);

  return (
    <motion.section
      key="vote-receipt"
      variants={cardFadeVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      role="status"
      aria-live="polite"
      className={cn(
        "mx-auto w-full max-w-xl rounded-[var(--radius-card)] border p-8 text-center",
        highContrast
          ? "border-2 border-[#FFD60A] bg-black text-white"
          : "border-hairline bg-card text-ink shadow-[var(--shadow-card)]",
      )}
    >
      <div
        className={cn(
          "mx-auto flex size-16 items-center justify-center rounded-[var(--radius-card)]",
          highContrast ? "bg-[#FFD60A] text-black" : "bg-success-soft text-success",
        )}
      >
        <CheckCircle2 className="size-9" />
      </div>

      <h2 className={cn("mt-5 text-2xl font-semibold text-ink", isUrdu && "font-urdu-text text-3xl")}>
        {isUrdu ? "آپ کا ووٹ کامیابی سے کاسٹ ہو چکا ہے" : "Your Votes Have Been Cast"}
      </h2>

      <p className={cn("mt-2 text-sm text-ink-secondary", isUrdu && "font-urdu-text text-base leading-relaxed")}>
        {isUrdu
          ? "آپ کا قومی اور صوبائی اسمبلی کا ووٹ مکمل رازداری کے ساتھ محفوظ کر لیا گیا ہے۔ رازداری کے لیے اسکرین پر امیدوار کا نام ظاہر نہیں کیا جاتا۔"
          : "Your National Assembly and Provincial Assembly ballots have been recorded anonymously. For your privacy, no candidate choices are displayed on screen."}
      </p>

      <div
        className={cn(
          "mt-6 inline-flex items-center gap-2 rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-medium",
          highContrast ? "border-white text-white" : "border-hairline bg-subtle text-ink-secondary",
        )}
      >
        <ShieldCheck className="size-4 text-brand" />
        <span className={cn(isUrdu && "font-urdu-text text-sm")}>
          {isUrdu
            ? `${countdown} سیکنڈ میں خودکار لاگ آؤٹ ہو جائے گا`
            : `Signing out automatically in ${countdown}s`}
        </span>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-[var(--radius-control)] bg-subtle">
        <div
          className={cn("h-full transition-all duration-1000 ease-linear", highContrast ? "bg-[#FFD60A]" : "bg-brand")}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={onRepeat}
          leftIcon={<Volume2 />}
          rightIcon={<Kbd>R</Kbd>}
          className={cn(isUrdu && "font-urdu-text text-base")}
        >
          {isUrdu ? "دوبارہ سنیں" : "Repeat"}
        </Button>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={onExitNow}
          leftIcon={<LogOut />}
          rightIcon={<Kbd>Enter</Kbd>}
          className={cn("max-w-full sm:min-w-[180px]", isUrdu && "font-urdu-text text-base")}
        >
          {isUrdu ? "ابھی باہر نکلیں" : "Finish & Exit Now"}
        </Button>
      </div>
    </motion.section>
  );
}
