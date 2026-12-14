import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SPRING_INDICATOR } from "@/styles/motion";

export interface SegmentedTabItem {
  value: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export interface SegmentedTabsProps {
  value: string;
  onValueChange: (value: string) => void;
  items: SegmentedTabItem[];
  layoutId: string;
  className?: string;
  children?: ReactNode;
}

export function SegmentedTabs({
  value,
  onValueChange,
  items,
  layoutId,
  className,
  children,
}: SegmentedTabsProps) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange} className={cn("w-full", className)}>
      <TabsPrimitive.List className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-card)] border border-hairline bg-subtle p-1">
        {items.map((item) => {
          const active = item.value === value;
          return (
            <TabsPrimitive.Trigger
              key={item.value}
              value={item.value}
              className={cn(
                "ds-focus relative inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-3 py-1.5 text-xs font-medium",
                "transition-colors duration-150 cursor-pointer select-none",
                active ? "text-ink" : "text-ink-secondary hover:text-ink",
              )}
            >
              {active ? (
                <motion.span
                  layoutId={layoutId}
                  transition={SPRING_INDICATOR}
                  className="absolute inset-0 rounded-[var(--radius-control)] border border-hairline bg-card shadow-[var(--shadow-xs)]"
                />
              ) : null}
              <span className="relative z-10 inline-flex items-center gap-1.5 [&_svg]:size-3.5">
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined ? (
                  <span className="rounded-[4px] bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">
                    {item.badge}
                  </span>
                ) : null}
              </span>
            </TabsPrimitive.Trigger>
          );
        })}
      </TabsPrimitive.List>

      {children}
    </TabsPrimitive.Root>
  );
}

export const TabsContent = TabsPrimitive.Content;
