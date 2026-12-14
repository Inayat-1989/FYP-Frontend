import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Activity, Cpu, Database, RefreshCw, Server } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchAiHealth, type AiHealthResponse } from "@/api/ai";
import { fetchHealth, type HealthResponse } from "@/api/client";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function HealthPopover() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [aiHealth, setAiHealth] = useState<AiHealthResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [h, ai] = await Promise.all([
        fetchHealth().catch(() => null),
        fetchAiHealth().catch(() => null),
      ]);
      setHealth(h);
      setAiHealth(ai);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const isHealthy = health?.status === "ok" && health?.database === "ok";

  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          className="ds-focus inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-border-strong cursor-pointer"
        >
          <span className="relative flex size-2">
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${
                isHealthy ? "animate-ping bg-success" : "bg-warning"
              }`}
            />
            <span className={`relative inline-flex size-2 rounded-full ${isHealthy ? "bg-success" : "bg-warning"}`} />
          </span>
          <span>{isHealthy ? "All Systems Nominal" : "Checking Services"}</span>
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          className="ds-root z-50 w-72 rounded-[var(--radius-card)] border border-hairline bg-card p-3.5 text-ink shadow-[var(--shadow-popover)]"
        >
          <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Activity className="size-3.5 text-brand" />
              <span>Local Infrastructure</span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              loading={loading}
              onClick={() => void refresh()}
              aria-label="Refresh system health"
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </div>

          <div className="space-y-2.5 text-xs">
            <ServiceRow
              icon={<Server className="size-3.5" />}
              label="Django REST API"
              status={health?.status ?? "checking"}
              ok={health?.status === "ok"}
            />
            <ServiceRow
              icon={<Database className="size-3.5" />}
              label="PostgreSQL 16"
              status={health?.database ?? "checking"}
              ok={health?.database === "ok"}
            />
            <ServiceRow
              icon={<Cpu className="size-3.5" />}
              label="AI Voice Brain"
              status={aiHealth ? aiHealth.brain_provider : "checking"}
              ok={aiHealth?.status === "ok"}
            />
          </div>

          {aiHealth ? (
            <div className="mt-3 rounded-[var(--radius-control)] border border-hairline bg-subtle/60 px-2.5 py-2 text-[11px] text-ink-secondary">
              Ballot transcript logging:{" "}
              <strong className="font-semibold text-success">
                {aiHealth.ballot_transcript_logging ? "Enabled" : "Disabled"}
              </strong>
            </div>
          ) : null}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function ServiceRow({
  icon,
  label,
  status,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  status: string;
  ok: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-ink-secondary">
        <span className="text-ink-muted">{icon}</span>
        <span>{label}</span>
      </span>
      <Badge tone={ok ? "emerald" : "amber"} dot>
        {status}
      </Badge>
    </div>
  );
}
