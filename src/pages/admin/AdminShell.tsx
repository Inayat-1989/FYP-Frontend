import {
  Award,
  BarChart3,
  Building2,
  ClipboardCheck,
  Command as CommandIcon,
  ExternalLink,
  FileSpreadsheet,
  Fingerprint,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  ShieldCheck,
  Sun,
  Upload,
  Users,
  Vote,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CommandPalette } from "@/components/admin/CommandPalette";
import { HealthPopover } from "@/components/admin/HealthPopover";
import { RoleBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Kbd } from "@/components/ui/Kbd";
import { Tooltip } from "@/components/ui/Tooltip";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { useAdminTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/cn";
import { SPRING_INDICATOR } from "@/styles/motion";

const SIDEBAR_STORAGE_KEY = "evoting_admin_sidebar_collapsed";

interface NavItemConfig {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  superAdminOnly?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItemConfig[] }> = [
  {
    title: "Overview",
    items: [{ to: "/admin", label: "Dashboard", icon: <LayoutDashboard />, end: true }],
  },
  {
    title: "Election Ops",
    items: [
      { to: "/admin/elections", label: "Elections & Lifecycle", icon: <FileSpreadsheet /> },
      { to: "/admin/constituencies", label: "Constituencies & Blocks", icon: <Landmark /> },
      { to: "/admin/candidates", label: "Parties & Candidates", icon: <Award /> },
      { to: "/admin/polling", label: "Polling & Serial Ranges", icon: <Building2 /> },
      { to: "/admin/imports", label: "CSV Data Imports", icon: <Upload /> },
      { to: "/admin/results", label: "Turnout & Results", icon: <BarChart3 /> },
      { to: "/admin/voters", label: "Citizens & Biometrics", icon: <Fingerprint /> },
    ],
  },
  {
    title: "Governance",
    items: [
      { to: "/admin/approvals", label: "Approvals Queue", icon: <ClipboardCheck /> },
      { to: "/admin/accounts", label: "Admin Accounts", icon: <Users />, superAdminOnly: true },
      { to: "/admin/audit", label: "Audit Trail", icon: <ScrollText />, superAdminOnly: true },
      { to: "/admin/security", label: "PIN & Sessions", icon: <ShieldCheck /> },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/elections": "Elections",
  "/admin/constituencies": "Constituencies & Blocks",
  "/admin/candidates": "Parties & Candidates",
  "/admin/polling": "Polling & Serial Ranges",
  "/admin/imports": "CSV Data Imports",
  "/admin/results": "Turnout & Results",
  "/admin/voters": "Citizens & Biometrics",
  "/admin/approvals": "Approvals Queue",
  "/admin/accounts": "Admin Accounts",
  "/admin/audit": "Audit Log",
  "/admin/security": "Security",
};

export function AdminShell() {
  const { user, isSuperAdminOrAbove, logout } = useAdminAuth();
  const { resolvedTheme, toggleTheme } = useAdminTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    return () => root.removeAttribute("data-theme");
  }, [resolvedTheme]);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      return next;
    });
  }

  async function handleLogout() {
    setLoggingOut(true);
    await logout();
    navigate("/admin/login", { replace: true });
  }

  const pageTitle = ROUTE_TITLES[location.pathname] ?? "Operations";

  return (
    <div className="ds-root flex min-h-screen bg-canvas text-ink">
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />

      {/* Crisp Light Collapsible Sidebar */}
      <motion.aside
        aria-label="Admin Portal Navigation"
        animate={{ width: collapsed ? 64 : 240 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 hidden h-screen shrink-0 flex-col justify-between border-r border-hairline bg-sidebar p-2.5 md:flex"
      >
        <div className="space-y-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-1.5 py-1">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <span className="flex size-7.5 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand text-brand-fg">
                <ShieldCheck className="size-4" />
              </span>
              {!collapsed ? (
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold tracking-[-0.01em] text-ink">
                    E-Voting Admin Panel
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="ds-focus inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          </div>

          <nav className="space-y-4">
            {NAV_GROUPS.map((group) => {
              const visibleItems = group.items.filter((item) => !item.superAdminOnly || isSuperAdminOrAbove);
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.title}>
                  {!collapsed ? (
                    <div className="mb-1 px-2 text-[11px] font-medium text-ink-muted">{group.title}</div>
                  ) : null}
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          cn(
                            "ds-focus relative flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-[13px] font-medium transition-colors no-underline hover:no-underline",
                            collapsed && "justify-center px-0",
                            isActive ? "text-brand" : "text-ink-secondary hover:bg-subtle hover:text-ink",
                          )
                        }
                      >
                        {({ isActive }) => {
                          const content = (
                            <>
                              {isActive ? (
                                <motion.span
                                  layoutId="admin-shell-active-nav"
                                  transition={SPRING_INDICATOR}
                                  className="absolute inset-0 rounded-[var(--radius-control)] border border-brand-soft-border bg-brand-soft"
                                />
                              ) : null}
                              <span className="relative z-10 flex items-center [&_svg]:size-4">{item.icon}</span>
                              {!collapsed ? <span className="relative z-10 truncate">{item.label}</span> : null}
                            </>
                          );
                          return collapsed ? (
                            <Tooltip content={item.label} side="right">
                              <span className="flex w-full items-center justify-center">{content}</span>
                            </Tooltip>
                          ) : (
                            content
                          );
                        }}
                      </NavLink>
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Links */}
        <div className="space-y-1.5 border-t border-hairline pt-2.5">
          <Link
            to="/admin/design-system"
            className={cn(
              "ds-focus flex items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink no-underline hover:no-underline",
              collapsed && "justify-center px-0",
            )}
          >
            <Palette className="size-4 shrink-0 text-brand" />
            {!collapsed ? <span className="truncate">Design System</span> : null}
          </Link>

          <Link
            to="/"
            className={cn(
              "ds-focus flex items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-subtle/60 px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-subtle no-underline hover:no-underline",
              collapsed && "justify-center px-0",
            )}
          >
            <Vote className="size-4 shrink-0 text-brand" />
            {!collapsed ? <span className="truncate">Open Voter Booth</span> : null}
          </Link>
        </div>
      </motion.aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-hairline bg-card/95 px-5 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="ds-focus inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-card text-ink hover:bg-subtle md:hidden cursor-pointer"
            >
              <Menu className="size-4" />
            </button>
            <span className="text-xs text-ink-muted">Admin</span>
            <span className="text-xs text-border-strong">/</span>
            <span className="text-[13px] font-semibold text-ink">{pageTitle}</span>
            <span className="hidden h-4 w-px bg-hairline sm:inline-block" />
            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-xs font-medium text-ink-secondary">{user?.username}</span>
              {user ? <RoleBadge role={user.role} /> : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <HealthPopover />

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<CommandIcon />}
              rightIcon={<Kbd>Ctrl+K</Kbd>}
              onClick={() => setCommandOpen(true)}
            >
              Jump
            </Button>

            <a href="/api/docs/" target="_blank" rel="noreferrer" className="no-underline hover:no-underline">
              <Button variant="ghost" size="sm" rightIcon={<ExternalLink />}>
                API Docs
              </Button>
            </a>

            <Tooltip content={`Switch to ${resolvedTheme === "dark" ? "Light" : "Dark"} mode`}>
              <Button variant="secondary" size="icon-sm" onClick={toggleTheme} aria-label="Toggle theme">
                {resolvedTheme === "dark" ? <Sun /> : <Moon />}
              </Button>
            </Tooltip>

            <Button
              variant="secondary"
              size="sm"
              loading={loggingOut}
              leftIcon={<LogOut />}
              onClick={() => void handleLogout()}
            >
              Sign Out
            </Button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 p-5">
          <Outlet />
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      <Drawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} title="E-Voting Admin Panel">
        <nav className="space-y-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => !item.superAdminOnly || isSuperAdminOrAbove);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title} className="space-y-1">
                <div className="px-2 text-[11px] font-medium text-ink-muted">{group.title}</div>
                {visibleItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium no-underline hover:no-underline",
                        isActive ? "bg-brand-soft text-brand" : "text-ink-secondary hover:bg-subtle hover:text-ink",
                      )
                    }
                  >
                    <span className="[&_svg]:size-4">{item.icon}</span>
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
      </Drawer>
    </div>
  );
}
