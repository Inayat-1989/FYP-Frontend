import type { ReactNode } from "react";
import { ErrorBanner } from "@/components/StatusBadge";
import { CopyButton } from "@/components/ui/CopyButton";
import { Drawer } from "@/components/ui/Drawer";
import { cn } from "@/lib/cn";

export interface InspectorField {
  label: string;
  value: ReactNode;
  copyValue?: string;
  tabular?: boolean;
  rtl?: boolean;
  fullWidth?: boolean;
}

export interface InspectorSection {
  title: string;
  fields: InspectorField[];
}

export interface DetailInspectorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  badges?: ReactNode;
  mediaPreview?: ReactNode;
  sections: InspectorSection[];
  extraContent?: ReactNode;
  error?: unknown;
  footer?: ReactNode;
}

export function formatInspectorDate(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString();
}

export function DetailInspectorDrawer({
  open,
  onOpenChange,
  title,
  description,
  badges,
  mediaPreview,
  sections,
  extraContent,
  error,
  footer,
}: DetailInspectorDrawerProps) {
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="lg"
      footer={footer}
    >
      <div className="space-y-5">
        {badges ? <div className="flex flex-wrap items-center gap-1.5">{badges}</div> : null}

        <ErrorBanner error={error} />

        {mediaPreview ? (
          <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3">
            {mediaPreview}
          </div>
        ) : null}

        {sections.map((section) => (
          <div key={section.title} className="space-y-2.5">
            <h3 className="border-b border-hairline pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              {section.title}
            </h3>
            <dl className="grid gap-3 sm:grid-cols-2">
              {section.fields.map((field) => (
                <div
                  key={field.label}
                  className={cn(
                    "min-w-0 rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2",
                    field.fullWidth && "sm:col-span-2",
                  )}
                >
                  <dt className="text-[11px] font-medium text-ink-muted">{field.label}</dt>
                  <dd
                    dir={field.rtl ? "rtl" : undefined}
                    className={cn(
                      "mt-0.5 flex items-center justify-between gap-2 break-words text-xs font-medium text-ink",
                      field.tabular && "tabular-nums",
                    )}
                  >
                    <span className="min-w-0 flex-1 break-words">
                      {field.value === null || field.value === undefined || field.value === "" ? "—" : field.value}
                    </span>
                    {field.copyValue ? <CopyButton value={field.copyValue} label={`Copy ${field.label}`} /> : null}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}

        {extraContent}
      </div>
    </Drawer>
  );
}
