import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  hint?: string;
  error?: string | null;
  leadingIcon?: ReactNode;
  trailingSlot?: ReactNode;
  mono?: boolean;
  inputSize?: "sm" | "md" | "lg";
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    className,
    label,
    hint,
    error,
    leadingIcon,
    trailingSlot,
    mono = false,
    inputSize = "md",
    type = "text",
    id,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const isPassword = type === "password";
  const [showPassword, setShowPassword] = useState(false);

  const heightClass =
    inputSize === "sm" ? "h-8 text-xs" : inputSize === "lg" ? "h-10.5 text-sm" : "h-9 text-[13px]";

  return (
    <div className="flex w-full flex-col gap-1">
      {label ? (
        <label htmlFor={inputId} className="text-xs font-medium text-ink-secondary">
          {label}
          {props.required ? <span className="ms-0.5 text-danger">*</span> : null}
        </label>
      ) : null}

      <div className="relative flex items-center">
        {leadingIcon ? (
          <span className="pointer-events-none absolute start-2.5 flex items-center text-ink-muted [&_svg]:size-3.5">
            {leadingIcon}
          </span>
        ) : null}

        <input
          ref={ref}
          id={inputId}
          type={isPassword ? (showPassword ? "text" : "password") : type}
          aria-invalid={Boolean(error) || undefined}
          className={cn(
            "ds-focus w-full rounded-[var(--radius-control)] border bg-card text-ink placeholder:text-ink-muted",
            "transition-[border-color,box-shadow,background-color] duration-150",
            error
              ? "border-danger bg-danger-soft/25"
              : "border-hairline hover:border-border-strong focus:border-brand",
            heightClass,
            leadingIcon ? "ps-8.5" : "px-3",
            isPassword || trailingSlot ? "pe-8.5" : "pe-3",
            mono && "font-mono tabular-nums tracking-wide",
            "disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-60",
            className,
          )}
          {...props}
        />

        {isPassword ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((prev) => !prev)}
            className="ds-focus absolute end-1.5 flex size-6.5 items-center justify-center rounded-[var(--radius-xs)] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
        ) : trailingSlot ? (
          <div className="absolute end-2 flex items-center">{trailingSlot}</div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-[11px] font-medium text-danger">
          <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="text-[11px] text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
});
