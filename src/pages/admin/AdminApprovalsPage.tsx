import {
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import {
  approveChangeRequest,
  fetchApprovalRequests,
  fetchGovernanceSummary,
  rejectChangeRequest,
  withdrawChangeRequest,
  type ApprovalStatus,
  type ChangeApprovalRequest,
  type GovernanceSummary,
} from "@/api/governance";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";

const STATUS_BADGE_TONE: Record<ApprovalStatus, "amber" | "emerald" | "crimson" | "neutral"> = {
  PENDING: "amber",
  APPROVED: "emerald",
  REJECTED: "crimson",
  WITHDRAWN: "neutral",
};

const REQUEST_TYPE_LABEL: Record<string, string> = {
  ELECTION_TRANSITION: "Election Transition",
  CITIZEN_CREATE: "Citizen Registration",
  CITIZEN_UPDATE: "Citizen Update",
  CITIZEN_SOFT_DELETE: "Citizen Soft-Delete",
  CSV_PROMOTE: "CSV Batch Promotion",
  MASTER_UPDATE: "Master Record Update",
  MASTER_SOFT_DELETE: "Master Soft-Delete",
};

export function AdminApprovalsPage() {
  const { user } = useAdminAuth();
  const isSuperAdminChecker = user?.role === "SUPER_ADMIN";

  const [summary, setSummary] = useState<GovernanceSummary | null>(null);
  const [items, setItems] = useState<ChangeApprovalRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);

  const [inspected, setInspected] = useState<ChangeApprovalRequest | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<{
    req: ChangeApprovalRequest;
    kind: "approve" | "reject" | "withdraw";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, listRes] = await Promise.all([
        fetchGovernanceSummary(),
        fetchApprovalRequests({
          status: statusFilter === "ALL" ? undefined : statusFilter,
          page_size: 50,
        }),
      ]);
      setSummary(sumRes);
      setItems(listRes.results);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Failed to load approval queue."));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function executeDecision() {
    if (!decisionTarget) return;
    if (decisionTarget.kind === "reject" && reviewNote.trim().length < 3) {
      toast.error("Please enter a clear rejection reason.");
      return;
    }
    setSubmitting(true);
    try {
      if (decisionTarget.kind === "approve") {
        await approveChangeRequest(decisionTarget.req.id, reviewNote.trim());
        toast.success("Change request approved and executed.");
      } else if (decisionTarget.kind === "reject") {
        await rejectChangeRequest(decisionTarget.req.id, reviewNote.trim());
        toast.success("Change request rejected.");
      } else {
        await withdrawChangeRequest(decisionTarget.req.id);
        toast.success("Change request withdrawn.");
      }
      setDecisionTarget(null);
      setReviewNote("");
      setInspected(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.accessibleMessage : "Action failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Maker-Checker Approvals Queue</h1>
          <p className="text-xs text-ink-muted">
            4-Eyes electoral governance: Election Managers propose sensitive mutations; only a different Super Admin can
            approve and seal them.
          </p>
        </div>

        <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} loading={loading} onClick={() => void loadData()}>
          Refresh
        </Button>
      </div>

      {!isSuperAdminChecker ? (
        <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-hairline bg-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>
            Signed in as <strong>{user?.role}</strong>. Only a <strong>SUPER_ADMIN</strong> (who did not submit the
            request) can approve or reject electoral change requests.
          </span>
        </div>
      ) : null}

      <ErrorBanner error={error} />

      {summary ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiStatCard label="Pending Review" value={summary.pending_count} icon={<Clock />} />
          <KpiStatCard label="Approved" value={summary.approved_count} icon={<CheckCircle2 />} />
          <KpiStatCard label="Rejected" value={summary.rejected_count} icon={<XCircle />} />
          <KpiStatCard label="Withdrawn" value={summary.withdrawn_count} icon={<Undo2 />} />
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Approval Requests</CardTitle>
            <CardDescription>Click any row to inspect the full before/after diff and audit metadata.</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(["PENDING", "APPROVED", "REJECTED", "WITHDRAWN", "ALL"] as const).map((st) => (
              <Button
                key={st}
                size="sm"
                variant={statusFilter === st ? "primary" : "secondary"}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {items.length === 0 && !loading ? (
            <EmptyState
              icon={<ShieldCheck />}
              title="No approval requests"
              description={`There are no ${statusFilter.toLowerCase()} change requests right now.`}
            />
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius-control)] border border-hairline">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                  <tr>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Target</th>
                    <th className="px-3 py-2.5">Submitted By</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {items.map((req) => {
                    const isSelf = user?.id === req.requested_by;
                    const canApprove = isSuperAdminChecker && req.status === "PENDING" && !isSelf;
                    const canWithdraw = isSelf && req.status === "PENDING";
                    return (
                      <tr
                        key={req.id}
                        onClick={() => setInspected(req)}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-3 py-2.5 font-medium text-ink">
                          {REQUEST_TYPE_LABEL[req.request_type] ?? req.request_type}
                        </td>
                        <td className="px-3 py-2.5 text-ink-secondary">
                          <div className="font-medium text-ink">{req.target_label}</div>
                          <div className="text-[11px] text-ink-muted">{req.target_model}</div>
                        </td>
                        <td className="px-3 py-2.5 text-ink-secondary">
                          <div>{req.requested_by_username}</div>
                          <div className="text-[11px] text-ink-muted">{req.requested_by_role}</div>
                        </td>
                        <td className="max-w-xs truncate px-3 py-2.5 text-ink-secondary">{req.reason}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={STATUS_BADGE_TONE[req.status]}>{req.status}</Badge>
                        </td>
                        <td
                          className="px-3 py-2.5 text-right"
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            {canApprove ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => {
                                    setReviewNote("");
                                    setDecisionTarget({ req, kind: "approve" });
                                  }}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setReviewNote("");
                                    setDecisionTarget({ req, kind: "reject" });
                                  }}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : null}
                            {canWithdraw ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setDecisionTarget({ req, kind: "withdraw" })}
                              >
                                Withdraw
                              </Button>
                            ) : null}
                            {!canApprove && !canWithdraw ? (
                              <span className="text-[11px] text-ink-muted">
                                {req.reviewed_by_username ? `By ${req.reviewed_by_username}` : "View"}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <DetailInspectorDrawer
        open={inspected !== null}
        onOpenChange={(open) => {
          if (!open) setInspected(null);
        }}
        title={inspected ? `${REQUEST_TYPE_LABEL[inspected.request_type] ?? inspected.request_type}` : "Request Detail"}
        description={inspected?.target_label}
        badges={inspected ? <Badge tone={STATUS_BADGE_TONE[inspected.status]}>{inspected.status}</Badge> : null}
        sections={
          inspected
            ? [
                {
                  title: "Request Overview",
                  fields: [
                    { label: "Request ID", value: inspected.id, copyValue: inspected.id, tabular: true },
                    { label: "Target Model", value: inspected.target_model },
                    { label: "Target ID", value: inspected.target_id || "NEW", tabular: true },
                    {
                      label: "Requested By",
                      value: `${inspected.requested_by_username} (${inspected.requested_by_role})`,
                    },
                    { label: "Submitted At", value: formatInspectorDate(inspected.created_at), tabular: true },
                    { label: "Reviewed By", value: inspected.reviewed_by_username ?? "Pending" },
                    { label: "Reason", value: inspected.reason, fullWidth: true },
                    { label: "Review Note", value: inspected.review_note || "—", fullWidth: true },
                  ],
                },
                {
                  title: "Before / Proposed / Result Diff",
                  fields: [
                    {
                      label: "Before Snapshot",
                      value: (
                        <pre className="overflow-x-auto whitespace-pre-wrap text-[11px] font-normal">
                          {JSON.stringify(inspected.before_snapshot, null, 2)}
                        </pre>
                      ),
                      fullWidth: true,
                    },
                    {
                      label: "Proposed Changes",
                      value: (
                        <pre className="overflow-x-auto whitespace-pre-wrap text-[11px] font-normal">
                          {JSON.stringify(inspected.safe_proposed_payload, null, 2)}
                        </pre>
                      ),
                      fullWidth: true,
                    },
                    {
                      label: "Executed Result",
                      value: (
                        <pre className="overflow-x-auto whitespace-pre-wrap text-[11px] font-normal">
                          {JSON.stringify(inspected.executed_result, null, 2)}
                        </pre>
                      ),
                      fullWidth: true,
                    },
                  ],
                },
              ]
            : []
        }
      />

      <ConfirmDialog
        open={decisionTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDecisionTarget(null);
        }}
        title={
          decisionTarget?.kind === "approve"
            ? "Approve & Execute Change Request"
            : decisionTarget?.kind === "reject"
              ? "Reject Change Request"
              : "Withdraw Pending Request"
        }
        description={
          decisionTarget
            ? `${REQUEST_TYPE_LABEL[decisionTarget.req.request_type] ?? decisionTarget.req.request_type} — ${decisionTarget.req.target_label}`
            : ""
        }
        confirmLabel={
          decisionTarget?.kind === "approve"
            ? "Approve & Execute"
            : decisionTarget?.kind === "reject"
              ? "Reject Request"
              : "Withdraw"
        }
        tone={decisionTarget?.kind === "reject" ? "danger" : "brand"}
        loading={submitting}
        onConfirm={() => void executeDecision()}
        details={
          decisionTarget && decisionTarget.kind !== "withdraw" ? (
            <div className="space-y-2">
              <p className="text-xs text-ink">
                {REQUEST_TYPE_LABEL[decisionTarget.req.request_type] ?? decisionTarget.req.request_type} —{" "}
                <strong>{decisionTarget.req.target_label}</strong>
              </p>
              <label className="block text-xs font-medium text-ink">
                {decisionTarget.kind === "reject" ? "Rejection Reason (Required)" : "Approval Note (Optional)"}
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  decisionTarget.kind === "reject"
                    ? "Explain why this change is rejected..."
                    : "Optional audit note for the approval log..."
                }
                className="ds-focus w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 py-2 text-xs text-ink"
              />
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
