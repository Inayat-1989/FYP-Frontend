import {
  Award,
  ChevronLeft,
  ChevronRight,
  Flag,
  ImagePlus,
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
  updateElectoralSymbol,
  updatePoliticalParty,
  type CandidateRecord,
  type ElectionCandidateRecord,
  type ElectoralSymbolRecord,
  type PoliticalPartyRecord,
} from "@/api/electoral";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  sanitizeElectionCode,
  sanitizeEnglishName,
  sanitizeUrduText,
  validateElectoralMediaFile,
} from "@/lib/validators";

type CandidateTab = "nominations" | "candidates" | "parties" | "symbols";

type InspectCandidateEntity =
  | { kind: "nomination"; record: ElectionCandidateRecord }
  | { kind: "candidate"; record: CandidateRecord }
  | { kind: "party"; record: PoliticalPartyRecord }
  | { kind: "symbol"; record: ElectoralSymbolRecord };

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
  const [partyFlagFile, setPartyFlagFile] = useState<File | null>(null);
  const [partyFlagPreview, setPartyFlagPreview] = useState<string | null>(null);
  const [partyDrawerError, setPartyDrawerError] = useState<unknown>(null);

  // Create Symbol Drawer
  const [showCreateSymbol, setShowCreateSymbol] = useState(false);
  const [symCode, setSymCode] = useState("");
  const [symName, setSymName] = useState("");
  const [symNameUr, setSymNameUr] = useState("");
  const [symPartyId, setSymPartyId] = useState("");
  const [symTtsEn, setSymTtsEn] = useState("");
  const [symDescEn, setSymDescEn] = useState("");
  const [symImageFile, setSymImageFile] = useState<File | null>(null);
  const [symImagePreview, setSymImagePreview] = useState<string | null>(null);
  const [symbolDrawerError, setSymbolDrawerError] = useState<unknown>(null);

  // Create Candidate Drawer
  const [showCreateCand, setShowCreateCand] = useState(false);
  const [candName, setCandName] = useState("");
  const [candNameUr, setCandNameUr] = useState("");
  const [candPartyId, setCandPartyId] = useState("");
  const [candBio, setCandBio] = useState("");
  const [candDrawerError, setCandDrawerError] = useState<unknown>(null);

  // Row-click Detail Inspector + inline media replacement (F2-87 / F2-88)
  const [inspectItem, setInspectItem] = useState<InspectCandidateEntity | null>(null);
  const [inspectorError, setInspectorError] = useState<unknown>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      if (partyFlagPreview) URL.revokeObjectURL(partyFlagPreview);
    };
  }, [partyFlagPreview]);

  useEffect(() => {
    return () => {
      if (symImagePreview) URL.revokeObjectURL(symImagePreview);
    };
  }, [symImagePreview]);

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
    setPartyDrawerError(null);
    if (partyCode.length < 2 || partyName.trim().length < 2) {
      setPartyDrawerError(new Error("Provide a valid party code (2+ chars) and English name."));
      return;
    }
    const mediaErr = validateElectoralMediaFile(partyFlagFile);
    if (mediaErr) {
      setPartyDrawerError(new Error(mediaErr));
      return;
    }
    setSubmitting(true);
    try {
      const created = await createPoliticalParty({
        code: partyCode,
        name: partyName.trim(),
        name_ur: partyNameUr.trim(),
        short_name: partyShort.trim(),
        flag_image: partyFlagFile,
      });
      toast.success(`Political party ${created.code} created.`);
      setShowCreateParty(false);
      setPartyCode("");
      setPartyName("");
      setPartyNameUr("");
      setPartyShort("");
      setPartyFlagFile(null);
      setPartyFlagPreview(null);
      setPartyDrawerError(null);
      await Promise.all([loadMeta(), loadActiveTab()]);
    } catch (err) {
      setPartyDrawerError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSymbol(event: FormEvent) {
    event.preventDefault();
    setSymbolDrawerError(null);
    if (symCode.length < 2 || symName.trim().length < 2) {
      setSymbolDrawerError(new Error("Provide a valid symbol code (2+ chars) and name."));
      return;
    }
    const mediaErr = validateElectoralMediaFile(symImageFile);
    if (mediaErr) {
      setSymbolDrawerError(new Error(mediaErr));
      return;
    }
    setSubmitting(true);
    try {
      const created = await createElectoralSymbol({
        code: symCode,
        name: symName.trim(),
        name_ur: symNameUr.trim(),
        party: symPartyId || null,
        tts_label: symTtsEn.trim() || symName.trim(),
        accessible_description: symDescEn.trim() || `${symName.trim()} electoral symbol`,
        symbol_image: symImageFile,
      });
      toast.success(`Electoral symbol ${created.name} created.`);
      setShowCreateSymbol(false);
      setSymCode("");
      setSymName("");
      setSymNameUr("");
      setSymPartyId("");
      setSymTtsEn("");
      setSymDescEn("");
      setSymImageFile(null);
      setSymImagePreview(null);
      setSymbolDrawerError(null);
      await loadActiveTab();
    } catch (err) {
      setSymbolDrawerError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCandidate(event: FormEvent) {
    event.preventDefault();
    setCandDrawerError(null);
    if (candName.trim().length < 2) {
      setCandDrawerError(new Error("Provide a valid English candidate name (letters only)."));
      return;
    }
    setSubmitting(true);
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
      setCandDrawerError(null);
      await loadActiveTab();
    } catch (err) {
      setCandDrawerError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReplaceInspectorMedia(file: File | null) {
    if (!file || !inspectItem) return;
    setInspectorError(null);
    const mediaErr = validateElectoralMediaFile(file);
    if (mediaErr) {
      setInspectorError(new Error(mediaErr));
      return;
    }
    setUploadingMedia(true);
    try {
      if (inspectItem.kind === "party") {
        const updated = await updatePoliticalParty(inspectItem.record.id, { flag_image: file });
        setInspectItem({ kind: "party", record: updated });
        toast.success(`Updated flag image for ${updated.code}.`);
        await Promise.all([loadMeta(), loadActiveTab()]);
      } else if (inspectItem.kind === "symbol") {
        const updated = await updateElectoralSymbol(inspectItem.record.id, { symbol_image: file });
        setInspectItem({ kind: "symbol", record: updated });
        toast.success(`Updated symbol artwork for ${updated.code}.`);
        await loadActiveTab();
      }
    } catch (err) {
      setInspectorError(err);
    } finally {
      setUploadingMedia(false);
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
                      <tr
                        key={n.id}
                        onClick={() => {
                          setInspectorError(null);
                          setInspectItem({ kind: "nomination", record: n });
                        }}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          {n.election_code}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={n.assembly_type === "NATIONAL" ? "brand" : "teal"}>{n.constituency_code}</Badge>
                        </td>
                        <td className="px-4 py-3 font-semibold text-ink">{n.candidate_name}</td>
                        <td className="px-4 py-3 text-ink-secondary">
                          <div className="flex items-center gap-2">
                            {n.party_flag_url ? (
                              <img
                                src={n.party_flag_url}
                                alt=""
                                className="h-4 w-6 rounded-[3px] border border-hairline bg-white object-cover"
                              />
                            ) : null}
                            <span className="font-medium text-ink">{n.party_name ?? "Independent"}</span>
                            <span>·</span>
                            {n.symbol_image_url ? (
                              <img
                                src={n.symbol_image_url}
                                alt=""
                                className="size-5 rounded-[3px] border border-hairline bg-white object-contain p-0.5"
                              />
                            ) : null}
                            <span>{n.symbol_name}</span>
                          </div>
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
                      <tr
                        key={c.id}
                        onClick={() => {
                          setInspectorError(null);
                          setInspectItem({ kind: "candidate", record: c });
                        }}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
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
                      <th className="px-4 py-2.5">Flag</th>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Party Name</th>
                      <th className="px-4 py-2.5">Short Name</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {parties.results.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => {
                          setInspectorError(null);
                          setInspectItem({ kind: "party", record: p });
                        }}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          {p.flag_image_url ? (
                            <img
                              src={p.flag_image_url}
                              alt={`${p.name} flag`}
                              className="h-6 w-9 rounded-[4px] border border-hairline bg-white object-cover"
                            />
                          ) : (
                            <span className="inline-flex h-6 w-9 items-center justify-center rounded-[4px] border border-hairline bg-subtle text-[10px] text-ink-muted">
                              —
                            </span>
                          )}
                        </td>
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
                      <th className="px-4 py-2.5">Artwork</th>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Symbol Name</th>
                      <th className="px-4 py-2.5">Party</th>
                      <th className="px-4 py-2.5">English TTS Label</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {symbols.results.map((s) => (
                      <tr
                        key={s.id}
                        onClick={() => {
                          setInspectorError(null);
                          setInspectItem({ kind: "symbol", record: s });
                        }}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          {s.symbol_image_url ? (
                            <img
                              src={s.symbol_image_url}
                              alt={`${s.name} symbol`}
                              className="size-8 rounded-[var(--radius-control)] border border-hairline bg-white object-contain p-0.5"
                            />
                          ) : (
                            <span className="inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-subtle text-[10px] text-ink-muted">
                              —
                            </span>
                          )}
                        </td>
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
      <Drawer
        open={showCreateParty}
        onOpenChange={(open) => {
          setShowCreateParty(open);
          if (!open) setPartyDrawerError(null);
        }}
        title="Register Political Party"
        description="Optionally upload a PNG, JPEG, WEBP, or SVG party flag (max 2 MB)."
      >
        <form onSubmit={(e) => void handleCreateParty(e)} className="space-y-4" noValidate>
          <ErrorBanner error={partyDrawerError} />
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
                onChange={(e) => {
                  setPartyCode(sanitizeElectionCode(e.target.value, 32));
                  setPartyDrawerError(null);
                }}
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
              onChange={(e) => {
                setPartyName(e.target.value.slice(0, 120));
                setPartyDrawerError(null);
              }}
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
          <div className="space-y-1.5">
            <label htmlFor="party-flag-file" className="block text-xs font-medium text-ink-secondary">
              Party Flag Image / SVG (Optional)
            </label>
            <input
              id="party-flag-file"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                const err = validateElectoralMediaFile(file);
                if (err) {
                  setPartyDrawerError(new Error(err));
                  setPartyFlagFile(null);
                  setPartyFlagPreview(null);
                  return;
                }
                setPartyDrawerError(null);
                setPartyFlagFile(file);
                setPartyFlagPreview(file ? URL.createObjectURL(file) : null);
              }}
              className="ds-focus block h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-2.5 py-1.5 text-xs text-ink file:mr-2 file:rounded-[4px] file:border-0 file:bg-brand-soft file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-brand"
            />
            {partyFlagPreview ? (
              <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-hairline bg-subtle/50 p-2">
                <img
                  src={partyFlagPreview}
                  alt="Party flag preview"
                  className="h-10 w-16 rounded-[4px] border border-hairline bg-white object-cover"
                />
                <span className="truncate text-[11px] text-ink-secondary">{partyFlagFile?.name}</span>
              </div>
            ) : null}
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
      <Drawer
        open={showCreateSymbol}
        onOpenChange={(open) => {
          setShowCreateSymbol(open);
          if (!open) setSymbolDrawerError(null);
        }}
        title="Register Electoral Symbol"
        description="Upload PNG, JPEG, WEBP, or SVG symbol artwork (max 2 MB) for Voter Booth ballots."
      >
        <form onSubmit={(e) => void handleCreateSymbol(e)} className="space-y-4" noValidate>
          <ErrorBanner error={symbolDrawerError} />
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
                onChange={(e) => {
                  setSymCode(sanitizeElectionCode(e.target.value, 64));
                  setSymbolDrawerError(null);
                }}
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
                onChange={(e) => {
                  setSymName(e.target.value.slice(0, 100));
                  setSymbolDrawerError(null);
                }}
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
          <div className="space-y-1.5">
            <label htmlFor="sym-img-file" className="block text-xs font-medium text-ink-secondary">
              Electoral Symbol Image / SVG (Optional)
            </label>
            <input
              id="sym-img-file"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                const err = validateElectoralMediaFile(file);
                if (err) {
                  setSymbolDrawerError(new Error(err));
                  setSymImageFile(null);
                  setSymImagePreview(null);
                  return;
                }
                setSymbolDrawerError(null);
                setSymImageFile(file);
                setSymImagePreview(file ? URL.createObjectURL(file) : null);
              }}
              className="ds-focus block h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-2.5 py-1.5 text-xs text-ink file:mr-2 file:rounded-[4px] file:border-0 file:bg-brand-soft file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-brand"
            />
            {symImagePreview ? (
              <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-hairline bg-subtle/50 p-2">
                <img
                  src={symImagePreview}
                  alt="Symbol preview"
                  className="size-12 rounded-[var(--radius-control)] border border-hairline bg-white object-contain p-1"
                />
                <span className="truncate text-[11px] text-ink-secondary">{symImageFile?.name}</span>
              </div>
            ) : null}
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
      <Drawer
        open={showCreateCand}
        onOpenChange={(open) => {
          setShowCreateCand(open);
          if (!open) setCandDrawerError(null);
        }}
        title="Register Candidate"
      >
        <form onSubmit={(e) => void handleCreateCandidate(e)} className="space-y-4" noValidate>
          <ErrorBanner error={candDrawerError} />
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
              onChange={(e) => {
                setCandName(sanitizeEnglishName(e.target.value));
                setCandDrawerError(null);
              }}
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

      {/* Row-Click Side Detail Inspector Drawer (F2-88 + F2-87 Live Media Replace) */}
      <DetailInspectorDrawer
        open={Boolean(inspectItem)}
        onOpenChange={(open) => {
          if (!open) {
            setInspectItem(null);
            setInspectorError(null);
          }
        }}
        title={
          inspectItem?.kind === "nomination"
            ? `${inspectItem.record.candidate_name} (${inspectItem.record.constituency_code})`
            : inspectItem?.kind === "candidate"
              ? inspectItem.record.full_name
              : inspectItem?.kind === "party"
                ? `${inspectItem.record.code} — ${inspectItem.record.name}`
                : inspectItem?.kind === "symbol"
                  ? `${inspectItem.record.code} — ${inspectItem.record.name}`
                  : "Details"
        }
        description={
          inspectItem?.kind === "nomination"
            ? `Election nomination for ${inspectItem.record.election_code}`
            : inspectItem?.kind === "candidate"
              ? "Master candidate profile reusable across elections."
              : inspectItem?.kind === "party"
                ? "Registered political party metadata and uploaded flag."
                : "Electoral ballot symbol artwork and bilingual TTS metadata."
        }
        error={inspectorError}
        badges={
          inspectItem?.kind === "nomination" ? (
            <>
              <Badge tone={inspectItem.record.assembly_type === "NATIONAL" ? "brand" : "teal"}>
                {inspectItem.record.constituency_code}
              </Badge>
              <Badge tone={inspectItem.record.is_approved ? "emerald" : "amber"}>
                {inspectItem.record.is_approved ? "Approved" : "Pending"}
              </Badge>
              <Badge tone="neutral">Ballot #{inspectItem.record.ballot_position}</Badge>
            </>
          ) : inspectItem?.kind === "candidate" ? (
            <Badge tone={inspectItem.record.is_active ? "emerald" : "neutral"}>
              {inspectItem.record.is_active ? "Active" : "Inactive"}
            </Badge>
          ) : inspectItem?.kind === "party" ? (
            <>
              <Badge tone={inspectItem.record.is_active ? "emerald" : "neutral"}>
                {inspectItem.record.is_active ? "Active" : "Inactive"}
              </Badge>
              {inspectItem.record.is_independent_group ? <Badge tone="amber">Independent Group</Badge> : null}
            </>
          ) : inspectItem?.kind === "symbol" ? (
            <Badge tone={inspectItem.record.is_active ? "emerald" : "neutral"}>
              {inspectItem.record.is_active ? "Active" : "Inactive"}
            </Badge>
          ) : null
        }
        mediaPreview={
          inspectItem?.kind === "party" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {inspectItem.record.flag_image_url ? (
                  <img
                    src={inspectItem.record.flag_image_url}
                    alt={`${inspectItem.record.name} flag`}
                    className="h-14 w-24 rounded-[var(--radius-control)] border border-hairline bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-24 items-center justify-center rounded-[var(--radius-control)] border border-dashed border-border-strong bg-card text-[11px] text-ink-muted">
                    No flag uploaded
                  </div>
                )}
                <div className="text-xs">
                  <div className="font-medium text-ink">Party Flag Artwork</div>
                  <div className="text-[11px] text-ink-muted">PNG, JPEG, WEBP, or SVG (max 2 MB)</div>
                </div>
              </div>
              {isElectionManagerOrAbove ? (
                <label className="ds-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle">
                  <ImagePlus className="size-3.5 text-brand" />
                  <span>{uploadingMedia ? "Uploading..." : inspectItem.record.flag_image_url ? "Replace Flag" : "Upload Flag"}</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                    disabled={uploadingMedia}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = "";
                      void handleReplaceInspectorMedia(f);
                    }}
                  />
                </label>
              ) : null}
            </div>
          ) : inspectItem?.kind === "symbol" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {inspectItem.record.symbol_image_url ? (
                  <img
                    src={inspectItem.record.symbol_image_url}
                    alt={`${inspectItem.record.name} symbol`}
                    className="size-16 rounded-[var(--radius-control)] border border-hairline bg-white object-contain p-1.5"
                  />
                ) : (
                  <div className="flex size-16 items-center justify-center rounded-[var(--radius-control)] border border-dashed border-border-strong bg-card text-center text-[10px] text-ink-muted">
                    No artwork
                  </div>
                )}
                <div className="text-xs">
                  <div className="font-medium text-ink">Electoral Symbol Artwork</div>
                  <div className="text-[11px] text-ink-muted">Displayed on Voter Booth NA &amp; PA ballots</div>
                </div>
              </div>
              {isElectionManagerOrAbove ? (
                <label className="ds-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle">
                  <ImagePlus className="size-3.5 text-brand" />
                  <span>
                    {uploadingMedia
                      ? "Uploading..."
                      : inspectItem.record.symbol_image_url
                        ? "Replace Symbol"
                        : "Upload Symbol"}
                  </span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                    disabled={uploadingMedia}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = "";
                      void handleReplaceInspectorMedia(f);
                    }}
                  />
                </label>
              ) : null}
            </div>
          ) : inspectItem?.kind === "nomination" &&
            (inspectItem.record.party_flag_url || inspectItem.record.symbol_image_url) ? (
            <div className="flex flex-wrap items-center gap-4">
              {inspectItem.record.party_flag_url ? (
                <div className="flex items-center gap-2">
                  <img
                    src={inspectItem.record.party_flag_url}
                    alt=""
                    className="h-10 w-16 rounded-[4px] border border-hairline bg-white object-cover"
                  />
                  <span className="text-xs text-ink-secondary">Party Flag</span>
                </div>
              ) : null}
              {inspectItem.record.symbol_image_url ? (
                <div className="flex items-center gap-2">
                  <img
                    src={inspectItem.record.symbol_image_url}
                    alt=""
                    className="size-12 rounded-[var(--radius-control)] border border-hairline bg-white object-contain p-1"
                  />
                  <span className="text-xs text-ink-secondary">Electoral Symbol</span>
                </div>
              ) : null}
            </div>
          ) : null
        }
        sections={
          inspectItem?.kind === "nomination"
            ? [
                {
                  title: "Nomination Details",
                  fields: [
                    { label: "Election", value: inspectItem.record.election_code, tabular: true },
                    { label: "Constituency", value: `${inspectItem.record.constituency_code} (${inspectItem.record.assembly_type})` },
                    { label: "Candidate (English)", value: inspectItem.record.candidate_name },
                    { label: "Candidate (Urdu)", value: inspectItem.record.candidate_name_ur || "—", rtl: true },
                    { label: "Party", value: inspectItem.record.party_name ?? "Independent" },
                    { label: "Symbol", value: `${inspectItem.record.symbol_name} (${inspectItem.record.symbol_code})` },
                    { label: "Ballot Position", value: `#${inspectItem.record.ballot_position}`, tabular: true },
                    { label: "Record ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true },
                  ],
                },
                {
                  title: "Bilingual Voice / TTS Scripts",
                  fields: [
                    { label: "TTS Label (EN)", value: inspectItem.record.tts_label || "—", fullWidth: true },
                    { label: "TTS Label (UR)", value: inspectItem.record.tts_label_ur || "—", rtl: true, fullWidth: true },
                    { label: "Confirmation Prompt (EN)", value: inspectItem.record.confirmation_prompt || "—", fullWidth: true },
                    { label: "Confirmation Prompt (UR)", value: inspectItem.record.confirmation_prompt_ur || "—", rtl: true, fullWidth: true },
                  ],
                },
                {
                  title: "Audit Attribution",
                  fields: [
                    { label: "Created At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                    { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                  ],
                },
              ]
            : inspectItem?.kind === "candidate"
              ? [
                  {
                    title: "Candidate Profile",
                    fields: [
                      { label: "Full Name (English)", value: inspectItem.record.full_name },
                      { label: "Full Name (Urdu)", value: inspectItem.record.full_name_ur || "—", rtl: true },
                      { label: "Party Affiliation", value: inspectItem.record.party_name ?? "Independent" },
                      { label: "Party Code", value: inspectItem.record.party_code ?? "—", tabular: true },
                      { label: "Biography", value: inspectItem.record.biography || "—", fullWidth: true },
                      { label: "Record ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true, fullWidth: true },
                    ],
                  },
                  {
                    title: "Audit Attribution",
                    fields: [
                      { label: "Created At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                      { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                    ],
                  },
                ]
              : inspectItem?.kind === "party"
                ? [
                    {
                      title: "Political Party Metadata",
                      fields: [
                        { label: "Party Code", value: inspectItem.record.code, copyValue: inspectItem.record.code, tabular: true },
                        { label: "Short Name", value: inspectItem.record.short_name || "—" },
                        { label: "Party Name (English)", value: inspectItem.record.name, fullWidth: true },
                        { label: "Party Name (Urdu)", value: inspectItem.record.name_ur || "—", rtl: true, fullWidth: true },
                        { label: "Independent Group", value: inspectItem.record.is_independent_group ? "Yes" : "No" },
                        { label: "Record ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true },
                      ],
                    },
                    {
                      title: "Audit Attribution",
                      fields: [
                        { label: "Created At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                        { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                      ],
                    },
                  ]
                : inspectItem?.kind === "symbol"
                  ? [
                      {
                        title: "Electoral Symbol Metadata",
                        fields: [
                          { label: "Symbol Code", value: inspectItem.record.code, copyValue: inspectItem.record.code, tabular: true },
                          { label: "Assigned Party", value: inspectItem.record.party_code ?? "Independent / Unassigned" },
                          { label: "Symbol Name (English)", value: inspectItem.record.name },
                          { label: "Symbol Name (Urdu)", value: inspectItem.record.name_ur || "—", rtl: true },
                          { label: "TTS Label (EN)", value: inspectItem.record.tts_label, fullWidth: true },
                          { label: "TTS Label (UR)", value: inspectItem.record.tts_label_ur || "—", rtl: true, fullWidth: true },
                          { label: "Accessible Description (EN)", value: inspectItem.record.accessible_description, fullWidth: true },
                          { label: "Accessible Description (UR)", value: inspectItem.record.accessible_description_ur || "—", rtl: true, fullWidth: true },
                          { label: "Record ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true, fullWidth: true },
                        ],
                      },
                      {
                        title: "Audit Attribution",
                        fields: [
                          { label: "Created At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                          { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                        ],
                      },
                    ]
                  : []
        }
      />
    </div>
  );
}
