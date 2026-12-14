import { animate, useMotionValue } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface KpiStatCardProps {
  label: string;
  value: number | string;
  icon: ReactNode;
  sublabel?: string;
  trend?: {
    label: string;
    positive?: boolean;
  };
  tone?: "brand" | "teal" | "amber" | "crimson";
  className?: string;
}

function useAnimatedCount(target: number | string): string {
  const isNumber = typeof target === "number" && Number.isFinite(target);
  const motionVal = useMotionValue(0);
  const [display, setDisplay] = useState<string>(isNumber ? "0" : String(target));

  useEffect(() => {
    if (!isNumber) {
      setDisplay(String(target));
      return;
    }
    const controls = animate(motionVal, target, {
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplay(Math.round(latest).toLocaleString());
      },
    });
    return () => controls.stop();
  }, [isNumber, motionVal, target]);

  return display;
}

export function KpiStatCard({
  label,
  value,
  icon,
  sublabel,
  trend,
  tone = "brand",
  className,
}: KpiStatCardProps) {
  const formatted = useAnimatedCount(value);

  const iconTone =
    tone === "teal"
      ? "bg-info-soft text-info"
      : tone === "amber"
        ? "bg-warning-soft text-warning"
        : tone === "crimson"
          ? "bg-danger-soft text-danger"
          : "bg-brand-soft text-brand";

  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-hairline bg-card p-4 shadow-[var(--shadow-card)]",
        "transition-colors duration-150 hover:border-border-strong",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2.5">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-[var(--radius-control)] [&_svg]:size-3.5",
            iconTone,
          )}
        >
          {icon}
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink tabular-nums">
          {formatted}
        </span>
        {trend ? (
          <span
            className={cn(
              "inline-flex items-center rounded-[var(--radius-control)] px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums",
              trend.positive === false ? "bg-danger-soft text-danger" : "bg-success-soft text-success",
            )}
          >
            {trend.label}
          </span>
        ) : null}
      </div>

      {sublabel ? <p className="mt-1 text-[11.5px] text-ink-muted">{sublabel}</p> : null}
    </div>
  );
}
