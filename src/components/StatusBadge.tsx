import type { AdminRole } from "../api/accounts";
import { ApiError } from "../api/client";
import type { ElectionStatus } from "../api/elections";

export function RoleBadge({ role }: { role: AdminRole | string }) {
  const variant =
    role === "CREATOR_SUPERUSER"
      ? "badge-danger"
      : role === "SUPER_ADMIN"
        ? "badge-primary"
        : role === "ELECTION_MANAGER"
          ? "badge-warning"
          : "badge-neutral";
  return <span className={`badge ${variant}`}>{role.replace(/_/g, " ")}</span>;
}

export function ElectionStatusBadge({ status }: { status: ElectionStatus | string }) {
  const variant =
    status === "OPEN" || status === "CERTIFIED"
      ? "badge-success"
      : status === "SCHEDULED" || status === "TALLYING"
        ? "badge-primary"
        : status === "SUSPENDED" || status === "DRAFT"
          ? "badge-warning"
          : "badge-danger";
  return <span className={`badge ${variant}`}>{status}</span>;
}

function formatErrorDetails(details: unknown): string[] {
  if (!details || typeof details !== "object") {
    return [];
  }
  const lines: string[] = [];
  for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
    if (value === null || value === undefined || value === "") {
      continue;
    }
    if (Array.isArray(value)) {
      const rendered = value.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join("; ");
      if (rendered) {
        lines.push(`${key}: ${rendered}`);
      }
    } else if (typeof value === "object") {
      lines.push(`${key}: ${JSON.stringify(value)}`);
    } else {
      lines.push(`${key}: ${String(value)}`);
    }
  }
  return lines;
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) {
    return null;
  }
  if (error instanceof ApiError) {
    const detailLines = formatErrorDetails(error.details);
    return (
      <div className="alert alert-error" role="alert">
        <strong>{error.accessibleMessage}</strong>
        {detailLines.length > 0 ? (
          <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.15rem", fontSize: "0.82rem" }}>
            {detailLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
        <div style={{ marginTop: "0.3rem", fontSize: "0.78rem", opacity: 0.85 }}>
          Code: <span className="mono">{error.code}</span>
          {error.requestId ? (
            <>
              {" "}
              | Request ID: <span className="mono">{error.requestId}</span>
            </>
          ) : null}
        </div>
      </div>
    );
  }
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className="alert alert-error" role="alert">
      {msg}
    </div>
  );
}
