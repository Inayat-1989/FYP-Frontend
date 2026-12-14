import {
  ChevronLeft,
  ChevronRight,
  GitMerge,
  Grid2x2,
  Landmark,
  MapPin,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { PaginatedResponse } from "@/api/client";
import { fetchElections, type ElectionRecord } from "@/api/elections";
import {
  createBlockCode,
  createConstituency,
  fetchBlockMappings,
  fetchBlocks,
  fetchConstituencies,
  fetchElectionConstituencies,
  type BlockCodeRecord,
  type ConstituencyRecord,
  type ElectionBlockMappingRecord,
  type ElectionConstituencyRecord,
} from "@/api/electoral";
import type { AssemblyType } from "@/api/voting";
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

type SetupTab = "constituencies" | "blocks" | "election_constituencies" | "mappings";

export function AdminElectoralSetupPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [tab, setTab] = useState<SetupTab>("constituencies");
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [electionFilter, setElectionFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [constituencies, setConstituencies] = useState<PaginatedResponse<ConstituencyRecord> | null>(null);
  const [blocks, setBlocks] = useState<PaginatedResponse<BlockCodeRecord> | null>(null);
  const [electionConstituencies, setElectionConstituencies] =
    useState<PaginatedResponse<ElectionConstituencyRecord> | null>(null);
  const [mappings, setMappings] = useState<PaginatedResponse<ElectionBlockMappingRecord> | null>(null);
  const [naList, setNaList] = useState<ConstituencyRecord[]>([]);

  // Create Constituency drawer
  const [showCreateConst, setShowCreateConst] = useState(false);
  const [constCode, setConstCode] = useState("");
  const [constName, setConstName] = useState("");
  const [constNameUr, setConstNameUr] = useState("");
  const [constType, setConstType] = useState<AssemblyType>("NATIONAL");
  const [parentNaId, setParentNaId] = useState("");
  const [constProvince, setConstProvince] = useState("Punjab");
  const [constDistrict, setConstDistrict] = useState("Lahore");
  const [submitting, setSubmitting] = useState(false);

  // Create Block Code drawer
  const [showCreateBlock, setShowCreateBlock] = useState(false);
  const [blkCode, setBlkCode] = useState("");
  const [blkProvince, setBlkProvince] = useState("Punjab");
  const [blkCity, setBlkCity] = useState("Lahore");
  const [blkDistrict, setBlkDistrict] = useState("Lahore");
  const [blkArea, setBlkArea] = useState("");

  const loadMeta = useCallback(async () => {
    try {
      const [elecRes, naRes] = await Promise.all([
        fetchElections({ page: 1, page_size: 100 }),
        fetchConstituencies({ page: 1, page_size: 100, assembly_type: "NATIONAL" }),
      ]);
      setElections(elecRes.results);
      setNaList(naRes.results);
    } catch {
      // Secondary metadata load errors are non-blocking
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
      if (tab === "constituencies") {
        setConstituencies(await fetchConstituencies(query));
      } else if (tab === "blocks") {
        setBlocks(await fetchBlocks(query));
      } else if (tab === "election_constituencies") {
        setElectionConstituencies(await fetchElectionConstituencies(query));
      } else {
        setMappings(await fetchBlockMappings(query));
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

  async function handleCreateConstituency(event: FormEvent) {
    event.preventDefault();
    if (constCode.length < 3 || constName.trim().length < 2) {
      toast.error("Provide a valid constituency code and name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createConstituency({
        code: constCode,
        name: constName.trim(),
        name_ur: constNameUr.trim(),
        assembly_type: constType,
        parent_na_constituency: constType === "PROVINCIAL" && parentNaId ? parentNaId : null,
        province: constProvince,
        district: constDistrict.trim(),
      });
      toast.success(`Constituency ${created.code} created.`);
      setShowCreateConst(false);
      setConstCode("");
      setConstName("");
      setConstNameUr("");
      await Promise.all([loadMeta(), loadActiveTab()]);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateBlock(event: FormEvent) {
    event.preventDefault();
    if (blkCode.length < 3 || blkCity.trim().length < 2) {
      toast.error("Provide a valid block code and city.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createBlockCode({
        code: blkCode,
        province: blkProvince,
        city: blkCity.trim(),
        district: blkDistrict.trim(),
        area_name: blkArea.trim(),
      });
      toast.success(`Block code ${created.code} created.`);
      setShowCreateBlock(false);
      setBlkCode("");
      setBlkArea("");
      await loadActiveTab();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const activePageData =
    tab === "constituencies"
      ? constituencies
      : tab === "blocks"
        ? blocks
        : tab === "election_constituencies"
          ? electionConstituencies
          : mappings;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Constituencies &amp; Block Mappings</h1>
          <p className="text-xs text-ink-muted">
            Inspect and manage NA/PA constituencies, census block codes, and per-election NA-to-PA mappings.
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
            <>
              <Button variant="secondary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreateBlock(true)}>
                New Block
              </Button>
              <Button variant="primary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreateConst(true)}>
                New Constituency
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <ErrorBanner error={error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard
          label="Constituencies"
          value={constituencies?.count ?? "—"}
          icon={<Landmark />}
          tone="brand"
        />
        <KpiStatCard label="Census Block Codes" value={blocks?.count ?? "—"} icon={<Grid2x2 />} tone="teal" />
        <KpiStatCard
          label="Election Constituencies"
          value={electionConstituencies?.count ?? "—"}
          icon={<MapPin />}
          tone="brand"
        />
        <KpiStatCard
          label="NA/PA Block Mappings"
          value={mappings?.count ?? "—"}
          icon={<GitMerge />}
          tone="teal"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["constituencies", "Constituencies"],
                  ["blocks", "Block Codes"],
                  ["election_constituencies", "Election Constituencies"],
                  ["mappings", "Block Mappings"],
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
              {tab === "election_constituencies" || tab === "mappings" ? (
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
                  placeholder="Search code, name, city..."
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
            <div className="p-6 text-center text-xs text-ink-muted">Loading electoral records...</div>
          ) : !activePageData || activePageData.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Landmark />}
                title="No records found"
                description="Add records manually or upload ECP setup CSV files from CSV Data Imports."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              {tab === "constituencies" && constituencies ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Assembly</th>
                      <th className="px-4 py-2.5">Parent NA</th>
                      <th className="px-4 py-2.5">Province / District</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {constituencies.results.map((c) => (
                      <tr key={c.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">{c.code}</td>
                        <td className="px-4 py-3 text-ink">{c.name}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={c.assembly_type === "NATIONAL" ? "brand" : "teal"}>
                            {c.assembly_type === "NATIONAL" ? "NA" : "PA"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary tabular-nums whitespace-nowrap">
                          {c.parent_na_code ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          {c.province}
                          {c.district ? ` · ${c.district}` : ""}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={c.is_active ? "emerald" : "neutral"}>
                            {c.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : tab === "blocks" && blocks ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Block Code</th>
                      <th className="px-4 py-2.5">City / District</th>
                      <th className="px-4 py-2.5">Province</th>
                      <th className="px-4 py-2.5">Area</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {blocks.results.map((b) => (
                      <tr key={b.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">{b.code}</td>
                        <td className="px-4 py-3 text-ink">
                          {b.city}
                          {b.district ? ` · ${b.district}` : ""}
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">{b.province}</td>
                        <td className="px-4 py-3 text-ink-secondary">{b.area_name || "—"}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={b.is_active ? "emerald" : "neutral"}>
                            {b.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : tab === "election_constituencies" && electionConstituencies ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Election</th>
                      <th className="px-4 py-2.5">Constituency</th>
                      <th className="px-4 py-2.5">Assembly</th>
                      <th className="px-4 py-2.5">Parent NA</th>
                      <th className="px-4 py-2.5 text-right">Expected Voters</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {electionConstituencies.results.map((ec) => (
                      <tr key={ec.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          {ec.election_code}
                        </td>
                        <td className="px-4 py-3 text-ink">
                          <span className="font-semibold">{ec.constituency_code}</span>{" "}
                          <span className="text-ink-muted">— {ec.constituency_name}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={ec.assembly_type === "NATIONAL" ? "brand" : "teal"}>
                            {ec.assembly_type === "NATIONAL" ? "NA" : "PA"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary tabular-nums">{ec.parent_na_code ?? "—"}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">
                          {ec.expected_eligible_voters.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : mappings ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Election</th>
                      <th className="px-4 py-2.5">Block Code</th>
                      <th className="px-4 py-2.5">NA Seat</th>
                      <th className="px-4 py-2.5">PA Seat</th>
                      <th className="px-4 py-2.5 text-right">NA Count</th>
                      <th className="px-4 py-2.5 text-right">PA Count</th>
                      <th className="px-4 py-2.5">Reconciliation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {mappings.results.map((m) => {
                      const matched = m.na_voter_count === m.pa_voter_count;
                      return (
                        <tr key={m.id} className="hover:bg-subtle/40">
                          <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                            {m.election_code}
                          </td>
                          <td className="px-4 py-3 font-medium text-ink tabular-nums">{m.block_code_value}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone="brand">{m.na_constituency_code}</Badge>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone="teal">{m.pa_constituency_code}</Badge>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-ink">{m.na_voter_count}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-ink">{m.pa_voter_count}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone={matched ? "emerald" : "crimson"}>{matched ? "Matched" : "Mismatch"}</Badge>
                          </td>
                        </tr>
                      );
                    })}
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

      {/* New Constituency Drawer */}
      <Drawer
        open={showCreateConst}
        onOpenChange={setShowCreateConst}
        title="Register Constituency"
        description="Add a National Assembly (NA) or Provincial Assembly (PA) constituency."
      >
        <form onSubmit={(e) => void handleCreateConstituency(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="const-code" className="block text-xs font-medium text-ink-secondary">
                Code *
              </label>
              <input
                id="const-code"
                type="text"
                maxLength={32}
                placeholder="e.g. NA-130"
                value={constCode}
                onChange={(e) => setConstCode(sanitizeElectionCode(e.target.value, 32))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="const-type" className="block text-xs font-medium text-ink-secondary">
                Assembly Type *
              </label>
              <select
                id="const-type"
                value={constType}
                onChange={(e) => setConstType(e.target.value as AssemblyType)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                <option value="NATIONAL">National Assembly (NA)</option>
                <option value="PROVINCIAL">Provincial Assembly (PA)</option>
              </select>
            </div>
          </div>

          {constType === "PROVINCIAL" ? (
            <div className="space-y-1.5">
              <label htmlFor="const-parent" className="block text-xs font-medium text-ink-secondary">
                Parent NA Constituency
              </label>
              <select
                id="const-parent"
                value={parentNaId}
                onChange={(e) => setParentNaId(e.target.value)}
                className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                <option value="">Select Parent NA...</option>
                {naList.map((na) => (
                  <option key={na.id} value={na.id}>
                    {na.code} — {na.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="const-name" className="block text-xs font-medium text-ink-secondary">
                Constituency Name *
              </label>
              <input
                id="const-name"
                type="text"
                maxLength={120}
                placeholder="e.g. Lahore-XIV"
                value={constName}
                onChange={(e) => setConstName(e.target.value.slice(0, 120))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="const-name-ur" className="block text-xs font-medium text-ink-secondary">
                Urdu Name (Optional — TTS)
              </label>
              <input
                id="const-name-ur"
                type="text"
                dir={constNameUr ? "rtl" : "ltr"}
                maxLength={120}
                placeholder="Urdu script (optional)"
                value={constNameUr}
                onChange={(e) => setConstNameUr(sanitizeUrduText(e.target.value))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="const-prov" className="block text-xs font-medium text-ink-secondary">
                Province *
              </label>
              <select
                id="const-prov"
                value={constProvince}
                onChange={(e) => setConstProvince(e.target.value)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                {PAKISTAN_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="const-dist" className="block text-xs font-medium text-ink-secondary">
                District
              </label>
              <input
                id="const-dist"
                type="text"
                maxLength={80}
                value={constDistrict}
                onChange={(e) => setConstDistrict(sanitizeLocationName(e.target.value))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreateConst(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submitting}>
              Create Constituency
            </Button>
          </div>
        </form>
      </Drawer>

      {/* New Block Code Drawer */}
      <Drawer
        open={showCreateBlock}
        onOpenChange={setShowCreateBlock}
        title="Register Census Block Code"
        description="Block codes map citizens to NA/PA constituencies and polling stations."
      >
        <form onSubmit={(e) => void handleCreateBlock(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="blk-code" className="block text-xs font-medium text-ink-secondary">
              Block Code *
            </label>
            <input
              id="blk-code"
              type="text"
              maxLength={32}
              placeholder="e.g. BLK-35202-001"
              value={blkCode}
              onChange={(e) => setBlkCode(sanitizeElectionCode(e.target.value, 32))}
              required
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="blk-prov" className="block text-xs font-medium text-ink-secondary">
                Province *
              </label>
              <select
                id="blk-prov"
                value={blkProvince}
                onChange={(e) => setBlkProvince(e.target.value)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                {PAKISTAN_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="blk-city" className="block text-xs font-medium text-ink-secondary">
                City *
              </label>
              <input
                id="blk-city"
                type="text"
                maxLength={80}
                value={blkCity}
                onChange={(e) => setBlkCity(sanitizeLocationName(e.target.value))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="blk-dist" className="block text-xs font-medium text-ink-secondary">
                District
              </label>
              <input
                id="blk-dist"
                type="text"
                maxLength={80}
                value={blkDistrict}
                onChange={(e) => setBlkDistrict(sanitizeLocationName(e.target.value))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="blk-area" className="block text-xs font-medium text-ink-secondary">
                Area Name
              </label>
              <input
                id="blk-area"
                type="text"
                maxLength={120}
                placeholder="e.g. Model Town"
                value={blkArea}
                onChange={(e) => setBlkArea(e.target.value.slice(0, 120))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreateBlock(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submitting}>
              Create Block Code
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
