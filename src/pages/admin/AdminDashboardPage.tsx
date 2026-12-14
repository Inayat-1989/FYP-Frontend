import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  FileSpreadsheet,
  Fingerprint,
  Landmark,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
  Users,
  Vote,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchAdminDashboardSummary, type AdminDashboardSummary } from "@/api/accounts";
import { fetchElectionsSummary, type ElectionsSummary } from "@/api/elections";
import { fetchVotersSummary, type VotersSummary } from "@/api/voters";
import { ChartCard, CivicBarChart, CivicDonutChart } from "@/components/admin/ChartCard";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiSkeleton } from "@/components/ui/Skeleton";
import { useAdminAuth } from "@/context/AdminAuthContext";

export function AdminDashboardPage() {
  const { isSuperAdminOrAbove } = useAdminAuth();
  const [electionsSummary, setElectionsSummary] = useState<ElectionsSummary | null>(null);
  const [votersSummary, setVotersSummary] = useState<VotersSummary | null>(null);
  const [govSummary, setGovSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [elecRes, votersRes, govRes] = await Promise.all([
        fetchElectionsSummary(),
        fetchVotersSummary(),
        isSuperAdminOrAbove ? fetchAdminDashboardSummary() : Promise.resolve(null),
      ]);
      setElectionsSummary(elecRes);
      setVotersSummary(votersRes);
      setGovSummary(govRes);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [isSuperAdminOrAbove]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-ink">Dashboard</h1>

        <Button
          variant="secondary"
          size="sm"
          loading={loading}
          leftIcon={<RefreshCw />}
          onClick={() => void loadData()}
        >
          Refresh
        </Button>
      </div>

      <ErrorBanner error={error} />

      {/* KPI Metrics Grid */}
      <section aria-label="Key Performance Indicators" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {loading && !electionsSummary ? (
          <>
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
          </>
        ) : (
          <>
            <KpiStatCard
              label="Total Elections"
              value={electionsSummary ? electionsSummary.total_elections : "—"}
              icon={<FileSpreadsheet />}
            />

            <KpiStatCard
              label="Active Election"
              value={electionsSummary?.open_election_code ?? "None"}
              icon={<Vote />}
              tone={electionsSummary?.open_election_code ? "brand" : "amber"}
            />

            <KpiStatCard
              label="Eligible Citizens"
              value={votersSummary ? votersSummary.eligible_mvp_citizens : "—"}
              icon={<Fingerprint />}
              tone="teal"
              sublabel={
                votersSummary
                  ? `${votersSummary.enrolled_biometric_citizens} enrolled`
                  : undefined
              }
            />

            {isSuperAdminOrAbove ? (
              <>
                <KpiStatCard
                  label="Admin Accounts"
                  value={govSummary ? govSummary.total_admins : "—"}
                  icon={<Users />}
                  sublabel={govSummary ? `${govSummary.active_admins} active` : undefined}
                />
                <KpiStatCard
                  label="Active Sessions"
                  value={govSummary ? govSummary.active_sessions_count : "—"}
                  icon={<ShieldCheck />}
                />
                <KpiStatCard
                  label="Failed Logins (24h)"
                  value={govSummary ? govSummary.failed_logins_last_24h : "—"}
                  icon={<Lock />}
                  tone={govSummary && govSummary.failed_logins_last_24h > 0 ? "amber" : "brand"}
                />
              </>
            ) : null}
          </>
        )}
      </section>

      {/* Quick Operational Modules */}
      <section aria-label="Quick Operations" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: "/admin/constituencies", title: "Constituencies & Blocks", desc: "NA/PA seats & block mappings", icon: <Landmark className="size-4 text-brand" /> },
          { to: "/admin/candidates", title: "Parties & Candidates", desc: "Symbols, Urdu TTS & nominations", icon: <Award className="size-4 text-brand" /> },
          { to: "/admin/polling", title: "Polling & Serial Ranges", desc: "Stations & non-overlapping ranges", icon: <Building2 className="size-4 text-brand" /> },
          { to: "/admin/imports", title: "CSV Data Imports", desc: "Upload, validate & promote CSVs", icon: <Upload className="size-4 text-brand" /> },
          { to: "/admin/results", title: "Turnout & Results", desc: "Funnel, embargo & certified tallies", icon: <BarChart3 className="size-4 text-brand" /> },
          { to: "/admin/voters", title: "Citizens & Biometrics", desc: "NADRA registry & fingerprints", icon: <Fingerprint className="size-4 text-brand" /> },
          { to: "/admin/elections", title: "Elections & Lifecycle", desc: "Reconcile, schedule, open & close", icon: <FileSpreadsheet className="size-4 text-brand" /> },
          { to: "/admin/security", title: "PIN & Sessions", desc: "Rotate PIN & revoke sessions", icon: <ShieldCheck className="size-4 text-brand" /> },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="ds-focus group flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-hairline bg-card p-3.5 transition-colors hover:border-brand/50 hover:bg-subtle/40 no-underline hover:no-underline"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-soft">
                {item.icon}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-ink">{item.title}</div>
                <div className="truncate text-[11px] text-ink-muted">{item.desc}</div>
              </div>
            </div>
            <ArrowRight className="size-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
          </Link>
        ))}
      </section>

      {/* Interactive Recharts Analytics */}
      <section className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Elections by Status"
          action={
            <Link to="/admin/elections" className="no-underline hover:no-underline">
              <Button variant="secondary" size="sm" rightIcon={<ArrowRight />}>
                Manage
              </Button>
            </Link>
          }
        >
          {electionsSummary && electionsSummary.elections_by_status.length > 0 ? (
            <CivicBarChart
              data={electionsSummary.elections_by_status.map((item) => ({
                label: item.label,
                count: item.count,
              }))}
              metricName="Elections"
            />
          ) : (
            <EmptyState
              icon={<FileSpreadsheet />}
              title="No elections yet"
              description="Create an election to get started."
            />
          )}
        </ChartCard>

        {isSuperAdminOrAbove && govSummary ? (
          <ChartCard
            title="Admins by Role"
            action={
              <Link to="/admin/accounts" className="no-underline hover:no-underline">
                <Button variant="secondary" size="sm" rightIcon={<ArrowRight />}>
                  Manage
                </Button>
              </Link>
            }
          >
            <CivicDonutChart
              data={govSummary.admins_by_role.map((item) => ({
                label: item.label,
                count: item.count,
              }))}
            />
          </ChartCard>
        ) : null}
      </section>

      {isSuperAdminOrAbove && govSummary ? (
        <ChartCard
          title="Audit Activity (24h)"
          height={220}
          action={
            <div className="flex items-center gap-2">
              <Badge tone="emerald" dot>
                Immutable
              </Badge>
              <Link to="/admin/audit" className="no-underline hover:no-underline">
                <Button variant="secondary" size="sm" rightIcon={<ArrowRight />}>
                  Audit Log
                </Button>
              </Link>
            </div>
          }
        >
          {govSummary.recent_audit_breakdown_24h.length > 0 ? (
            <CivicBarChart
              data={govSummary.recent_audit_breakdown_24h.map((item) => ({
                label: item.action,
                count: item.count,
              }))}
              metricName="Events"
            />
          ) : (
            <EmptyState
              icon={<Activity />}
              title="No recent activity"
              description="Audit events appear here automatically."
            />
          )}
        </ChartCard>
      ) : null}
    </div>
  );
}
