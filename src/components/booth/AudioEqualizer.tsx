import { motion } from "motion/react";
import { cn } from "@/lib/cn";

export interface AudioEqualizerProps {
  active: boolean;
  tone?: "brand" | "inverted" | "mic";
  className?: string;
}

const BAR_PROFILES = [
  { delay: 0, heights: [0.3, 0.95, 0.45, 0.85, 0.3] },
  { delay: 0.12, heights: [0.5, 0.4, 1, 0.35, 0.5] },
  { delay: 0.24, heights: [0.35, 0.85, 0.3, 0.95, 0.35] },
  { delay: 0.36, heights: [0.45, 0.65, 0.9, 0.4, 0.45] },
];

export function AudioEqualizer({ active, tone = "brand", className }: AudioEqualizerProps) {
  const barColor =
    tone === "inverted"
      ? "bg-white"
      : tone === "mic"
        ? "bg-danger"
        : "bg-brand";

  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex h-3.5 w-4 items-end justify-center gap-[2px]", className)}
    >
      {BAR_PROFILES.map((bar, idx) => (
        <motion.span
          key={idx}
          className={cn("block w-[2.5px] origin-bottom rounded-full", barColor)}
          style={{ height: "100%" }}
          animate={
            active
              ? { scaleY: bar.heights }
              : { scaleY: 0.28 }
          }
          transition={
            active
              ? {
                  duration: 0.72,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "easeInOut",
                  delay: bar.delay,
                }
              : { duration: 0.18 }
          }
        />
      ))}
    </span>
  );
}
