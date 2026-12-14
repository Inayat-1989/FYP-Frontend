import {
  Activity,
  ArrowRight,
  FileSpreadsheet,
  Fingerprint,
  Lock,
  RefreshCw,
  ShieldCheck,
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
      <section aria-label="Key Performance Indicators" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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
