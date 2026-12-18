import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SPRING_DRAWER } from "@/styles/motion";

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  side?: "right" | "left";
  size?: "md" | "lg";
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  dir?: "ltr" | "rtl";
}

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  size = "md",
  footer,
  children,
  className,
  dir,
}: DrawerProps) {
  const widthClass = size === "lg" ? "max-w-xl" : "max-w-md";
  const initialX = side === "right" ? "100%" : "-100%";
  const isRtl = dir === "rtl";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-50 bg-[var(--surface-overlay)] backdrop-blur-[2px]"
              />
            </DialogPrimitive.Overlay>

            <DialogPrimitive.Content asChild forceMount>
              <motion.aside
                dir={dir}
                initial={{ x: initialX }}
                animate={{ x: 0 }}
                exit={{ x: initialX }}
                transition={SPRING_DRAWER}
                className={cn(
                  "ds-root fixed inset-y-0 z-50 flex w-full flex-col border-hairline bg-card text-ink shadow-[var(--shadow-modal)] focus:outline-none",
                  side === "right" ? "right-0 border-l" : "left-0 border-r",
                  widthClass,
                  className,
                )}
              >
                <div className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-4">
                  <div className="min-w-0">
                    <DialogPrimitive.Title
                      className={cn(
                        "text-ink",
                        isRtl
                          ? "font-urdu-text text-lg leading-relaxed"
                          : "font-display text-base font-bold tracking-tight",
                      )}
                    >
                      {title}
                    </DialogPrimitive.Title>
                    {description ? (
                      <DialogPrimitive.Description
                        className={cn(
                          "mt-1 text-ink-secondary",
                          isRtl ? "font-urdu-text text-sm leading-loose" : "text-xs",
                        )}
                      >
                        {description}
                      </DialogPrimitive.Description>
                    ) : null}
                  </div>
                  <DialogPrimitive.Close
                    aria-label="Close drawer"
                    className="ds-focus inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    <X className="size-4" />
                  </DialogPrimitive.Close>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

                {footer ? (
                  <div className="flex items-center justify-end gap-2.5 border-t border-hairline bg-subtle/40 px-5 py-3.5">
                    {footer}
                  </div>
                ) : null}
              </motion.aside>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
