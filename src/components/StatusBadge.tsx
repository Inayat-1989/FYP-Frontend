import { AlertCircle } from "lucide-react";
import type { AdminRole } from "@/api/accounts";
import { ApiError } from "@/api/client";
import type { ElectionStatus } from "@/api/elections";
import { Badge } from "@/components/ui/Badge";

export function RoleBadge({ role }: { role: AdminRole | string }) {
  const tone =
    role === "CREATOR_SUPERUSER"
      ? "crimson"
      : role === "SUPER_ADMIN"
        ? "brand"
        : role === "ELECTION_MANAGER"
          ? "amber"
          : "neutral";
  return <Badge tone={tone}>{role.replace(/_/g, " ")}</Badge>;
}

export function ElectionStatusBadge({ status }: { status: ElectionStatus | string }) {
  const tone =
    status === "OPEN" || status === "CERTIFIED"
      ? "emerald"
      : status === "SCHEDULED" || status === "TALLYING"
        ? "brand"
        : status === "SUSPENDED" || status === "DRAFT"
          ? "amber"
          : "crimson";
  return (
    <Badge tone={tone} dot={status === "OPEN"} pulse={status === "OPEN"}>
      {status}
    </Badge>
  );
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null;

  const message =
    error instanceof ApiError
      ? error.accessibleMessage
      : error instanceof Error
        ? error.message
        : String(error);

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span className="break-words">{message}</span>
    </div>
  );
}
