import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";
import { Kbd } from "@/components/ui/Kbd";

export const TooltipProvider = TooltipPrimitive.Provider;

export interface TooltipProps {
  content: string;
  shortcut?: string;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
}

export function Tooltip({ content, shortcut, children, side = "top" }: TooltipProps) {
  return (
    <TooltipPrimitive.Root delayDuration={180}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="z-50 inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-ink px-2.5 py-1.5 text-xs font-medium text-ink-inverse shadow-[var(--shadow-popover)]"
        >
          <span>{content}</span>
          {shortcut ? <Kbd inverted>{shortcut}</Kbd> : null}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
