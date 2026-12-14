import { motion } from "motion/react";
import { forwardRef, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { playEarcon } from "@/accessibility/earcons";
import { cn } from "@/lib/cn";
import { errorShakeVariants } from "@/styles/motion";

export type SegmentedCodePreset = "cnic" | "otp" | "pin";

export interface SegmentedCodeInputProps {
  preset?: SegmentedCodePreset;
  length?: number;
  groups?: number[];
  value: string;
  onChange: (digits: string) => void;
  onComplete?: (digits: string) => void;
  onInvalidKey?: (key: string) => void;
  masked?: boolean;
  label?: string;
  hint?: string;
  error?: string | null;
  shakeKey?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  size?: "md" | "lg";
  enableEarcons?: boolean;
  isUrduLabel?: boolean;
}

function formatCnicDisplay(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

function resolvePresetConfig(preset: SegmentedCodePreset | undefined, customLength?: number, customGroups?: number[]) {
  if (preset === "cnic") return { total: 13, groups: [5, 7, 1] };
  if (preset === "otp") return { total: 6, groups: [3, 3] };
  if (preset === "pin") return { total: customLength ?? 4, groups: [customLength ?? 4] };
  const total = customLength ?? 6;
  return { total, groups: customGroups ?? [total] };
}

export const SegmentedCodeInput = forwardRef<HTMLInputElement, SegmentedCodeInputProps>(function SegmentedCodeInput(
  {
    preset = "otp",
    length,
    groups,
    value,
    onChange,
    onComplete,
    onInvalidKey,
    masked = false,
    label,
    hint,
    error,
    shakeKey = 0,
    disabled = false,
    autoFocus = false,
    id,
    size = "md",
    enableEarcons = false,
    isUrduLabel = false,
  },
  forwardedRef,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const localRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);

  function setRefs(el: HTMLInputElement | null) {
    localRef.current = el;
    if (typeof forwardedRef === "function") {
      forwardedRef(el);
    } else if (forwardedRef) {
      forwardedRef.current = el;
    }
  }

  const cfg = resolvePresetConfig(preset, length, groups);
  const digits = value.replace(/\D/g, "").slice(0, cfg.total);
  const isComplete = digits.length === cfg.total;
  const progressPct = Math.round((digits.length / cfg.total) * 100);

  function updateDigits(nextRaw: string) {
    const cleaned = nextRaw.replace(/\D/g, "").slice(0, cfg.total);
    onChange(cleaned);
    if (cleaned.length > digits.length && enableEarcons) {
      playEarcon(cleaned.length === cfg.total ? "confirm" : "tick");
    }
    if (cleaned.length === cfg.total && digits.length < cfg.total) {
      onComplete?.(cleaned);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.length === 1 && !/^\d$/.test(event.key)) {
      event.preventDefault();
      if (enableEarcons) playEarcon("error");
      onInvalidKey?.(event.key);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const numeric = event.clipboardData.getData("text").replace(/\D/g, "");
    if (numeric) {
      event.preventDefault();
      updateDigits(numeric);
    }
  }

  // Sharp Single-Frame Formatted CNIC Input (uses unified Inter tabular-nums)
  if (preset === "cnic") {
    const formatted = formatCnicDisplay(digits);
    return (
      <div className="flex w-full flex-col gap-1.5">
        {label ? (
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={inputId}
              className={cn(
                "text-xs font-medium text-ink-secondary",
                isUrduLabel && "font-urdu-text text-[15px] text-ink leading-normal",
              )}
            >
              {label}
            </label>
            <span
              dir="ltr"
              className={cn(
                "text-xs font-medium tabular-nums transition-colors",
                isComplete ? "text-brand" : "text-ink-muted",
              )}
            >
              {digits.length} / 13
            </span>
          </div>
        ) : null}

        <motion.div
          key={shakeKey}
          variants={errorShakeVariants}
          initial="idle"
          animate={shakeKey > 0 ? "shake" : "idle"}
          dir="ltr"
          className={cn(
            "relative overflow-hidden rounded-[var(--radius-control)] border bg-card transition-[border-color,box-shadow] duration-150",
            error
              ? "border-danger bg-danger-soft/20"
              : focused
                ? "border-brand shadow-[var(--focus-ring)]"
                : "border-border-strong hover:border-ink-muted",
            disabled && "cursor-not-allowed opacity-55",
          )}
        >
          <input
            ref={setRefs}
            id={inputId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoFocus={autoFocus}
            disabled={disabled}
            value={formatted}
            placeholder="35202-1234567-1"
            onChange={(e) => updateDigits(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-label={label ?? "13-digit Pakistani CNIC"}
            aria-invalid={Boolean(error) || undefined}
            className={cn(
              "w-full bg-transparent text-center font-medium tabular-nums tracking-[0.14em] text-ink placeholder:text-ink-muted/45 focus:outline-none",
              size === "lg" ? "h-12 px-4 text-xl" : "h-10 px-3 text-base",
            )}
          />
          <div className="h-[2px] w-full bg-subtle">
            <motion.div
              className={cn("h-full", error ? "bg-danger" : "bg-brand")}
              initial={false}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            />
          </div>
        </motion.div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-ink-muted">{hint}</p>
        ) : null}
      </div>
    );
  }

  // Sharp Un-Nested 6px Slots for OTP & PIN
  const slotGroups: number[][] = [];
  let cursor = 0;
  for (const count of cfg.groups) {
    const bucket: number[] = [];
    for (let i = 0; i < count && cursor < cfg.total; i += 1) {
      bucket.push(cursor);
      cursor += 1;
    }
    if (bucket.length > 0) slotGroups.push(bucket);
  }

  const activeIndex = Math.min(digits.length, cfg.total - 1);

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label ? (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-medium text-ink-secondary">
            {label}
          </label>
          <span
            className={cn(
              "text-xs font-medium tabular-nums",
              isComplete ? "text-brand" : "text-ink-muted",
            )}
          >
            {digits.length} / {cfg.total}
          </span>
        </div>
      ) : null}

      <motion.div
        key={shakeKey}
        variants={errorShakeVariants}
        initial="idle"
        animate={shakeKey > 0 ? "shake" : "idle"}
        dir="ltr"
        onClick={() => localRef.current?.focus()}
        className={cn("relative inline-flex cursor-text items-center gap-2 py-0.5", disabled && "opacity-55")}
      >
        <input
          ref={setRefs}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={autoFocus}
          disabled={disabled}
          value={digits}
          onChange={(e) => updateDigits(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label={label ?? `${preset.toUpperCase()} numeric code`}
          aria-invalid={Boolean(error) || undefined}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
        />

        {slotGroups.map((groupIndices, gIdx) => (
          <div key={gIdx} className="flex items-center gap-1.5">
            {groupIndices.map((slotIndex) => {
              const char = digits[slotIndex] ?? "";
              const isFilled = char !== "";
              const isCurrent = focused && slotIndex === activeIndex;

              return (
                <div
                  key={slotIndex}
                  aria-hidden="true"
                  className={cn(
                    "relative flex items-center justify-center rounded-[var(--radius-control)] border font-medium tabular-nums transition-[border-color,background-color,box-shadow] duration-150",
                    size === "lg" ? "h-11 w-10 text-lg" : "h-10 w-9 text-base",
                    isFilled
                      ? "border-brand-soft-border bg-brand-soft/50 text-ink"
                      : "border-border-strong bg-card text-ink-muted",
                    isCurrent && "border-brand ring-2 ring-brand/20",
                    error && "border-danger",
                  )}
                >
                  {isFilled ? (
                    <motion.span
                      key={`${slotIndex}-${char}`}
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.12 }}
                    >
                      {masked ? "•" : char}
                    </motion.span>
                  ) : isCurrent ? (
                    <span className="h-4 w-[1.5px] animate-pulse rounded-full bg-brand" />
                  ) : (
                    <span className="text-ink-muted/35">·</span>
                  )}
                </div>
              );
            })}

            {gIdx < slotGroups.length - 1 ? (
              <span aria-hidden="true" className="px-0.5 text-sm text-ink-muted">
                –
              </span>
            ) : null}
          </div>
        ))}
      </motion.div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
});
