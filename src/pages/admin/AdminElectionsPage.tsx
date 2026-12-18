import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Scale,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { PaginatedResponse } from "@/api/client";
import {
  createElection,
  fetchElectionReconciliation,
  fetchElections,
  transitionElectionStatus,
  type ElectionReconciliationReport,
  type ElectionRecord,
  type ElectionStatus,
} from "@/api/elections";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { isPendingApprovalResponse } from "@/api/governance";
import { ElectionStatusBadge, ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { sanitizeElectionCode, sanitizeUrduText } from "@/lib/validators";

const NEXT_TRANSITIONS: Record<ElectionStatus, ElectionStatus[]> = {
  DRAFT: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["OPEN", "CANCELLED"],
  OPEN: ["SUSPENDED", "CLOSED"],
  SUSPENDED: ["OPEN", "CLOSED"],
  CLOSED: ["TALLYING"],
  TALLYING: ["CERTIFIED"],
  CERTIFIED: [],
  CANCELLED: [],
};

export function AdminElectionsPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [data, setData] = useState<PaginatedResponse<ElectionRecord> | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [selectedRecon, setSelectedRecon] = useState<ElectionReconciliationReport | null>(null);
  const [reconLoading, setReconLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newTitleUr, setNewTitleUr] = useState("");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");
  const [createDrawerError, setCreateDrawerError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);

  // Themed Confirm/Cancel Modal state for lifecycle transitions (F2-85)
  const [pendingTransition, setPendingTransition] = useState<{
    election: ElectionRecord;
    targetStatus: ElectionStatus;
  } | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [transitionError, setTransitionError] = useState<unknown>(null);

  // Row-click Side Detail Inspector state (F2-88)
  const [inspectElection, setInspectElection] = useState<ElectionRecord | null>(null);

  const loadElections = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchElections({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, statusFilter]);

  useEffect(() => {
    void loadElections();
  }, [loadElections]);

  async function handleInspectReconciliation(electionId: string) {
    setReconLoading(true);
    setError(null);
    try {
      const report = await fetchElectionReconciliation(electionId);
      setSelectedRecon(report);
    } catch (err) {
      setError(err);
    } finally {
      setReconLoading(false);
    }
  }

  function requestTransition(election: ElectionRecord, targetStatus: ElectionStatus) {
    setTransitionError(null);
    setPendingTransition({ election, targetStatus });
  }

  async function confirmTransition() {
    if (!pendingTransition) return;
    const { election, targetStatus } = pendingTransition;
    setTransitioning(true);
    setTransitionError(null);
    try {
      const updated = await transitionElectionStatus(election.id, {
        target_status: targetStatus,
        reason: `Admin Portal transition to ${targetStatus}`,
      });
      if (isPendingApprovalResponse(updated)) {
        toast.success(updated.message);
      } else {
        toast.success(`Election ${updated.code} is now ${updated.status}.`);
        if (inspectElection?.id === election.id) {
          setInspectElection(updated);
        }
      }
      setPendingTransition(null);
      await loadElections();
      if (selectedRecon?.election_id === election.id) {
        await handleInspectReconciliation(election.id);
      }
    } catch (err) {
      setTransitionError(err);
    } finally {
      setTransitioning(false);
    }
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setCreateDrawerError(null);

    const code = sanitizeElectionCode(newCode);
    if (code.length < 3) {
      setCreateDrawerError(new Error("Election Code must be 3–40 characters (letters, digits, hyphens, underscores)."));
      return;
    }
    if (newTitle.trim().length < 3) {
      setCreateDrawerError(new Error("Title (English) must be at least 3 characters."));
      return;
    }
    const startDate = new Date(newStart);
    const endDate = new Date(newEnd);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setCreateDrawerError(new Error("Please provide valid start and end timestamps."));
      return;
    }
    if (endDate <= startDate) {
      setCreateDrawerError(new Error("Scheduled End time must be strictly after Scheduled Start time."));
      return;
    }

    setCreating(true);
    try {
      const created = await createElection({
        code,
        title: newTitle.trim(),
        title_ur: newTitleUr.trim(),
        timezone_name: "Asia/Karachi",
        scheduled_start_at: startDate.toISOString(),
        scheduled_end_at: endDate.toISOString(),
      });
      setShowCreate(false);
      setNewCode("");
      setNewTitle("");
      setNewTitleUr("");
      setNewStart("");
      setNewEnd("");
      setCreateDrawerError(null);
      toast.success(`Created DRAFT election ${created.code}.`);
      await loadElections();
    } catch (err) {
      setCreateDrawerError(err);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Elections &amp; Reconciliation</h1>
          <p className="text-xs text-ink-muted">
            Manage election lifecycles and verify strict NA-vs-PA constituency reconciliation before scheduling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} loading={loading} onClick={() => void loadElections()}>
            Refresh
          </Button>
          {isElectionManagerOrAbove ? (
            <Button variant="primary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreate(true)}>
              New Draft Election
            </Button>
          ) : (
            <Badge tone="neutral">Read-Only</Badge>
          )}
        </div>
      </div>

      <ErrorBanner error={error} />

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Election Registry</CardTitle>
              <CardDescription>{data ? `${data.count} election(s)` : "Loading..."}</CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  placeholder="Search code or title..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="ds-focus h-8 w-52 max-w-full rounded-[var(--radius-control)] border border-hairline bg-card pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="ds-focus h-8 rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 text-xs text-ink"
              >
                <option value="">All Statuses</option>
                {(["DRAFT", "SCHEDULED", "OPEN", "SUSPENDED", "CLOSED", "TALLYING", "CERTIFIED", "CANCELLED"] as const).map(
                  (st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ),
                )}
              </select>

              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="ds-focus h-8 rounded-[var(--radius-control)] border border-hairline bg-card px-2 text-xs tabular-nums text-ink"
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} / page
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 text-center text-xs text-ink-muted">Loading elections...</div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<FileSpreadsheet />}
                title="No elections match your filter"
                description="Create a new draft election or clear your search and status filters."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">Election</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Schedule Window</th>
                    <th className="px-4 py-2.5">Setup</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {data.results.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setInspectElection(item)}
                      className="cursor-pointer transition-colors hover:bg-subtle/60"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink tabular-nums">{item.code}</div>
                        <div className="text-ink-secondary">{item.title}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <ElectionStatusBadge status={item.status} />
                          {item.is_configuration_frozen ? <Badge tone="neutral">Frozen</Badge> : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                        <div>Start: {new Date(item.scheduled_start_at).toLocaleString()}</div>
                        <div>End: {new Date(item.scheduled_end_at).toLocaleString()}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                        <div>
                          {item.constituency_count} constituencies · {item.block_mapping_count} blocks
                        </div>
                        <div>
                          {item.candidate_count} candidates · {item.polling_station_count} stations
                        </div>
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Scale />}
                            onClick={() => void handleInspectReconciliation(item.id)}
                          >
                            Check NA/PA
                          </Button>
                          {isElectionManagerOrAbove
                            ? NEXT_TRANSITIONS[item.status].map((target) => (
                                <Button
                                  key={target}
                                  variant={
                                    target === "CANCELLED" || target === "SUSPENDED" || target === "CLOSED"
                                      ? "danger-outline"
                                      : "primary"
                                  }
                                  size="sm"
                                  onClick={() => requestTransition(item, target)}
                                >
                                  → {target}
                                </Button>
                              ))
                            : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle/40 px-4 py-2.5 text-xs text-ink-secondary">
              <span className="tabular-nums">
                Page <strong className="text-ink">{data.current_page}</strong> of{" "}
                <strong className="text-ink">{Math.max(1, data.total_pages)}</strong> ({data.count} total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<ChevronLeft />}
                  disabled={!data.previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={<ChevronRight />}
                  disabled={!data.next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {reconLoading ? (
        <Card>
          <CardContent className="p-5 text-xs text-ink-muted">Running NA-vs-PA reconciliation check...</CardContent>
        </Card>
      ) : selectedRecon ? (
        <Card aria-label="NA vs PA Reconciliation Report">
          <CardHeader>
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Reconciliation Report: {selectedRecon.election_code}</CardTitle>
                <CardDescription className="tabular-nums">
                  NA Expected: <strong>{selectedRecon.total_na_expected_voters}</strong> · PA Sum:{" "}
                  <strong>{selectedRecon.total_pa_expected_voters}</strong> · Mapped Blocks:{" "}
                  <strong>{selectedRecon.total_block_mappings}</strong>
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={selectedRecon.is_reconciled ? "emerald" : "crimson"} dot>
                  {selectedRecon.is_reconciled ? "Reconciled" : "Mismatch (Blocked)"}
                </Badge>
                <Button variant="ghost" size="icon-sm" onClick={() => setSelectedRecon(null)} aria-label="Close report">
                  <X />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {selectedRecon.discrepancies.length > 0 ? (
              <div role="alert" className="space-y-2 rounded-[var(--radius-control)] border border-danger-border bg-danger-soft p-4 text-xs text-danger">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="size-4" />
                  <span>{selectedRecon.discrepancies.length} Blocking Discrepancy(ies)</span>
                </div>
                <ul className="list-disc space-y-1 pl-5">
                  {selectedRecon.discrepancies.map((item, idx) => (
                    <li key={`${item.code}-${idx}`}>
                      <strong>[{item.code}]</strong> {item.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div role="status" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-success-border bg-success-soft p-4 text-xs text-success">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>All National and Provincial constituency counts and block mappings match strictly. Ready to schedule.</span>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Create Election Drawer */}
      <Drawer
        open={showCreate}
        onOpenChange={(open) => {
          setShowCreate(open);
          if (!open) setCreateDrawerError(null);
        }}
        title="Create Draft Election"
        description="Configure election code, title, and schedule window."
      >
        <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-4" noValidate>
          <ErrorBanner error={createDrawerError} />

          <div className="space-y-1.5">
            <label htmlFor="elec-code" className="block text-xs font-medium text-ink-secondary">
              Election Code *
            </label>
            <input
              id="elec-code"
              type="text"
              minLength={3}
              maxLength={40}
              placeholder={`GE-${new Date().getFullYear()}-DEMO`}
              value={newCode}
              onChange={(e) => {
                setNewCode(sanitizeElectionCode(e.target.value));
                setCreateDrawerError(null);
              }}
              required
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs tabular-nums text-ink focus:border-brand"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="elec-title" className="block text-xs font-medium text-ink-secondary">
              Title (English) *
            </label>
            <input
              id="elec-title"
              type="text"
              minLength={3}
              maxLength={150}
              placeholder={`General Election ${new Date().getFullYear()}`}
              value={newTitle}
              onChange={(e) => {
                setNewTitle(e.target.value.slice(0, 150));
                setCreateDrawerError(null);
              }}
              required
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="elec-title-ur" className="block text-xs font-medium text-ink-secondary">
              Urdu Title (Optional — for Voter Booth TTS)
            </label>
            <input
              id="elec-title-ur"
              type="text"
              dir="rtl"
              maxLength={150}
              value={newTitleUr}
              onChange={(e) => setNewTitleUr(sanitizeUrduText(e.target.value, 150))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="elec-start" className="block text-xs font-medium text-ink-secondary">
                Scheduled Start *
              </label>
              <input
                id="elec-start"
                type="datetime-local"
                value={newStart}
                onChange={(e) => {
                  setNewStart(e.target.value);
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-2.5 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="elec-end" className="block text-xs font-medium text-ink-secondary">
                Scheduled End *
              </label>
              <input
                id="elec-end"
                type="datetime-local"
                min={newStart || undefined}
                value={newEnd}
                onChange={(e) => {
                  setNewEnd(e.target.value);
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-2.5 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={creating}
              disabled={newCode.length < 3 || newTitle.trim().length < 3 || !newStart || !newEnd}
            >
              Create Election
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Themed Election Lifecycle Confirm Modal (F2-85) */}
      <ConfirmDialog
        open={Boolean(pendingTransition)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingTransition(null);
            setTransitionError(null);
          }
        }}
        title={
          pendingTransition
            ? `Transition ${pendingTransition.election.code} → ${pendingTransition.targetStatus}`
            : "Confirm Election Transition"
        }
        description="Confirm this election lifecycle state transition."
        details={
          pendingTransition ? (
            <span>
              Transition election <strong>{pendingTransition.election.code}</strong> ({pendingTransition.election.title})
              from <strong>{pendingTransition.election.status}</strong> to{" "}
              <strong>{pendingTransition.targetStatus}</strong>?
              {pendingTransition.targetStatus === "CLOSED"
                ? " Closing voting ends active booth access and enables tallying."
                : pendingTransition.targetStatus === "SUSPENDED"
                  ? " Suspending immediately pauses active voting until re-opened."
                  : pendingTransition.targetStatus === "CANCELLED"
                    ? " Cancelled elections cannot be re-opened."
                    : ""}
            </span>
          ) : null
        }
        confirmLabel={pendingTransition ? `Confirm ${pendingTransition.targetStatus}` : "Confirm"}
        tone={
          pendingTransition &&
          (pendingTransition.targetStatus === "CANCELLED" ||
            pendingTransition.targetStatus === "CLOSED" ||
            pendingTransition.targetStatus === "SUSPENDED")
            ? "danger"
            : "brand"
        }
        loading={transitioning}
        error={transitionError}
        onConfirm={confirmTransition}
      />

      {/* Election Row Detail Inspector Drawer (F2-88) */}
      <DetailInspectorDrawer
        open={Boolean(inspectElection)}
        onOpenChange={(open) => !open && setInspectElection(null)}
        title={inspectElection ? `${inspectElection.code} — ${inspectElection.title}` : "Election Details"}
        description="Complete election schedule, setup counts, and audit metadata."
        badges={
          inspectElection ? (
            <>
              <ElectionStatusBadge status={inspectElection.status} />
              {inspectElection.is_configuration_frozen ? <Badge tone="neutral">Configuration Frozen</Badge> : null}
            </>
          ) : null
        }
        sections={
          inspectElection
            ? [
                {
                  title: "Identity & Localization",
                  fields: [
                    { label: "Election Code", value: inspectElection.code, copyValue: inspectElection.code, tabular: true },
                    { label: "Record ID", value: inspectElection.id, copyValue: inspectElection.id, tabular: true },
                    { label: "Title (English)", value: inspectElection.title, fullWidth: true },
                    { label: "Title (Urdu)", value: inspectElection.title_ur || "—", rtl: true, fullWidth: true },
                  ],
                },
                {
                  title: "Schedule & Configuration",
                  fields: [
                    { label: "Timezone", value: inspectElection.timezone_name },
                    { label: "Configuration Frozen", value: inspectElection.is_configuration_frozen ? "Yes" : "No" },
                    { label: "Scheduled Start", value: formatInspectorDate(inspectElection.scheduled_start_at), tabular: true },
                    { label: "Scheduled End", value: formatInspectorDate(inspectElection.scheduled_end_at), tabular: true },
                  ],
                },
                {
                  title: "Electoral Scope Counts",
                  fields: [
                    { label: "Constituencies", value: inspectElection.constituency_count, tabular: true },
                    { label: "Block Mappings", value: inspectElection.block_mapping_count, tabular: true },
                    { label: "Candidates", value: inspectElection.candidate_count, tabular: true },
                    { label: "Polling Stations", value: inspectElection.polling_station_count, tabular: true },
                  ],
                },
                {
                  title: "Audit Attribution",
                  fields: [
                    { label: "Created At", value: formatInspectorDate(inspectElection.created_at), tabular: true },
                    { label: "Updated At", value: formatInspectorDate(inspectElection.updated_at), tabular: true },
                  ],
                },
              ]
            : []
        }
        footer={
          inspectElection ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Scale />}
                onClick={() => {
                  const id = inspectElection.id;
                  setInspectElection(null);
                  void handleInspectReconciliation(id);
                }}
              >
                Check NA/PA
              </Button>
              {isElectionManagerOrAbove
                ? NEXT_TRANSITIONS[inspectElection.status].map((target) => (
                    <Button
                      key={target}
                      variant={
                        target === "CANCELLED" || target === "SUSPENDED" || target === "CLOSED"
                          ? "danger-outline"
                          : "primary"
                      }
                      size="sm"
                      onClick={() => requestTransition(inspectElection, target)}
                    >
                      → {target}
                    </Button>
                  ))
                : null}
            </div>
          ) : null
        }
      />
    </div>
  );
}
