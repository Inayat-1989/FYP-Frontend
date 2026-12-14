import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-0.5 text-[11px] font-medium tracking-normal whitespace-nowrap",
  {
    variants: {
      tone: {
        emerald: "border-success-border bg-success-soft text-success",
        brand: "border-brand-soft-border bg-brand-soft text-brand",
        amber: "border-warning-border bg-warning-soft text-warning",
        crimson: "border-danger-border bg-danger-soft text-danger",
        teal: "border-info-border bg-info-soft text-info",
        neutral: "border-hairline bg-subtle text-ink-secondary",
        outline: "border-border-strong bg-transparent text-ink",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
  pulse?: boolean;
}

export function Badge({ className, tone, dot = false, pulse = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot ? (
        <span className="relative flex size-1.5" aria-hidden="true">
          {pulse ? (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
          ) : null}
          <span className="relative inline-flex size-1.5 rounded-full bg-current" />
        </span>
      ) : null}
      {children}
    </span>
  );
}
