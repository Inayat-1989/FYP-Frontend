import { Check, Clock, ShieldCheck } from "lucide-react";
import type { TtsLanguage } from "@/accessibility/tts";
import { cn } from "@/lib/cn";

export type AssemblyVoteStatus = "PENDING" | "DRAFT" | "CONFIRMED" | "CAST";
export type BoothProgressStep = "NA" | "PA" | "FINAL";

export interface BallotProgressBarProps {
  language: TtsLanguage;
  activeStep: BoothProgressStep;
  naStatus: AssemblyVoteStatus;
  paStatus: AssemblyVoteStatus;
  remainingSeconds: number;
  highContrast?: boolean;
  onJumpToStep?: (step: BoothProgressStep) => void;
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function statusLabel(status: AssemblyVoteStatus, isUrdu: boolean): string {
  switch (status) {
    case "CAST":
      return isUrdu ? "کاسٹ" : "Cast";
    case "CONFIRMED":
      return isUrdu ? "تصدیق شدہ" : "Confirmed";
    case "DRAFT":
      return isUrdu ? "ڈرافٹ" : "Draft";
    default:
      return isUrdu ? "باقی" : "Pending";
  }
}

export function BallotProgressBar({
  language,
  activeStep,
  naStatus,
  paStatus,
  remainingSeconds,
  highContrast = false,
  onJumpToStep,
}: BallotProgressBarProps) {
  const isUrdu = language === "ur";
  const timerLow = remainingSeconds > 0 && remainingSeconds <= 60;

  const bothReady =
    (naStatus === "CONFIRMED" || naStatus === "CAST") &&
    (paStatus === "CONFIRMED" || paStatus === "CAST");
  const finalStatus: AssemblyVoteStatus =
    naStatus === "CAST" && paStatus === "CAST" ? "CAST" : bothReady ? "CONFIRMED" : "PENDING";

  const steps: Array<{
    key: BoothProgressStep;
    index: number;
    title: string;
    status: AssemblyVoteStatus;
    clickable: boolean;
  }> = [
    {
      key: "NA",
      index: 1,
      title: isUrdu ? "قومی اسمبلی (NA)" : "National Assembly (NA)",
      status: naStatus,
      clickable: naStatus !== "CAST",
    },
    {
      key: "PA",
      index: 2,
      title: isUrdu ? "صوبائی اسمبلی (PA)" : "Provincial Assembly (PA)",
      status: paStatus,
      clickable: paStatus !== "CAST" && (naStatus === "CONFIRMED" || naStatus === "CAST"),
    },
    {
      key: "FINAL",
      index: 3,
      title: isUrdu ? "حتمی جائزہ اور کاسٹ" : "Final Review & Cast",
      status: finalStatus,
      clickable: bothReady && finalStatus !== "CAST",
    },
  ];

  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border px-4 py-3",
        highContrast ? "border-2 border-white bg-black" : "border-hairline bg-card shadow-[var(--shadow-xs)]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-1 flex-wrap items-center gap-2 sm:gap-3" aria-label="Voting steps">
          {steps.map((step) => {
            const isActive = activeStep === step.key;
            const isDone = step.status === "CONFIRMED" || step.status === "CAST";
            return (
              <li key={step.key} className="flex-1 min-w-[160px]">
                <button
                  type="button"
                  disabled={!step.clickable || !onJumpToStep}
                  onClick={() => step.clickable && onJumpToStep?.(step.key)}
                  className={cn(
                    "ds-focus flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-start transition-colors",
                    step.clickable && onJumpToStep ? "cursor-pointer" : "cursor-default",
                    highContrast
                      ? isActive
                        ? "border-2 border-[#FFD60A] bg-[#FFD60A]/15 text-white"
                        : "border-white/40 bg-black text-white/80"
                      : isActive
                        ? "border-brand bg-brand-soft text-brand"
                        : isDone
                          ? "border-success/30 bg-success-soft/50 text-ink"
                          : "border-hairline bg-subtle/60 text-ink-secondary",
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-xs font-semibold tabular-nums",
                        highContrast
                          ? isActive
                            ? "bg-[#FFD60A] text-black"
                            : isDone
                              ? "bg-white text-black"
                              : "border border-white/60 text-white"
                          : isActive
                            ? "bg-brand text-brand-fg"
                            : isDone
                              ? "bg-success text-white"
                              : "bg-card border border-hairline text-ink-muted",
                      )}
                    >
                      {isDone ? <Check className="size-3.5" /> : step.index}
                    </span>
                    <span className={cn("truncate text-xs font-medium", isUrdu && "font-urdu-text text-sm")}>
                      {step.title}
                    </span>
                  </span>

                  <span
                    className={cn(
                      "shrink-0 rounded-[var(--radius-control)] px-1.5 py-0.5 text-[10px] font-medium",
                      isUrdu && "font-urdu-text text-xs",
                      highContrast
                        ? "border border-white/50 text-white"
                        : step.status === "CAST"
                          ? "bg-success-soft text-success"
                          : step.status === "CONFIRMED"
                            ? "bg-brand-soft text-brand"
                            : step.status === "DRAFT"
                              ? "bg-warning-soft text-warning"
                              : "bg-card text-ink-muted",
                    )}
                  >
                    {statusLabel(step.status, isUrdu)}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div
          dir="ltr"
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold tabular-nums",
            highContrast
              ? timerLow
                ? "border-2 border-[#FFD60A] bg-[#FFD60A] text-black"
                : "border-white text-white"
              : timerLow
                ? "border-danger bg-danger-soft text-danger"
                : "border-hairline bg-subtle text-ink",
          )}
          aria-label="Session time remaining"
        >
          {timerLow ? <Clock className="size-3.5 animate-pulse" /> : <ShieldCheck className="size-3.5 text-brand" />}
          <span>{formatTimer(remainingSeconds)}</span>
        </div>
      </div>
    </div>
  );
}
