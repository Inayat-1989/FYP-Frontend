import {
  FileSpreadsheet,
  Fingerprint,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  ShieldCheck,
  Users,
  Vote,
} from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";
import { SPRING_INDICATOR } from "@/styles/motion";

interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Overview",
    items: [{ id: "dashboard", label: "Operations Dashboard", icon: <LayoutDashboard /> }],
  },
  {
    title: "Election Ops",
    items: [
      { id: "elections", label: "Elections & Reconciliation", icon: <FileSpreadsheet />, badge: "1 OPEN" },
      { id: "voters", label: "Citizens & Biometrics", icon: <Fingerprint /> },
    ],
  },
  {
    title: "Governance",
    items: [
      { id: "accounts", label: "Admin RBAC Accounts", icon: <Users /> },
      { id: "audit", label: "Immutable Audit Trail", icon: <ScrollText /> },
      { id: "security", label: "My PIN & Sessions", icon: <ShieldCheck /> },
    ],
  },
];

export function AdminSidebarPreview() {
  const [collapsed, setCollapsed] = useState(false);
  const [activeId, setActiveId] = useState("dashboard");

  return (
    <div className="flex h-[460px] overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-canvas shadow-[var(--shadow-card)]">
      <motion.aside
        animate={{ width: collapsed ? 68 : 244 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="flex shrink-0 flex-col justify-between border-r border-hairline bg-sidebar p-2.5"
      >
        <div className="space-y-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-1.5 py-1">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand text-brand-fg font-display text-sm font-extrabold">
                PK
              </div>
              {!collapsed ? (
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-extrabold tracking-tight text-ink">
                    ECP Operations
                  </div>
                  <div className="truncate text-[10px] text-ink-muted">Accessible E-Voting</div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="ds-focus inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-hover hover:text-ink cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          </div>

          <nav className="space-y-3.5" aria-label="Sidebar preview navigation">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                {!collapsed ? (
                  <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    {group.title}
                  </div>
                ) : null}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = item.id === activeId;
                    const btn = (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveId(item.id)}
                        className={cn(
                          "ds-focus relative flex w-full items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                          collapsed && "justify-center px-0",
                          isActive ? "text-brand" : "text-ink-secondary hover:bg-surface-hover hover:text-ink",
                        )}
                      >
                        {isActive ? (
                          <motion.span
                            layoutId="admin-sidebar-preview-pill"
                            transition={SPRING_INDICATOR}
                            className="absolute inset-0 rounded-[var(--radius-control)] border border-brand-soft-border bg-brand-soft"
                          />
                        ) : null}
                        <span className="relative z-10 flex items-center [&_svg]:size-4">{item.icon}</span>
                        {!collapsed ? (
                          <span className="relative z-10 flex flex-1 items-center justify-between gap-2 truncate">
                            <span className="truncate">{item.label}</span>
                            {item.badge ? <Badge tone="emerald">{item.badge}</Badge> : null}
                          </span>
                        ) : null}
                      </button>
                    );

                    return collapsed ? (
                      <Tooltip key={item.id} content={item.label} side="right">
                        {btn}
                      </Tooltip>
                    ) : (
                      btn
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="border-t border-hairline pt-2.5">
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-[var(--radius-control)] border border-hairline bg-card px-2 py-2",
              collapsed && "justify-center px-0",
            )}
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-soft text-[11px] font-semibold text-brand">
              IU
            </div>
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-ink">inayat_admin</div>
                <div className="truncate text-[10px] text-ink-muted tabular-nums">CREATOR_SUPERUSER</div>
              </div>
            ) : null}
          </div>
        </div>
      </motion.aside>

      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-hairline bg-card px-5 py-3">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <span>Admin</span>
            <span>/</span>
            <span className="font-semibold text-ink capitalize">{activeId}</span>
          </div>
          <Badge tone="emerald" dot pulse>
            GE-2026-DEMO OPEN
          </Badge>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="flex size-11 items-center justify-center rounded-[var(--radius-card)] border border-brand-soft-border bg-brand-soft text-brand">
            <Vote className="size-5" />
          </div>
          <p className="mt-3 font-display text-sm font-bold text-ink">
            Active Section: <span className="text-brand capitalize">{activeId}</span>
          </p>
          <p className="mt-1 max-w-sm text-xs text-ink-secondary">
            Warm-Stone collapsible rail (<code className="font-mono">244px ↔ 68px</code>) with spring active
            indicator and crisp 1px hairlines.
          </p>
        </div>
      </div>
    </div>
  );
}
