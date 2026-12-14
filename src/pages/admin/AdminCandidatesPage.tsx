import {
  Award,
  ChevronLeft,
  ChevronRight,
  Flag,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { PaginatedResponse } from "@/api/client";
import { fetchElections, type ElectionRecord } from "@/api/elections";
import {
  createCandidate,
  createElectoralSymbol,
  createPoliticalParty,
  fetchCandidates,
  fetchElectionNominations,
  fetchElectoralSymbols,
  fetchPoliticalParties,
  type CandidateRecord,
  type ElectionCandidateRecord,
  type ElectoralSymbolRecord,
  type PoliticalPartyRecord,
} from "@/api/electoral";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { sanitizeElectionCode, sanitizeEnglishName, sanitizeUrduText } from "@/lib/validators";

type CandidateTab = "nominations" | "candidates" | "parties" | "symbols";

export function AdminCandidatesPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [tab, setTab] = useState<CandidateTab>("nominations");
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [allParties, setAllParties] = useState<PoliticalPartyRecord[]>([]);
  const [electionFilter, setElectionFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [nominations, setNominations] = useState<PaginatedResponse<ElectionCandidateRecord> | null>(null);
  const [candidates, setCandidates] = useState<PaginatedResponse<CandidateRecord> | null>(null);
  const [parties, setParties] = useState<PaginatedResponse<PoliticalPartyRecord> | null>(null);
  const [symbols, setSymbols] = useState<PaginatedResponse<ElectoralSymbolRecord> | null>(null);

  // Create Party Drawer
  const [showCreateParty, setShowCreateParty] = useState(false);
  const [partyCode, setPartyCode] = useState("");
  const [partyName, setPartyName] = useState("");
  const [partyNameUr, setPartyNameUr] = useState("");
  const [partyShort, setPartyShort] = useState("");

  // Create Symbol Drawer
  const [showCreateSymbol, setShowCreateSymbol] = useState(false);
  const [symCode, setSymCode] = useState("");
  const [symName, setSymName] = useState("");
  const [symNameUr, setSymNameUr] = useState("");
  const [symPartyId, setSymPartyId] = useState("");
  const [symTtsEn, setSymTtsEn] = useState("");
  const [symDescEn, setSymDescEn] = useState("");

  // Create Candidate Drawer
  const [showCreateCand, setShowCreateCand] = useState(false);
  const [candName, setCandName] = useState("");
  const [candNameUr, setCandNameUr] = useState("");
  const [candPartyId, setCandPartyId] = useState("");
  const [candBio, setCandBio] = useState("");

  const [submitting, setSubmitting] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const [elecRes, partyRes] = await Promise.all([
        fetchElections({ page: 1, page_size: 100 }),
        fetchPoliticalParties({ page: 1, page_size: 100 }),
      ]);
      setElections(elecRes.results);
      setAllParties(partyRes.results);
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
      if (tab === "nominations") {
        setNominations(await fetchElectionNominations(query));
      } else if (tab === "candidates") {
        setCandidates(await fetchCandidates(query));
      } else if (tab === "parties") {
        setParties(await fetchPoliticalParties(query));
      } else {
        setSymbols(await fetchElectoralSymbols(query));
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

  async function handleCreateParty(event: FormEvent) {
    event.preventDefault();
    if (partyCode.length < 2 || partyName.trim().length < 2) {
      toast.error("Provide a valid party code and name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createPoliticalParty({
        code: partyCode,
        name: partyName.trim(),
        name_ur: partyNameUr.trim(),
        short_name: partyShort.trim(),
      });
      toast.success(`Political party ${created.code} created.`);
      setShowCreateParty(false);
      setPartyCode("");
      setPartyName("");
      setPartyNameUr("");
      setPartyShort("");
      await Promise.all([loadMeta(), loadActiveTab()]);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSymbol(event: FormEvent) {
    event.preventDefault();
    if (symCode.length < 2 || symName.trim().length < 2) {
      toast.error("Provide a valid symbol code and name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createElectoralSymbol({
        code: symCode,
        name: symName.trim(),
        name_ur: symNameUr.trim(),
        party: symPartyId || null,
        tts_label: symTtsEn.trim() || symName.trim(),
        accessible_description: symDescEn.trim() || `${symName.trim()} electoral symbol`,
      });
      toast.success(`Electoral symbol ${created.name} created.`);
      setShowCreateSymbol(false);
      setSymCode("");
      setSymName("");
      setSymNameUr("");
      setSymPartyId("");
      setSymTtsEn("");
      setSymDescEn("");
      await loadActiveTab();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCandidate(event: FormEvent) {
    event.preventDefault();
    if (candName.trim().length < 2) {
      toast.error("Provide a valid English candidate name (letters only).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createCandidate({
        full_name: candName.trim(),
        full_name_ur: candNameUr.trim(),
        party: candPartyId || null,
        biography: candBio.trim(),
      });
      toast.success(`Candidate '${created.full_name}' registered.`);
      setShowCreateCand(false);
      setCandName("");
      setCandNameUr("");
      setCandPartyId("");
      setCandBio("");
      await loadActiveTab();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const activePageData =
    tab === "nominations"
      ? nominations
      : tab === "candidates"
        ? candidates
        : tab === "parties"
          ? parties
          : symbols;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Parties, Symbols &amp; Candidates</h1>
          <p className="text-xs text-ink-muted">
            Manage political parties, accessible electoral symbols, candidate profiles, and constituency nominations.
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
              <Button variant="secondary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreateParty(true)}>
                New Party
              </Button>
              <Button variant="secondary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreateSymbol(true)}>
                New Symbol
              </Button>
              <Button variant="primary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreateCand(true)}>
                New Candidate
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <ErrorBanner error={error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard
          label="Election Nominations"
          value={nominations?.count ?? "—"}
          icon={<Award />}
          tone="brand"
        />
        <KpiStatCard label="Candidates" value={candidates?.count ?? "—"} icon={<UserCheck />} tone="teal" />
        <KpiStatCard label="Political Parties" value={parties?.count ?? allParties.length} icon={<Flag />} tone="brand" />
        <KpiStatCard label="Electoral Symbols" value={symbols?.count ?? "—"} icon={<Sparkles />} tone="teal" />
      </div>

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["nominations", "Election Nominations"],
                  ["candidates", "Candidates"],
                  ["parties", "Political Parties"],
                  ["symbols", "Electoral Symbols"],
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
              {tab === "nominations" ? (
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
                  placeholder="Search name, code, symbol..."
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
            <div className="p-6 text-center text-xs text-ink-muted">Loading candidate registry...</div>
          ) : !activePageData || activePageData.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Award />}
                title="No records found"
                description="Register records manually or upload Parties/Candidates CSVs from CSV Data Imports."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              {tab === "nominations" && nominations ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Election</th>
                      <th className="px-4 py-2.5">Constituency</th>
                      <th className="px-4 py-2.5">Candidate</th>
                      <th className="px-4 py-2.5">Party &amp; Symbol</th>
                      <th className="px-4 py-2.5 text-right">Ballot Pos</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {nominations.results.map((n) => (
                      <tr key={n.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          {n.election_code}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={n.assembly_type === "NATIONAL" ? "brand" : "teal"}>{n.constituency_code}</Badge>
                        </td>
                        <td className="px-4 py-3 font-semibold text-ink">{n.candidate_name}</td>
                        <td className="px-4 py-3 text-ink-secondary">
                          <span className="font-medium text-ink">{n.party_name ?? "Independent"}</span> · {n.symbol_name}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink">#{n.ballot_position}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={n.is_approved ? "emerald" : "amber"}>
                            {n.is_approved ? "Approved" : "Pending"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : tab === "candidates" && candidates ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Full Name</th>
                      <th className="px-4 py-2.5">Party Affiliation</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {candidates.results.map((c) => (
                      <tr key={c.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink">{c.full_name}</td>
                        <td className="px-4 py-3 text-ink-secondary">{c.party_name ?? "Independent"}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={c.is_active ? "emerald" : "neutral"}>
                            {c.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : tab === "parties" && parties ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Party Name</th>
                      <th className="px-4 py-2.5">Short Name</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {parties.results.map((p) => (
                      <tr key={p.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">{p.code}</td>
                        <td className="px-4 py-3 text-ink">{p.name}</td>
                        <td className="px-4 py-3 text-ink-secondary">{p.short_name || "—"}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={p.is_active ? "emerald" : "neutral"}>
                            {p.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : symbols ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Symbol Name</th>
                      <th className="px-4 py-2.5">Party</th>
                      <th className="px-4 py-2.5">English TTS Label</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {symbols.results.map((s) => (
                      <tr key={s.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">{s.code}</td>
                        <td className="px-4 py-3 font-medium text-ink">{s.name}</td>
                        <td className="px-4 py-3 text-ink-secondary">{s.party_code ?? "Independent"}</td>
                        <td className="px-4 py-3 text-ink-secondary">{s.tts_label}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={s.is_active ? "emerald" : "neutral"}>
                            {s.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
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

      {/* New Party Drawer */}
      <Drawer open={showCreateParty} onOpenChange={setShowCreateParty} title="Register Political Party">
        <form onSubmit={(e) => void handleCreateParty(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="party-code" className="block text-xs font-medium text-ink-secondary">
                Party Code *
              </label>
              <input
                id="party-code"
                type="text"
                maxLength={32}
                placeholder="e.g. CIVIC"
                value={partyCode}
                onChange={(e) => setPartyCode(sanitizeElectionCode(e.target.value, 32))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="party-short" className="block text-xs font-medium text-ink-secondary">
                Short Name
              </label>
              <input
                id="party-short"
                type="text"
                maxLength={32}
                value={partyShort}
                onChange={(e) => setPartyShort(e.target.value.slice(0, 32))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="party-name" className="block text-xs font-medium text-ink-secondary">
              Party Name (English) *
            </label>
            <input
              id="party-name"
              type="text"
              maxLength={120}
              value={partyName}
              onChange={(e) => setPartyName(e.target.value.slice(0, 120))}
              required
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="party-name-ur" className="block text-xs font-medium text-ink-secondary">
              Urdu Name (Optional — TTS)
            </label>
            <input
              id="party-name-ur"
              type="text"
              dir={partyNameUr ? "rtl" : "ltr"}
              maxLength={120}
              placeholder="Urdu script (optional)"
              value={partyNameUr}
              onChange={(e) => setPartyNameUr(sanitizeUrduText(e.target.value))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreateParty(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submitting}>
              Create Party
            </Button>
          </div>
        </form>
      </Drawer>

      {/* New Symbol Drawer */}
      <Drawer open={showCreateSymbol} onOpenChange={setShowCreateSymbol} title="Register Electoral Symbol">
        <form onSubmit={(e) => void handleCreateSymbol(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="sym-code" className="block text-xs font-medium text-ink-secondary">
                Symbol Code *
              </label>
              <input
                id="sym-code"
                type="text"
                maxLength={64}
                placeholder="e.g. SYM-STAR"
                value={symCode}
                onChange={(e) => setSymCode(sanitizeElectionCode(e.target.value, 64))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="sym-name" className="block text-xs font-medium text-ink-secondary">
                Symbol Name *
              </label>
              <input
                id="sym-name"
                type="text"
                maxLength={100}
                placeholder="e.g. Crescent Star"
                value={symName}
                onChange={(e) => setSymName(e.target.value.slice(0, 100))}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="sym-party" className="block text-xs font-medium text-ink-secondary">
                Assigned Party (Optional)
              </label>
              <select
                id="sym-party"
                value={symPartyId}
                onChange={(e) => setSymPartyId(e.target.value)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                <option value="">Independent / Unassigned</option>
                {allParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="sym-ur" className="block text-xs font-medium text-ink-secondary">
                Urdu Name (Optional — TTS)
              </label>
              <input
                id="sym-ur"
                type="text"
                dir={symNameUr ? "rtl" : "ltr"}
                maxLength={100}
                placeholder="Urdu script (optional)"
                value={symNameUr}
                onChange={(e) => setSymNameUr(sanitizeUrduText(e.target.value))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sym-tts" className="block text-xs font-medium text-ink-secondary">
              Spoken TTS Label (English)
            </label>
            <input
              id="sym-tts"
              type="text"
              maxLength={200}
              placeholder="Defaults to symbol name"
              value={symTtsEn}
              onChange={(e) => setSymTtsEn(e.target.value.slice(0, 200))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sym-desc" className="block text-xs font-medium text-ink-secondary">
              Accessible Description
            </label>
            <input
              id="sym-desc"
              type="text"
              maxLength={250}
              placeholder="Short spoken description for blind voters"
              value={symDescEn}
              onChange={(e) => setSymDescEn(e.target.value.slice(0, 250))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreateSymbol(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submitting}>
              Create Symbol
            </Button>
          </div>
        </form>
      </Drawer>

      {/* New Candidate Drawer */}
      <Drawer open={showCreateCand} onOpenChange={setShowCreateCand} title="Register Candidate">
        <form onSubmit={(e) => void handleCreateCandidate(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="cand-name" className="block text-xs font-medium text-ink-secondary">
              Full Name (English) *
            </label>
            <input
              id="cand-name"
              type="text"
              maxLength={120}
              placeholder="Letters only"
              value={candName}
              onChange={(e) => setCandName(sanitizeEnglishName(e.target.value))}
              required
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cand-name-ur" className="block text-xs font-medium text-ink-secondary">
              Urdu Name (Optional — TTS)
            </label>
            <input
              id="cand-name-ur"
              type="text"
              dir={candNameUr ? "rtl" : "ltr"}
              maxLength={120}
              placeholder="Urdu script (optional)"
              value={candNameUr}
              onChange={(e) => setCandNameUr(sanitizeUrduText(e.target.value))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cand-party" className="block text-xs font-medium text-ink-secondary">
              Party Affiliation
            </label>
            <select
              id="cand-party"
              value={candPartyId}
              onChange={(e) => setCandPartyId(e.target.value)}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
            >
              <option value="">Independent</option>
              {allParties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cand-bio" className="block text-xs font-medium text-ink-secondary">
              Short Biography (Optional)
            </label>
            <textarea
              id="cand-bio"
              rows={3}
              maxLength={500}
              value={candBio}
              onChange={(e) => setCandBio(e.target.value.slice(0, 500))}
              className="ds-focus w-full rounded-[var(--radius-control)] border border-border-strong bg-card p-2.5 text-xs text-ink"
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreateCand(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submitting}>
              Register Candidate
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
