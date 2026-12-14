import { AlertTriangle, Check, Fingerprint } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/cn";
import { TRANSITION_SNAPPY } from "@/styles/motion";

export type BiometricRingState = "idle" | "scanning" | "verified" | "error";

export interface BiometricScanRingProps {
  state: BiometricRingState;
  label?: string;
  sublabel?: string;
  size?: "md" | "lg";
  isUrdu?: boolean;
  className?: string;
}

export function BiometricScanRing({
  state,
  label,
  sublabel,
  size = "md",
  isUrdu = false,
  className,
}: BiometricScanRingProps) {
  const outer = size === "lg" ? "size-24" : "size-20";
  const inner = size === "lg" ? "size-17" : "size-14";
  const iconSize = size === "lg" ? "size-7" : "size-6";

  const toneRing =
    state === "verified"
      ? "border-success bg-success-soft text-success"
      : state === "error"
        ? "border-danger bg-danger-soft text-danger"
        : state === "scanning"
          ? "border-brand bg-brand-soft text-brand"
          : "border-hairline bg-card text-ink-secondary";

  return (
    <div className={cn("flex flex-col items-center gap-2.5 text-center", className)}>
      <div className={cn("relative flex items-center justify-center", outer)}>
        {state === "scanning" ? (
          <>
            <motion.span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-brand/55"
              initial={{ scale: 0.78, opacity: 0.85 }}
              animate={{ scale: 1.24, opacity: 0 }}
              transition={{ duration: 1.4, repeat: Number.POSITIVE_INFINITY, ease: "easeOut" }}
            />
            <motion.span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-brand/35"
              initial={{ scale: 0.78, opacity: 0.75 }}
              animate={{ scale: 1.24, opacity: 0 }}
              transition={{ duration: 1.4, delay: 0.55, repeat: Number.POSITIVE_INFINITY, ease: "easeOut" }}
            />
          </>
        ) : null}

        <motion.div
          animate={
            state === "scanning"
              ? { scale: [1, 1.03, 1] }
              : state === "verified"
                ? { scale: [0.94, 1.05, 1] }
                : state === "error"
                  ? { x: [0, -5, 5, -3, 3, 0] }
                  : { scale: 1 }
          }
          transition={
            state === "scanning"
              ? { duration: 1.2, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }
              : TRANSITION_SNAPPY
          }
          className={cn(
            "relative z-10 flex items-center justify-center rounded-full border-[1.5px] transition-colors duration-200",
            inner,
            toneRing,
          )}
        >
          <AnimatePresence mode="wait">
            {state === "verified" ? (
              <motion.span
                key="verified"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <Check className={cn(iconSize, "stroke-[2.25]")} />
              </motion.span>
            ) : state === "error" ? (
              <motion.span
                key="error"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <AlertTriangle className={iconSize} />
              </motion.span>
            ) : (
              <motion.span
                key="fp"
                initial={{ scale: 0.88, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.88, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <Fingerprint className={cn(iconSize, "stroke-[1.6]")} />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {label ? (
        <div className="space-y-0.5">
          <p className={cn("text-sm font-semibold text-ink", isUrdu && "font-urdu-text text-base leading-normal")}>
            {label}
          </p>
          {sublabel ? (
            <p className={cn("text-xs text-ink-muted", isUrdu && "font-urdu-text text-[13px] leading-normal")}>
              {sublabel}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
