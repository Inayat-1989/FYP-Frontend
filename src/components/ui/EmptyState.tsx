import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-border-strong bg-subtle/40 px-6 py-10 text-center",
        className,
      )}
    >
      <div className="mb-3 flex size-11 items-center justify-center rounded-[var(--radius-card)] border border-hairline bg-card text-brand shadow-[var(--shadow-xs)] [&_svg]:size-5">
        {icon}
      </div>
      <h4 className="font-display text-sm font-bold text-ink">{title}</h4>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-secondary">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
