import { useEffect, useState, type ReactNode } from "react";
import { Kbd } from "@/components/ui/Kbd";
import { cn } from "@/lib/cn";

export interface TactileKeyAction {
  keyCode: string;
  keyLabel: string;
  label: string;
  icon?: ReactNode;
  emphasis?: "primary" | "default" | "danger";
  onTrigger?: () => void;
}

export interface TactileKeybarProps {
  actions: TactileKeyAction[];
  dir?: "ltr" | "rtl";
  className?: string;
}

/**
 * Slim ADR-022 Reactive Keyboard Shortcut Bar:
 * Whisper-clean horizontal dock whose keycaps highlight smoothly on live keypress.
 */
export function TactileKeybar({ actions, dir = "ltr", className }: TactileKeybarProps) {
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    function normalize(key: string): string {
      if (key === "Escape") return "escape";
      if (key === "Enter") return "enter";
      if (key === "Tab") return "tab";
      if (key === " ") return "space";
      return key.toLowerCase();
    }

    function onKeyDown(event: KeyboardEvent) {
      const k = normalize(event.key);
      setPressedKeys((prev) => {
        if (prev.has(k)) return prev;
        const next = new Set(prev);
        next.add(k);
        return next;
      });
    }

    function onKeyUp(event: KeyboardEvent) {
      const k = normalize(event.key);
      setPressedKeys((prev) => {
        if (!prev.has(k)) return prev;
        const next = new Set(prev);
        next.delete(k);
        return next;
      });
    }

    function onBlur() {
      setPressedKeys(new Set());
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <div
      dir={dir}
      className={cn(
        "flex flex-wrap items-center justify-between gap-1.5 rounded-[var(--radius-card)] border border-hairline bg-card/85 px-2.5 py-1.5",
        className,
      )}
    >
      {actions.map((action) => {
        const isPressed = pressedKeys.has(action.keyCode.toLowerCase());
        return (
          <button
            key={action.keyCode}
            type="button"
            onClick={action.onTrigger}
            className={cn(
              "ds-focus inline-flex items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-start",
              "transition-[transform,background-color,color] duration-120 cursor-pointer",
              action.emphasis === "primary"
                ? "bg-brand-soft/80 text-brand hover:bg-brand-soft"
                : action.emphasis === "danger"
                  ? "text-danger hover:bg-danger-soft/60"
                  : "text-ink-secondary hover:bg-subtle hover:text-ink",
              isPressed && "scale-[0.97] bg-brand-soft text-brand",
            )}
          >
            <Kbd pressed={isPressed}>{action.keyLabel}</Kbd>
            <span className={cn("text-xs font-medium", dir === "rtl" && "font-urdu-text text-[13px] leading-normal")}>
              {action.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
