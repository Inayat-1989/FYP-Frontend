import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  [
    "ds-focus relative inline-flex max-w-full items-center justify-center gap-1.5 whitespace-nowrap font-medium tracking-[-0.01em]",
    "rounded-[var(--radius-control)] border select-none cursor-pointer",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out",
    "active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: [
          "bg-brand text-brand-fg border-brand",
          "shadow-[var(--shadow-control)]",
          "hover:bg-brand-hover hover:border-brand-hover",
          "active:bg-brand-active",
        ],
        secondary: [
          "bg-card text-ink border-hairline",
          "shadow-[var(--shadow-xs)]",
          "hover:bg-subtle hover:border-border-strong",
          "active:bg-surface-hover",
        ],
        outline: [
          "bg-transparent text-brand border-brand-soft-border",
          "hover:bg-brand-soft hover:border-brand",
        ],
        ghost: [
          "bg-transparent text-ink-secondary border-transparent",
          "hover:bg-subtle hover:text-ink",
        ],
        danger: [
          "bg-danger text-white border-danger",
          "shadow-[var(--shadow-control)]",
          "hover:bg-danger-hover hover:border-danger-hover",
        ],
        "danger-outline": [
          "bg-danger-soft/70 text-danger border-danger-border",
          "hover:bg-danger hover:text-white hover:border-danger",
        ],
        "civic-xl": [
          "bg-brand text-brand-fg border-brand font-medium",
          "shadow-[0_1px_3px_rgba(2,77,39,0.2),inset_0_1px_0_rgba(255,255,255,0.14)]",
          "hover:bg-brand-hover hover:shadow-[0_4px_14px_-2px_rgba(2,77,39,0.26)]",
        ],
      },
      size: {
        sm: "h-7.5 px-2.5 text-xs [&_svg]:size-3.5",
        md: "h-8.5 px-3 text-[13px] [&_svg]:size-3.5",
        lg: "h-10 px-4 text-sm [&_svg]:size-4",
        xl: "h-11 px-5 text-sm [&_svg]:size-4",
        icon: "size-8.5 p-0 [&_svg]:size-4",
        "icon-sm": "size-7.5 p-0 [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  loadingText?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    asChild = false,
    loading = false,
    loadingText,
    leftIcon,
    rightIcon,
    disabled,
    children,
    type = "button",
    ...props
  },
  ref,
) {
  if (asChild) {
    return (
      <Slot ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : leftIcon}
      <span>{loading && loadingText ? loadingText : children}</span>
      {!loading ? rightIcon : null}
    </button>
  );
});
