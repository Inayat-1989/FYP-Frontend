import { ChevronLeft, ChevronRight, RefreshCw, ScrollText, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchAuditEvents, type AuditEventRecord } from "@/api/accounts";
import type { PaginatedResponse } from "@/api/client";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { ErrorBanner, RoleBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export function AdminAuditPage() {
  const [data, setData] = useState<PaginatedResponse<AuditEventRecord> | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [inspectEvent, setInspectEvent] = useState<AuditEventRecord | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuditEvents({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Audit Trail</h1>
          <p className="text-xs text-ink-muted">Immutable append-only ledger of administrative and security events.</p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} loading={loading} onClick={() => void loadAudit()}>
          Refresh
        </Button>
      </div>

      <ErrorBanner error={error} />

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Recorded Events</CardTitle>
              <CardDescription>{data ? `${data.count} total event(s)` : "Loading..."}</CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  placeholder="Search action, actor, or reason..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="ds-focus h-8 w-56 max-w-full rounded-[var(--radius-control)] border border-hairline bg-card pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                <span>Rows</span>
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
                      {size}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 text-center text-xs text-ink-muted">Loading audit events...</div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<ScrollText />} title="No audit events found" description="Try adjusting your search query." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5 whitespace-nowrap">Timestamp</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Action</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Resource</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Actor</th>
                    <th className="px-4 py-2.5">Reason &amp; IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {data.results.map((ev) => (
                    <tr
                      key={ev.id}
                      onClick={() => setInspectEvent(ev)}
                      className="cursor-pointer transition-colors hover:bg-subtle/60"
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                        {new Date(ev.occurred_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">{ev.action}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{ev.resource_type}</div>
                        {ev.resource_id ? (
                          <div className="max-w-[180px] truncate text-[11px] text-ink-muted tabular-nums">{ev.resource_id}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{ev.actor_username || "System"}</div>
                        {ev.actor_role ? (
                          <div className="mt-1">
                            <RoleBadge role={ev.actor_role} />
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <div className="text-ink-secondary break-words">{ev.reason || "—"}</div>
                        {ev.ip_address ? (
                          <div className="mt-0.5 text-[11px] text-ink-muted tabular-nums">IP: {ev.ip_address}</div>
                        ) : null}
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
                <strong className="text-ink">{Math.max(1, data.total_pages)}</strong> ({data.count} events)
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

      {/* Row-Click Audit Event Detail Inspector Drawer (F2-88) */}
      <DetailInspectorDrawer
        open={Boolean(inspectEvent)}
        onOpenChange={(open) => !open && setInspectEvent(null)}
        title={inspectEvent ? inspectEvent.action : "Audit Event"}
        description="Immutable append-only security and governance audit record."
        badges={
          inspectEvent ? (
            <>
              <Badge tone="brand">{inspectEvent.resource_type}</Badge>
              {inspectEvent.actor_role ? <RoleBadge role={inspectEvent.actor_role} /> : <Badge tone="neutral">System</Badge>}
            </>
          ) : null
        }
        sections={
          inspectEvent
            ? [
                {
                  title: "Event Summary",
                  fields: [
                    { label: "Action", value: inspectEvent.action, copyValue: inspectEvent.action },
                    { label: "Occurred At", value: formatInspectorDate(inspectEvent.occurred_at), tabular: true },
                    { label: "Resource Type", value: inspectEvent.resource_type },
                    { label: "Resource ID", value: inspectEvent.resource_id || "—", copyValue: inspectEvent.resource_id || undefined, tabular: true },
                    { label: "Reason", value: inspectEvent.reason || "—", fullWidth: true },
                  ],
                },
                {
                  title: "Actor & Request Origin",
                  fields: [
                    { label: "Actor Username", value: inspectEvent.actor_username || "System" },
                    { label: "Actor Role", value: inspectEvent.actor_role || "System" },
                    { label: "IP Address", value: inspectEvent.ip_address || "—", tabular: true },
                    { label: "Event ID", value: inspectEvent.id, copyValue: inspectEvent.id, tabular: true },
                  ],
                },
              ]
            : []
        }
        extraContent={
          inspectEvent && inspectEvent.metadata && Object.keys(inspectEvent.metadata).length > 0 ? (
            <div className="space-y-2">
              <h3 className="border-b border-hairline pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Structured Metadata
              </h3>
              <pre className="overflow-x-auto rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3 text-[11px] text-ink-secondary">
                {JSON.stringify(inspectEvent.metadata, null, 2)}
              </pre>
            </div>
          ) : null
        }
      />
    </div>
  );
}
