import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { ErrorBanner } from "@/components/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { cn } from "@/lib/cn";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  details?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "brand";
  loading?: boolean;
  error?: unknown;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  details,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "brand",
  loading = false,
  error = null,
  onConfirm,
}: ConfirmDialogProps) {
  const iconBoxClass =
    tone === "danger"
      ? "border-danger-border bg-danger-soft text-danger"
      : tone === "warning"
        ? "border-warning-border bg-warning-soft text-warning"
        : "border-brand/25 bg-brand-soft text-brand";

  const Icon = tone === "danger" ? ShieldAlert : tone === "warning" ? AlertTriangle : ShieldCheck;

  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent
        size="sm"
        title={title}
        description={description}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant={tone === "danger" ? "danger" : "primary"}
              size="md"
              loading={loading}
              onClick={() => void onConfirm()}
            >
              {confirmLabel}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className={cn("flex items-start gap-3 rounded-[var(--radius-control)] border p-3 text-xs", iconBoxClass)}>
            <Icon className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1 leading-relaxed text-ink">
              {details ?? description}
            </div>
          </div>
          <ErrorBanner error={error} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
