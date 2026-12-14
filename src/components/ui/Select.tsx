import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

export interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export function Select({
  value,
  onValueChange,
  options,
  placeholder = "Select option",
  label,
  className,
  disabled = false,
}: SelectProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? <span className="text-xs font-semibold tracking-tight text-ink">{label}</span> : null}
      <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectPrimitive.Trigger className="ds-focus inline-flex h-9.5 w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-hairline bg-card px-3 text-sm text-ink transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer">
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon>
            <ChevronDown className="size-4 text-ink-muted" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={5}
            className="ds-root z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-card p-1 text-ink shadow-[var(--shadow-popover)]"
          >
            <SelectPrimitive.Viewport>
              {options.map((opt) => (
                <SelectPrimitive.Item
                  key={opt.value}
                  value={opt.value}
                  className="relative flex cursor-pointer select-none items-center justify-between gap-3 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink outline-none data-[highlighted]:bg-subtle data-[state=checked]:text-brand"
                >
                  <div>
                    <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                    {opt.hint ? <p className="text-[11px] text-ink-muted">{opt.hint}</p> : null}
                  </div>
                  <SelectPrimitive.ItemIndicator>
                    <Check className="size-3.5 text-brand" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}
