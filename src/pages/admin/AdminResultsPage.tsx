import {
  AlertCircle,
  Award,
  BarChart3,
  Calculator,
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  Vote,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { fetchElections, type ElectionRecord } from "@/api/elections";
import {
  computeElectionResults,
  fetchElectionConservationAudit,
  fetchElectionResults,
  fetchLiveTurnout,
  type ElectionConservationReport,
  type ElectionResultsPayload,
  type LiveTurnoutSummary,
} from "@/api/results";
import { ChartCard, CIVIC_CHART_COLORS } from "@/components/admin/ChartCard";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";

export function AdminResultsPage() {
  const { user } = useAdminAuth();
  const canCompute = user?.role !== "VIEWER";

  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [selectedElectionId, setSelectedElectionId] = useState<string>("");
  const [turnout, setTurnout] = useState<LiveTurnoutSummary | null>(null);
  const [conservation, setConservation] = useState<ElectionConservationReport | null>(null);
  const [results, setResults] = useState<ElectionResultsPayload | null>(null);
  const [embargoed, setEmbargoed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [computing, setComputing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadElections = useCallback(async () => {
    const res = await fetchElections({ page_size: 50 });
    setElections(res.results);
    if (!selectedElectionId && res.results.length > 0) {
      const openOne = res.results.find((e) => e.status === "OPEN") ?? res.results[0];
      setSelectedElectionId(openOne.id);
    }
  }, [selectedElectionId]);

  const loadTurnoutAndResults = useCallback(async (electionId: string) => {
    if (!electionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorText(null);
    setEmbargoed(false);
    setResults(null);
    try {
      const [turnoutData, conservationData] = await Promise.all([
        fetchLiveTurnout(electionId),
        fetchElectionConservationAudit(electionId),
      ]);
      setTurnout(turnoutData);
      setConservation(conservationData);

      if (turnoutData.results_embargoed) {
        setEmbargoed(true);
      } else {
        try {
          const detail = await fetchElectionResults(electionId);
          setResults(detail);
        } catch (err) {
          if (err instanceof ApiError && err.code === "RESULTS_EMBARGOED_WHILE_OPEN") {
            setEmbargoed(true);
          }
        }
      }
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.accessibleMessage : "Failed to load turnout & results.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadElections();
  }, [loadElections]);

  useEffect(() => {
    if (selectedElectionId) {
      void loadTurnoutAndResults(selectedElectionId);
    }
  }, [loadTurnoutAndResults, selectedElectionId]);

  async function handleComputeResults() {
    if (!selectedElectionId || !canCompute) return;
    setComputing(true);
    try {
      const computed = await computeElectionResults(selectedElectionId);
      setResults(computed);
      setEmbargoed(false);
      toast.success("Candidate tallies and participation-vs-ballot reconciliation computed.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.accessibleMessage : "Failed to compute results.");
    } finally {
      setComputing(false);
    }
  }

  function handleExportResultsCsv() {
    if (!results) return;
    const header =
      "election_code,assembly_type,constituency_code,constituency_name,candidate_name,party_name,symbol_name,vote_count,vote_share_percent,participation_count,anonymous_ballots,reconciled";
    const rows: string[] = [header];
    for (const c of results.constituencies) {
      for (const t of c.candidate_tallies) {
        const csvLine = [
          results.election_code,
          c.assembly_type,
          c.constituency_code,
          c.constituency_name,
          t.candidate_name,
          t.party_name,
          t.symbol_name,
          t.vote_count,
          t.vote_share_percent.toFixed(2),
          c.total_participation_count,
          c.total_anonymous_ballots,
          c.is_reconciled ? "MATCHED" : "MISMATCH",
        ]
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(",");
        rows.push(csvLine);
      }
    }
    const blob = new Blob([`${rows.join("\n")}\n`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${results.election_code.toLowerCase()}_results.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${results.election_code} certified results CSV.`);
  }

  const turnoutChartData =
    turnout?.constituencies.map((c) => ({
      code: c.constituency_code,
      turnout: c.turnout_percent,
      participations: c.participation_count,
      ballots: c.anonymous_ballot_count,
    })) ?? [];

  return (
    <div className="space-y-5">
      {/* Header & Election Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Turnout &amp; Election Results</h1>
          <p className="text-xs text-ink-muted">
            Live participation telemetry while OPEN; embargoed candidate tallies &amp; reconciliation post-close.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select election"
            value={selectedElectionId}
            onChange={(e) => setSelectedElectionId(e.target.value)}
            className="ds-focus h-9 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
          >
            {elections.map((el) => (
              <option key={el.id} value={el.id}>
                {el.code} ({el.status}) — {el.title}
              </option>
            ))}
          </select>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw />}
            loading={loading}
            onClick={() => void loadTurnoutAndResults(selectedElectionId)}
          >
            Refresh
          </Button>

          {results && !embargoed ? (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download />}
              onClick={handleExportResultsCsv}
            >
              Export CSV
            </Button>
          ) : null}

          {canCompute && turnout && !turnout.results_embargoed ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Calculator />}
              loading={computing}
              onClick={() => void handleComputeResults()}
            >
              Compute Tallies
            </Button>
          ) : null}
        </div>
      </div>

      {errorText ? (
        <div role="alert" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger">
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      ) : null}

      {!turnout && !loading ? (
        <EmptyState
          icon={<BarChart3 />}
          title="No Election Selected"
          description="Create or select an election to inspect live turnout and post-close results."
        />
      ) : turnout ? (
        <>
          {/* Live Turnout KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiStatCard
              label="Materialized Voters"
              value={turnout.materialized_voters_count}
              icon={<Users />}
              tone="brand"
            />
            <KpiStatCard
              label="NA Participations"
              value={turnout.national_participation_count}
              icon={<Vote />}
              tone="teal"
            />
            <KpiStatCard
              label="PA Participations"
              value={turnout.provincial_participation_count}
              icon={<Vote />}
              tone="teal"
            />
            <KpiStatCard
              label="Tally Status"
              value={turnout.results_embargoed ? "Embargoed" : "Published"}
              icon={turnout.results_embargoed ? <Lock /> : <ShieldCheck />}
              tone={turnout.results_embargoed ? "amber" : "brand"}
              sublabel={`Election ${turnout.election_status}`}
            />
          </div>

          {/* Anonymous Voter Participation Funnel (Zero Candidate Linkage) */}
          {turnout.participation_funnel ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Anonymous Voter Participation Funnel</CardTitle>
                  <CardDescription>
                    Real-time per-assembly stage counts (Not Started / Draft / Confirmed / Cast) with zero candidate linkage.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      ["National Assembly (NA)", turnout.participation_funnel.na],
                      ["Provincial Assembly (PA)", turnout.participation_funnel.pa],
                    ] as const
                  ).map(([label, counts]) => (
                    <div
                      key={label}
                      className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3.5 space-y-2.5"
                    >
                      <div className="text-xs font-semibold text-ink">{label}</div>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="rounded-[var(--radius-control)] border border-hairline bg-card p-2">
                          <div className="text-[11px] text-ink-muted">Not Started</div>
                          <div className="mt-0.5 text-sm font-semibold text-ink tabular-nums">{counts.not_started}</div>
                        </div>
                        <div className="rounded-[var(--radius-control)] border border-hairline bg-card p-2">
                          <div className="text-[11px] text-ink-muted">Draft</div>
                          <div className="mt-0.5 text-sm font-semibold text-warning tabular-nums">{counts.draft}</div>
                        </div>
                        <div className="rounded-[var(--radius-control)] border border-hairline bg-card p-2">
                          <div className="text-[11px] text-ink-muted">Confirmed</div>
                          <div className="mt-0.5 text-sm font-semibold text-brand tabular-nums">{counts.confirmed}</div>
                        </div>
                        <div className="rounded-[var(--radius-control)] border border-hairline bg-card p-2">
                          <div className="text-[11px] text-ink-muted">Cast</div>
                          <div className="mt-0.5 text-sm font-semibold text-success tabular-nums">{counts.cast}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Live Turnout Bar Chart */}
          <ChartCard
            title="Constituency Turnout (%)"
            description="Participation ratio by NA and PA constituency — zero candidate vote exposure while OPEN."
            height={260}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={turnoutChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                <YAxis unit="%" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} domain={[0, 100]} />
                <RechartsTooltip />
                <Bar dataKey="turnout" name="Turnout %" radius={[4, 4, 0, 0]}>
                  {turnoutChartData.map((_, idx) => (
                    <Cell key={idx} fill={CIVIC_CHART_COLORS[idx % CIVIC_CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Embargo Notice OR Post-Close Candidate Tallies & Reconciliation */}
          {embargoed ? (
            <Card>
              <CardContent className="flex items-start gap-3 p-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-warning-soft text-warning">
                  <Lock className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-ink">Candidate Tallies Strictly Embargoed</h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Election <span className="font-medium text-ink">{turnout.election_code}</span> is currently{" "}
                    <Badge tone="amber">{turnout.election_status}</Badge>. Candidate vote counts remain strictly hidden
                    until polls are formally closed.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : results && results.constituencies.length > 0 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">Post-Close Tallies &amp; Reconciliation</h2>
                <Badge tone={results.all_constituencies_reconciled ? "emerald" : "crimson"} dot>
                  {results.all_constituencies_reconciled
                    ? "All Constituencies Reconciled (0 Discrepancy)"
                    : "Reconciliation Discrepancy Detected"}
                </Badge>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {results.constituencies.map((item) => (
                  <Card key={item.election_constituency_id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                        <div>
                          <CardTitle className="flex items-center gap-2">
                            <span className="tabular-nums">{item.constituency_code}</span>
                            <Badge tone="neutral">{item.assembly_type}</Badge>
                          </CardTitle>
                          <CardDescription>{item.constituency_name}</CardDescription>
                        </div>
                        <Badge tone={item.is_reconciled ? "emerald" : "crimson"}>
                          {item.is_reconciled
                            ? `Reconciled (${item.total_anonymous_ballots} ballots)`
                            : `Discrepancy: ${item.discrepancy_count}`}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {item.winner_candidate_name ? (
                        <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-brand-soft-border bg-brand-soft px-3 py-2 text-xs font-medium text-brand">
                          <Award className="size-4 shrink-0" />
                          <span>Leader / Winner: {item.winner_candidate_name}</span>
                        </div>
                      ) : item.is_tie ? (
                        <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-warning-border bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
                          <CheckCircle2 className="size-4 shrink-0" />
                          <span>Tie detected across leading candidates</span>
                        </div>
                      ) : null}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-hairline text-[11px] text-ink-muted">
                              <th className="py-2 pr-2">Candidate</th>
                              <th className="py-2 pr-2">Party / Symbol</th>
                              <th className="py-2 pr-2 text-right">Votes</th>
                              <th className="py-2 text-right">Share</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-hairline">
                            {item.candidate_tallies.map((t) => (
                              <tr key={t.election_candidate_id}>
                                <td className="py-2 pr-2 font-medium text-ink">{t.candidate_name}</td>
                                <td className="py-2 pr-2 text-ink-secondary">
                                  {t.party_name} • {t.symbol_name}
                                </td>
                                <td className="py-2 pr-2 text-right font-semibold text-ink tabular-nums">
                                  {t.vote_count}
                                </td>
                                <td className="py-2 text-right text-ink-secondary tabular-nums">
                                  {t.vote_share_percent.toFixed(1)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="text-xs text-ink-secondary">
                  Tallies have not been computed yet for this closed election.
                </div>
                {canCompute ? (
                  <Button variant="primary" size="sm" leftIcon={<Calculator />} loading={computing} onClick={() => void handleComputeResults()}>
                    Compute Tallies Now
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          )}

          {/* 4-Way Vote Conservation & SHA-256 Ballot Chain Audit (F2-86 / ADR-024) */}
          {conservation ? (
            <Card>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>4-Way Vote Conservation &amp; Cryptographic Chain Audit</CardTitle>
                  <CardDescription>
                    Eligible Disabled Snapshot = Voted + Not Voted; Participations == Issuances == Anonymous Ballots ==
                    Tallies; SHA-256 Ballot Chain verified.
                  </CardDescription>
                </div>
                <Badge tone={conservation.all_checks_passed ? "emerald" : "crimson"} dot>
                  {conservation.all_checks_passed ? "All 4 Invariants Verified" : "Discrepancy Detected"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3">
                    <div className="text-[11px] text-ink-muted">1. Roll Conservation</div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {conservation.totals.voted_participation_count} + {conservation.totals.not_voted_eligible_count}{" "}
                        = {conservation.totals.eligible_disabled_snapshot}
                      </span>
                      <Badge tone={conservation.invariants.roll_conservation_ok ? "emerald" : "crimson"}>
                        {conservation.invariants.roll_conservation_ok ? "PASS" : "FAIL"}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3">
                    <div className="text-[11px] text-ink-muted">2. Ballot-Box Conservation</div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {conservation.totals.voted_participation_count} / {conservation.totals.ballot_issuance_count} /{" "}
                        {conservation.totals.anonymous_ballot_count}
                      </span>
                      <Badge tone={conservation.invariants.box_conservation_ok ? "emerald" : "crimson"}>
                        {conservation.invariants.box_conservation_ok ? "PASS" : "FAIL"}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3">
                    <div className="text-[11px] text-ink-muted">3. Tally Conservation</div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {conservation.results_embargoed
                          ? "Embargoed"
                          : `${conservation.totals.candidate_tally_sum ?? 0} = ${conservation.totals.anonymous_ballot_count}`}
                      </span>
                      <Badge tone={conservation.invariants.tally_conservation_ok ? "emerald" : "crimson"}>
                        {conservation.invariants.tally_conservation_ok ? "PASS" : "FAIL"}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3">
                    <div className="text-[11px] text-ink-muted">4. SHA-256 Ballot Chain</div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {conservation.hash_chain.total_ballots_checked} ballots
                      </span>
                      <Badge tone={conservation.invariants.hash_chain_ok ? "emerald" : "crimson"}>
                        {conservation.invariants.hash_chain_ok ? "SEALED" : "BROKEN"}
                      </Badge>
                    </div>
                  </div>
                </div>

                {conservation.constituencies.length > 0 ? (
                  <div className="overflow-x-auto rounded-[var(--radius-control)] border border-hairline">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                        <tr>
                          <th className="px-3 py-2">Constituency</th>
                          <th className="px-3 py-2 text-right">Eligible Snapshot</th>
                          <th className="px-3 py-2 text-right">Voted</th>
                          <th className="px-3 py-2 text-right">Not Voted</th>
                          <th className="px-3 py-2 text-right">Issuances</th>
                          <th className="px-3 py-2 text-right">Ballots</th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {conservation.constituencies.map((row) => (
                          <tr key={row.election_constituency_id}>
                            <td className="px-3 py-2 font-medium text-ink">
                              {row.constituency_code} ({row.assembly_type})
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink">
                              {row.eligible_disabled_snapshot}
                              {row.snapshot_frozen ? (
                                <span className="ml-1 text-[10px] text-brand">frozen</span>
                              ) : null}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink">
                              {row.voted_participation_count}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                              {row.not_voted_eligible_count}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink">{row.ballot_issuance_count}</td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink">{row.anonymous_ballot_count}</td>
                            <td className="px-3 py-2 text-right">
                              <Badge tone={row.all_checks_passed ? "emerald" : "crimson"}>
                                {row.all_checks_passed ? "Verified" : "Check Failed"}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
