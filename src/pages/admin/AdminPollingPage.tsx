import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Hash,
  MapPinned,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { PaginatedResponse } from "@/api/client";
import { fetchElections, type ElectionRecord } from "@/api/elections";
import {
  createPollingStation,
  fetchElectionPollingStations,
  fetchPollingStations,
  fetchSerialRanges,
  type ElectionPollingStationRecord,
  type PollingStationRecord,
  type PollingStationSerialRangeRecord,
} from "@/api/electoral";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  PAKISTAN_PROVINCES,
  sanitizeElectionCode,
  sanitizeLocationName,
  sanitizeUrduText,
} from "@/lib/validators";

type PollingTab = "stations" | "election_stations" | "serial_ranges";

export function AdminPollingPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [tab, setTab] = useState<PollingTab>("stations");
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [electionFilter, setElectionFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [stations, setStations] = useState<PaginatedResponse<PollingStationRecord> | null>(null);
  const [electionStations, setElectionStations] =
    useState<PaginatedResponse<ElectionPollingStationRecord> | null>(null);
  const [serialRanges, setSerialRanges] = useState<PaginatedResponse<PollingStationSerialRangeRecord> | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nameUr, setNameUr] = useState("");
  const [province, setProvince] = useState("Punjab");
  const [city, setCity] = useState("Lahore");
  const [address, setAddress] = useState("");
  const [accessible, setAccessible] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const res = await fetchElections({ page: 1, page_size: 100 });
      setElections(res.results);
    } catch {
      // Non-blocking
    }
  }, []);

  const loadActiveTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = {
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        election: electionFilter || undefined,
      };
      if (tab === "stations") {
        setStations(await fetchPollingStations(query));
      } else if (tab === "election_stations") {
        setElectionStations(await fetchElectionPollingStations(query));
      } else {
        setSerialRanges(await fetchSerialRanges(query));
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [electionFilter, page, pageSize, search, tab]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadActiveTab();
  }, [loadActiveTab]);

  async function handleCreateStation(event: FormEvent) {
    event.preventDefault();
    if (code.length < 3 || name.trim().length < 2 || city.trim().length < 2) {
      toast.error("Provide a valid polling station code, name, and city.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createPollingStation({
        code,
        name: name.trim(),
        name_ur: nameUr.trim(),
        province,
        city: city.trim(),
        address: address.trim(),
        is_accessible_venue: accessible,
      });
      toast.success(`Polling station ${created.code} created.`);
      setShowCreate(false);
      setCode("");
      setName("");
      setNameUr("");
      setAddress("");
      await loadActiveTab();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const activePageData =
    tab === "stations" ? stations : tab === "election_stations" ? electionStations : serialRanges;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Polling Stations &amp; Serial Ranges</h1>
          <p className="text-xs text-ink-muted">
            Inspect accessible polling stations, per-election booth allocations, and non-overlapping voter serial ranges.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw />}
            loading={loading}
            onClick={() => void loadActiveTab()}
          >
            Refresh
          </Button>
          {isElectionManagerOrAbove ? (
            <Button variant="primary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreate(true)}>
              New Polling Station
            </Button>
          ) : null}
        </div>
      </div>

      <ErrorBanner error={error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiStatCard
          label="Polling Stations"
          value={stations?.count ?? "—"}
          icon={<Building2 />}
          tone="brand"
        />
        <KpiStatCard
          label="Election Stations"
          value={electionStations?.count ?? "—"}
          icon={<MapPinned />}
          tone="teal"
        />
        <KpiStatCard
          label="Serial Ranges"
          value={serialRanges?.count ?? "—"}
          icon={<Hash />}
          tone="brand"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["stations", "Polling Stations"],
                  ["election_stations", "Election Stations"],
                  ["serial_ranges", "Serial Ranges"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  variant={tab === key ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => {
                    setTab(key);
                    setPage(1);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab !== "stations" ? (
                <select
                  aria-label="Filter by election"
                  value={electionFilter}
                  onChange={(e) => {
                    setElectionFilter(e.target.value);
                    setPage(1);
                  }}
                  className="ds-focus h-8 rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 text-xs text-ink"
                >
                  <option value="">All Elections</option>
                  {elections.map((el) => (
                    <option key={el.id} value={el.id}>
                      {el.code} ({el.status})
                    </option>
                  ))}
                </select>
              ) : null}

              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  placeholder="Search station, block, city..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="ds-focus h-8 w-48 max-w-full rounded-[var(--radius-control)] border border-hairline bg-card pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>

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
            <div className="p-6 text-center text-xs text-ink-muted">Loading polling records...</div>
          ) : !activePageData || activePageData.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Building2 />}
                title="No polling records found"
                description="Register polling stations or upload Polling Stations / Serial Ranges CSVs from CSV Data Imports."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              {tab === "stations" && stations ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Venue Name</th>
                      <th className="px-4 py-2.5">City &amp; Province</th>
                      <th className="px-4 py-2.5">Accessibility</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {stations.results.map((st) => (
                      <tr key={st.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">{st.code}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{st.name}</div>
                          {st.address ? <div className="text-[11px] text-ink-muted">{st.address}</div> : null}
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          {st.city}, {st.province}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={st.is_accessible_venue ? "emerald" : "amber"}>
                            {st.is_accessible_venue ? "Accessible Venue" : "Standard"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={st.is_active ? "emerald" : "neutral"}>
                            {st.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : tab === "election_stations" && electionStations ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Election</th>
                      <th className="px-4 py-2.5">Station</th>
                      <th className="px-4 py-2.5 text-right">Booth Count</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {electionStations.results.map((es) => (
                      <tr key={es.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          {es.election_code}
                        </td>
                        <td className="px-4 py-3 text-ink">
                          <span className="font-semibold">{es.polling_station_code}</span>{" "}
                          <span className="text-ink-muted">— {es.polling_station_name}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">{es.booth_count}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={es.is_active ? "emerald" : "neutral"}>
                            {es.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : serialRanges ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Election</th>
                      <th className="px-4 py-2.5">Block Code</th>
                      <th className="px-4 py-2.5">Station</th>
                      <th className="px-4 py-2.5">Seat</th>
                      <th className="px-4 py-2.5">Serial Range</th>
                      <th className="px-4 py-2.5 text-right">Capacity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {serialRanges.results.map((sr) => (
                      <tr key={sr.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          {sr.election_code}
                        </td>
                        <td className="px-4 py-3 font-medium text-ink tabular-nums">{sr.block_code_value}</td>
                        <td className="px-4 py-3 text-ink-secondary tabular-nums">{sr.polling_station_code}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={sr.assembly_type === "NATIONAL" ? "brand" : "teal"}>{sr.constituency_code}</Badge>
                        </td>
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          #{sr.serial_start} – #{sr.serial_end}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">{sr.capacity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          )}

          {activePageData ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle/40 px-4 py-2.5 text-xs text-ink-secondary">
              <span className="tabular-nums">
                Page <strong className="text-ink">{activePageData.current_page}</strong> of{" "}
                <strong className="text-ink">{Math.max(1, activePageData.total_pages)}</strong> ({activePageData.count}{" "}
                total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<ChevronLeft />}
                  disabled={!activePageData.previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={<ChevronRight />}
                  disabled={!activePageData.next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* New Polling Station Drawer */}
      <Drawer open={showCreate} onOpenChange={setShowCreate} title="Register Polling Station">
        <form onSubmit={(e) => void handleCreateStation(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="ps-code" className="block text-xs font-medium text-ink-secondary">
                Station Code *
              </label>
              <input
                id="ps-code"
                type="text"
                maxLength={32}
                placeholder="e.g. PS-LHR-01"
                value={code}
                onChange={(e) => setCode(sanitizeElectionCode(e.target.value, 32))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="ps-prov" className="block text-xs font-medium text-ink-secondary">
                Province *
              </label>
              <select
                id="ps-prov"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                {PAKISTAN_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="ps-name" className="block text-xs font-medium text-ink-secondary">
                Venue Name *
              </label>
              <input
                id="ps-name"
                type="text"
                maxLength={140}
                placeholder="e.g. Govt High School Model Town"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 140))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="ps-city" className="block text-xs font-medium text-ink-secondary">
                City *
              </label>
              <input
                id="ps-city"
                type="text"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(sanitizeLocationName(e.target.value))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ps-name-ur" className="block text-xs font-medium text-ink-secondary">
              Urdu Name (Optional — TTS)
            </label>
            <input
              id="ps-name-ur"
              type="text"
              dir={nameUr ? "rtl" : "ltr"}
              maxLength={140}
              placeholder="Urdu script (optional)"
              value={nameUr}
              onChange={(e) => setNameUr(sanitizeUrduText(e.target.value))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ps-addr" className="block text-xs font-medium text-ink-secondary">
              Street Address
            </label>
            <input
              id="ps-addr"
              type="text"
              maxLength={250}
              value={address}
              onChange={(e) => setAddress(e.target.value.slice(0, 250))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={accessible}
              onChange={(e) => setAccessible(e.target.checked)}
              className="size-4 accent-[var(--brand-primary)]"
            />
            <span>Wheelchair &amp; visually impaired accessible polling venue</span>
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submitting}>
              Create Polling Station
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
