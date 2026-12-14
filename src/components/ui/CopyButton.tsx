import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";

export interface CopyButtonProps {
  value: string;
  label?: string;
  className?: string;
}

export function CopyButton({ value, label = "Copied to clipboard", className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(label, { description: value });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Unable to copy to clipboard");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={`Copy ${value}`}
      title="Copy"
      className={cn(
        "ds-focus inline-flex size-7 items-center justify-center rounded-[var(--radius-xs)] border border-transparent",
        "text-ink-muted transition-colors hover:border-hairline hover:bg-subtle hover:text-ink cursor-pointer",
        copied && "text-success border-success-border bg-success-soft",
        className,
      )}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}
