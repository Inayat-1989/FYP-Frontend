import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

export const CIVIC_CHART_COLORS = [
  "#015C28", // Deep Pakistani Emerald
  "#0F766E", // Civic Teal
  "#10B981", // Vibrant Emerald
  "#B45309", // Institutional Amber
  "#46544C", // Graphite Slate
  "#BE123C", // Alert Crimson
];

const tooltipContentStyle = {
  backgroundColor: "var(--surface-card)",
  border: "1px solid var(--border-hairline)",
  borderRadius: "8px",
  boxShadow: "var(--shadow-popover)",
  fontSize: "12px",
  color: "var(--ink-primary)",
  padding: "8px 12px",
};

export interface ChartCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  height?: number;
}

export function ChartCard({ title, description, action, children, height = 240 }: ChartCardProps) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        {action}
      </CardHeader>
      <CardContent>
        <div style={{ width: "100%", height }}>{children}</div>
      </CardContent>
    </Card>
  );
}

export interface TurnoutPoint {
  time: string;
  votes: number;
  verified: number;
}

export function TurnoutAreaChart({ data }: { data: TurnoutPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="civicEmeraldFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#015C28" stopOpacity={0.28} />
            <stop offset="95%" stopColor="#015C28" stopOpacity={0.01} />
          </linearGradient>
          <linearGradient id="civicTealFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#0F766E" stopOpacity={0.2} />
            <stop offset="95%" stopColor="#0F766E" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
        <XAxis
          dataKey="time"
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          axisLine={{ stroke: "var(--border-hairline)" }}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          axisLine={false}
          tickLine={false}
        />
        <RechartsTooltip contentStyle={tooltipContentStyle} />
        <Area
          type="monotone"
          dataKey="verified"
          name="Biometric Verified"
          stroke="#0F766E"
          strokeWidth={1.75}
          fill="url(#civicTealFill)"
        />
        <Area
          type="monotone"
          dataKey="votes"
          name="Anonymous Ballots Cast"
          stroke="#015C28"
          strokeWidth={2.25}
          fill="url(#civicEmeraldFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export interface CategoryMetric {
  label: string;
  count: number;
}

export function CivicBarChart({ data, metricName = "Count" }: { data: CategoryMetric[]; metricName?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }} barSize={28}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          axisLine={{ stroke: "var(--border-hairline)" }}
          tickLine={false}
        />
        <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
        <RechartsTooltip contentStyle={tooltipContentStyle} cursor={{ fill: "var(--surface-subtle)" }} />
        <Bar dataKey="count" name={metricName} radius={[5, 5, 0, 0]}>
          {data.map((entry, idx) => (
            <Cell key={entry.label} fill={CIVIC_CHART_COLORS[idx % CIVIC_CHART_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CivicDonutChart({ data }: { data: CategoryMetric[] }) {
  const total = data.reduce((acc, item) => acc + item.count, 0);

  return (
    <div className="flex h-full items-center gap-4">
      <div className="h-full w-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={76}
              paddingAngle={2}
              stroke="var(--surface-card)"
              strokeWidth={2}
            >
              {data.map((entry, idx) => (
                <Cell key={entry.label} fill={CIVIC_CHART_COLORS[idx % CIVIC_CHART_COLORS.length]} />
              ))}
            </Pie>
            <RechartsTooltip contentStyle={tooltipContentStyle} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-1 flex-col gap-2">
        <div className="mb-1 border-b border-hairline pb-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Total</div>
          <div className="font-display text-xl font-extrabold text-ink tabular-nums">
            {total.toLocaleString()}
          </div>
        </div>
        {data.map((item, idx) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return (
            <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 text-ink-secondary">
                <span
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: CIVIC_CHART_COLORS[idx % CIVIC_CHART_COLORS.length] }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {item.count} <span className="text-ink-muted">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
