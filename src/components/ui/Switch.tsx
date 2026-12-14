import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/cn";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export function Switch({ checked, onCheckedChange, label, description, disabled = false, id }: SwitchProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex items-center justify-between gap-3 select-none",
        disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
      )}
    >
      {label || description ? (
        <span className="flex flex-col">
          {label ? <span className="text-xs font-semibold text-ink">{label}</span> : null}
          {description ? <span className="text-[11px] text-ink-muted">{description}</span> : null}
        </span>
      ) : null}

      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          "ds-focus relative inline-flex h-5.5 w-9.5 shrink-0 items-center rounded-full border border-transparent transition-colors duration-150",
          checked ? "bg-brand" : "bg-border-strong",
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            "block size-4 rounded-full bg-white shadow-sm transition-transform duration-150",
            checked ? "translate-x-4.5" : "translate-x-0.5",
          )}
        />
      </SwitchPrimitive.Root>
    </label>
  );
}
