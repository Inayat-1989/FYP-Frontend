import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface KbdProps extends HTMLAttributes<HTMLElement> {
  pressed?: boolean;
  inverted?: boolean;
}

export function Kbd({ className, pressed = false, inverted = false, children, ...props }: KbdProps) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-5.5 items-center justify-center rounded-[4px] border px-1.5 py-0.5",
        "text-[11px] font-medium leading-none tabular-nums select-none",
        "transition-[transform,box-shadow,background-color,color] duration-100",
        inverted
          ? "border-white/25 bg-white/12 text-white"
          : "border-border-strong bg-card text-ink-secondary shadow-[0_1px_0_var(--border-hairline)]",
        pressed && "translate-y-[1px] shadow-none bg-brand text-brand-fg border-brand",
        className,
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
