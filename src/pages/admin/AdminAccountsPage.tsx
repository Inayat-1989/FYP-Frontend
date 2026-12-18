import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldOff,
  Unlock,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  createAdminAccount,
  fetchAdmins,
  resetAdminPin,
  revokeAdminSessions,
  unlockAdminAccount,
  updateAdminAccount,
  type AdminRole,
  type AdminUser,
} from "@/api/accounts";
import type { PaginatedResponse } from "@/api/client";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { ErrorBanner, RoleBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { isValidEmail, sanitizePinDigits, sanitizeUsername } from "@/lib/validators";

export function AdminAccountsPage() {
  const { user: currentUser, isCreator } = useAdminAuth();
  const creatableRoles: AdminRole[] = isCreator
    ? ["CREATOR_SUPERUSER", "SUPER_ADMIN", "ELECTION_MANAGER", "VIEWER"]
    : ["ELECTION_MANAGER", "VIEWER"];

  const [data, setData] = useState<PaginatedResponse<AdminUser> | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("ELECTION_MANAGER");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [createDrawerError, setCreateDrawerError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);

  const [pinTarget, setPinTarget] = useState<AdminUser | null>(null);
  const [resetPinValue, setResetPinValue] = useState("");
  const [resetPinError, setResetPinError] = useState<unknown>(null);
  const [resettingPin, setResettingPin] = useState(false);

  // Themed Confirm Dialogs (F2-85)
  const [confirmAction, setConfirmAction] = useState<
    | { kind: "revoke_sessions"; target: AdminUser }
    | { kind: "toggle_active"; target: AdminUser }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<unknown>(null);

  // Row-click Side Detail Inspector (F2-88)
  const [inspectAdmin, setInspectAdmin] = useState<AdminUser | null>(null);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdmins({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        role: roleFilter || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, roleFilter]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  function canManageTarget(target: AdminUser): boolean {
    if (!currentUser) return false;
    if (currentUser.role === "CREATOR_SUPERUSER") return true;
    if (currentUser.role === "SUPER_ADMIN") {
      return target.role === "ELECTION_MANAGER" || target.role === "VIEWER";
    }
    return false;
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setCreateDrawerError(null);
    const cleanUser = sanitizeUsername(username);
    if (cleanUser.length < 3) {
      setCreateDrawerError(new Error("Username must be 3–40 characters (letters, numbers, ., _, -)."));
      return;
    }
    if (!isValidEmail(email)) {
      setCreateDrawerError(new Error("Please enter a valid primary email address."));
      return;
    }
    if (otpEmail.trim() && !isValidEmail(otpEmail)) {
      setCreateDrawerError(new Error("Please enter a valid OTP email address or leave it blank."));
      return;
    }
    if (password.length < 10) {
      setCreateDrawerError(new Error("Initial password must be at least 10 characters."));
      return;
    }
    if (pin.length < 4 || pin.length > 8) {
      setCreateDrawerError(new Error("Initial PIN must be 4 to 8 digits."));
      return;
    }

    setCreating(true);
    try {
      const created = await createAdminAccount({
        username: cleanUser,
        email: email.trim().toLowerCase(),
        otp_email: otpEmail.trim().toLowerCase(),
        role,
        password,
        pin,
      });
      setShowCreate(false);
      setUsername("");
      setEmail("");
      setOtpEmail("");
      setPassword("");
      setPin("");
      setCreateDrawerError(null);
      toast.success(`Created ${created.role} account '${created.username}'.`);
      await loadAdmins();
    } catch (err) {
      setCreateDrawerError(err);
    } finally {
      setCreating(false);
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (confirmAction.kind === "toggle_active") {
        const updated = await updateAdminAccount(confirmAction.target.id, {
          is_active: !confirmAction.target.is_active,
        });
        toast.success(`Account '${updated.username}' is now ${updated.is_active ? "active" : "inactive"}.`);
        if (inspectAdmin?.id === updated.id) setInspectAdmin(updated);
        setConfirmAction(null);
        await loadAdmins();
      } else {
        const res = await revokeAdminSessions(confirmAction.target.id);
        toast.success(`${res.detail} (${res.revoked_sessions ?? 0} revoked)`);
        setConfirmAction(null);
      }
    } catch (err) {
      setConfirmError(err);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleUnlock(target: AdminUser) {
    setError(null);
    try {
      const res = await unlockAdminAccount(target.id);
      toast.success(res.detail);
      await loadAdmins();
    } catch (err) {
      setError(err);
    }
  }

  async function handleResetPinSubmit(event: FormEvent) {
    event.preventDefault();
    if (!pinTarget) return;
    setResetPinError(null);
    if (resetPinValue.length < 4 || resetPinValue.length > 8) {
      setResetPinError(new Error("New PIN must be 4 to 8 digits."));
      return;
    }
    setResettingPin(true);
    try {
      const res = await resetAdminPin(pinTarget.id, { new_pin: resetPinValue, revoke_sessions: true });
      toast.success(`${res.detail} (${res.revoked_sessions ?? 0} session(s) revoked)`);
      setPinTarget(null);
      setResetPinValue("");
      setResetPinError(null);
      await loadAdmins();
    } catch (err) {
      setResetPinError(err);
    } finally {
      setResettingPin(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Admin Accounts</h1>
          <p className="text-xs text-ink-muted">
            Manage role-based administrative accounts, PIN resets, lockouts, and active sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} loading={loading} onClick={() => void loadAdmins()}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" leftIcon={<Plus />} onClick={() => setShowCreate(true)}>
            Create Admin
          </Button>
        </div>
      </div>

      <ErrorBanner error={error} />

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Account Directory</CardTitle>
              <CardDescription>{data ? `${data.count} account(s)` : "Loading..."}</CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  placeholder="Search username or email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="ds-focus h-8 w-52 max-w-full rounded-[var(--radius-control)] border border-hairline bg-card pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>

              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="ds-focus h-8 rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 text-xs text-ink"
              >
                <option value="">All Roles</option>
                <option value="CREATOR_SUPERUSER">CREATOR_SUPERUSER</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="ELECTION_MANAGER">ELECTION_MANAGER</option>
                <option value="VIEWER">VIEWER</option>
              </select>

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
            <div className="p-6 text-center text-xs text-ink-muted">Loading administrative accounts...</div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Users />}
                title="No administrative accounts found"
                description="Create a new admin account or adjust your search and role filters."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">Admin</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">OTP Email</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {data.results.map((item) => {
                    const manageable = canManageTarget(item);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setInspectAdmin(item)}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{item.username}</div>
                          <div className="text-[11px] text-ink-muted">{item.email}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <RoleBadge role={item.role} />
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">{item.effective_otp_email}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={item.is_active ? "emerald" : "neutral"}>
                              {item.is_active ? "Active" : "Inactive"}
                            </Badge>
                            {item.is_locked_out ? <Badge tone="crimson">Locked</Badge> : null}
                          </div>
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          {manageable ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<KeyRound />}
                                onClick={() => {
                                  setPinTarget(item);
                                  setResetPinValue("");
                                  setResetPinError(null);
                                }}
                              >
                                Reset PIN
                              </Button>
                              {item.is_locked_out ? (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  leftIcon={<Unlock />}
                                  onClick={() => void handleUnlock(item)}
                                >
                                  Unlock
                                </Button>
                              ) : null}
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<ShieldOff />}
                                onClick={() => {
                                  setConfirmError(null);
                                  setConfirmAction({ kind: "revoke_sessions", target: item });
                                }}
                              >
                                Revoke
                              </Button>
                              <Button
                                variant={item.is_active ? "danger-outline" : "primary"}
                                size="sm"
                                onClick={() => {
                                  setConfirmError(null);
                                  setConfirmAction({ kind: "toggle_active", target: item });
                                }}
                              >
                                {item.is_active ? "Deactivate" : "Activate"}
                              </Button>
                            </div>
                          ) : (
                            <div className="text-right text-[11px] text-ink-muted">Protected tier</div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {data ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle/40 px-4 py-2.5 text-xs text-ink-secondary">
              <span className="tabular-nums">
                Page <strong className="text-ink">{data.current_page}</strong> of{" "}
                <strong className="text-ink">{Math.max(1, data.total_pages)}</strong> ({data.count} total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<ChevronLeft />}
                  disabled={!data.previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={<ChevronRight />}
                  disabled={!data.next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Create Admin Drawer */}
      <Drawer
        open={showCreate}
        onOpenChange={(open) => {
          setShowCreate(open);
          if (!open) setCreateDrawerError(null);
        }}
        title="Create Admin Account"
        description="Assign role, initial password, and security PIN."
      >
        <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-4" noValidate>
          <ErrorBanner error={createDrawerError} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="new-adm-user" className="block text-xs font-medium text-ink-secondary">
                Username (3–40 chars) *
              </label>
              <input
                id="new-adm-user"
                type="text"
                minLength={3}
                maxLength={40}
                placeholder="e.g. election_mgr"
                value={username}
                onChange={(e) => {
                  setUsername(sanitizeUsername(e.target.value));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="new-adm-role" className="block text-xs font-medium text-ink-secondary">
                Role *
              </label>
              <select
                id="new-adm-role"
                value={role}
                onChange={(e) => setRole(e.target.value as AdminRole)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                {creatableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="new-adm-email" className="block text-xs font-medium text-ink-secondary">
                Primary Email *
              </label>
              <input
                id="new-adm-email"
                type="email"
                maxLength={120}
                placeholder="user@domain.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value.trim().slice(0, 120));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="new-adm-otp" className="block text-xs font-medium text-ink-secondary">
                OTP Email (Optional)
              </label>
              <input
                id="new-adm-otp"
                type="email"
                maxLength={120}
                placeholder="Defaults to primary email"
                value={otpEmail}
                onChange={(e) => {
                  setOtpEmail(e.target.value.trim().slice(0, 120));
                  setCreateDrawerError(null);
                }}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="new-adm-pass" className="block text-xs font-medium text-ink-secondary">
                Initial Password (10+ chars) *
              </label>
              <input
                id="new-adm-pass"
                type="password"
                minLength={10}
                maxLength={128}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value.slice(0, 128));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="new-adm-pin" className="block text-xs font-medium text-ink-secondary">
                  Initial PIN (4–8 digits) *
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">{pin.length} / 8</span>
              </div>
              <input
                id="new-adm-pin"
                type="password"
                inputMode="numeric"
                minLength={4}
                maxLength={8}
                value={pin}
                onChange={(e) => {
                  setPin(sanitizePinDigits(e.target.value));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs tabular-nums text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={creating}
              disabled={username.length < 3 || !isValidEmail(email) || password.length < 10 || pin.length < 4}
            >
              Create Account
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Reset PIN Drawer */}
      <Drawer
        open={Boolean(pinTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPinTarget(null);
            setResetPinError(null);
          }
        }}
        title={pinTarget ? `Reset PIN — ${pinTarget.username}` : "Reset PIN"}
        description="All active sessions for this admin will be revoked immediately."
      >
        <form onSubmit={(e) => void handleResetPinSubmit(e)} className="space-y-4" noValidate>
          <ErrorBanner error={resetPinError} />
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="reset-pin-input" className="block text-xs font-medium text-ink-secondary">
                New Security PIN (4–8 digits) *
              </label>
              <span className="text-[11px] text-ink-muted tabular-nums">{resetPinValue.length} / 8</span>
            </div>
            <input
              id="reset-pin-input"
              type="password"
              inputMode="numeric"
              minLength={4}
              maxLength={8}
              value={resetPinValue}
              onChange={(e) => {
                setResetPinValue(sanitizePinDigits(e.target.value));
                setResetPinError(null);
              }}
              required
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-sm tabular-nums text-ink focus:border-brand"
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setPinTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={resettingPin} disabled={resetPinValue.length < 4}>
              Reset PIN
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Themed Confirm Dialog: Revoke Sessions / Deactivate Admin (F2-85) */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setConfirmError(null);
          }
        }}
        title={
          confirmAction?.kind === "revoke_sessions"
            ? `Revoke All Sessions — ${confirmAction.target.username}`
            : confirmAction?.kind === "toggle_active"
              ? `${confirmAction.target.is_active ? "Deactivate" : "Activate"} Admin — ${confirmAction.target.username}`
              : "Confirm Action"
        }
        description={
          confirmAction?.kind === "revoke_sessions"
            ? "Immediately terminates every active login session for this admin."
            : confirmAction?.kind === "toggle_active" && confirmAction.target.is_active
              ? "Deactivating prevents this admin from logging in and revokes active sessions."
              : "Re-enables login access for this administrative account."
        }
        confirmLabel={
          confirmAction?.kind === "revoke_sessions"
            ? "Revoke Sessions"
            : confirmAction?.kind === "toggle_active" && confirmAction.target.is_active
              ? "Deactivate Account"
              : "Activate Account"
        }
        tone={
          confirmAction?.kind === "revoke_sessions" ||
          (confirmAction?.kind === "toggle_active" && confirmAction.target.is_active)
            ? "danger"
            : "brand"
        }
        loading={confirmBusy}
        error={confirmError}
        onConfirm={executeConfirmedAction}
      />

      {/* Row-Click Side Detail Inspector Drawer (F2-88) */}
      <DetailInspectorDrawer
        open={Boolean(inspectAdmin)}
        onOpenChange={(open) => !open && setInspectAdmin(null)}
        title={inspectAdmin ? inspectAdmin.username : "Admin Details"}
        description="Administrative account role, security policy, and lifecycle details."
        badges={
          inspectAdmin ? (
            <>
              <RoleBadge role={inspectAdmin.role} />
              <Badge tone={inspectAdmin.is_active ? "emerald" : "neutral"}>
                {inspectAdmin.is_active ? "Active" : "Inactive"}
              </Badge>
              {inspectAdmin.is_locked_out ? <Badge tone="crimson">Locked Out</Badge> : null}
            </>
          ) : null
        }
        sections={
          inspectAdmin
            ? [
                {
                  title: "Account Identity",
                  fields: [
                    { label: "Username", value: inspectAdmin.username, copyValue: inspectAdmin.username },
                    { label: "Role Tier", value: inspectAdmin.role },
                    { label: "Primary Email", value: inspectAdmin.email, copyValue: inspectAdmin.email },
                    { label: "Effective OTP Email", value: inspectAdmin.effective_otp_email, copyValue: inspectAdmin.effective_otp_email },
                    { label: "Account ID", value: inspectAdmin.id, copyValue: inspectAdmin.id, tabular: true, fullWidth: true },
                  ],
                },
                {
                  title: "Security & Audit",
                  fields: [
                    { label: "PIN Configured", value: inspectAdmin.has_pin_configured ? "Yes" : "No" },
                    { label: "Locked Out", value: inspectAdmin.is_locked_out ? "Yes" : "No" },
                    { label: "Created At", value: formatInspectorDate(inspectAdmin.created_at), tabular: true },
                    { label: "Updated At", value: formatInspectorDate(inspectAdmin.updated_at), tabular: true },
                  ],
                },
              ]
            : []
        }
        footer={
          inspectAdmin && canManageTarget(inspectAdmin) ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<KeyRound />}
                onClick={() => {
                  setPinTarget(inspectAdmin);
                  setResetPinValue("");
                  setResetPinError(null);
                }}
              >
                Reset PIN
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ShieldOff />}
                onClick={() => {
                  setConfirmError(null);
                  setConfirmAction({ kind: "revoke_sessions", target: inspectAdmin });
                }}
              >
                Revoke Sessions
              </Button>
              <Button
                variant={inspectAdmin.is_active ? "danger-outline" : "primary"}
                size="sm"
                onClick={() => {
                  setConfirmError(null);
                  setConfirmAction({ kind: "toggle_active", target: inspectAdmin });
                }}
              >
                {inspectAdmin.is_active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          ) : null
        }
      />
    </div>
  );
}
