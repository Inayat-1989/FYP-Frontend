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
import { ErrorBanner, RoleBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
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
  const [createValidationError, setCreateValidationError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [pinTarget, setPinTarget] = useState<AdminUser | null>(null);
  const [resetPinValue, setResetPinValue] = useState("");
  const [resetPinError, setResetPinError] = useState<string | null>(null);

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
    setCreateValidationError(null);
    const cleanUser = sanitizeUsername(username);
    if (cleanUser.length < 3) {
      setCreateValidationError("Username must be 3–40 characters (letters, numbers, ., _, -).");
      return;
    }
    if (!isValidEmail(email)) {
      setCreateValidationError("Please enter a valid primary email address.");
      return;
    }
    if (otpEmail.trim() && !isValidEmail(otpEmail)) {
      setCreateValidationError("Please enter a valid OTP email address or leave it blank.");
      return;
    }
    if (password.length < 10) {
      setCreateValidationError("Initial password must be at least 10 characters.");
      return;
    }
    if (pin.length < 4 || pin.length > 8) {
      setCreateValidationError("Initial PIN must be 4 to 8 digits.");
      return;
    }

    setCreating(true);
    setError(null);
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
      setCreateValidationError(null);
      toast.success(`Created ${created.role} account '${created.username}'.`);
      await loadAdmins();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(target: AdminUser) {
    setError(null);
    try {
      const updated = await updateAdminAccount(target.id, { is_active: !target.is_active });
      toast.success(`Account '${updated.username}' is now ${updated.is_active ? "active" : "inactive"}.`);
      await loadAdmins();
    } catch (err) {
      setError(err);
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

  async function handleRevokeSessions(target: AdminUser) {
    setError(null);
    try {
      const res = await revokeAdminSessions(target.id);
      toast.success(`${res.detail} (${res.revoked_sessions ?? 0} revoked)`);
    } catch (err) {
      setError(err);
    }
  }

  async function handleResetPinSubmit(event: FormEvent) {
    event.preventDefault();
    if (!pinTarget) return;
    setResetPinError(null);
    if (resetPinValue.length < 4 || resetPinValue.length > 8) {
      setResetPinError("New PIN must be 4 to 8 digits.");
      return;
    }
    setError(null);
    try {
      const res = await resetAdminPin(pinTarget.id, { new_pin: resetPinValue, revoke_sessions: true });
      toast.success(`${res.detail} (${res.revoked_sessions ?? 0} session(s) revoked)`);
      setPinTarget(null);
      setResetPinValue("");
      setResetPinError(null);
      await loadAdmins();
    } catch (err) {
      setError(err);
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
                      <tr key={item.id} className="hover:bg-subtle/40">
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
                        <td className="px-4 py-3">
                          {manageable ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<KeyRound />}
                                onClick={() => {
                                  setPinTarget(item);
                                  setResetPinValue("");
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
                                onClick={() => void handleRevokeSessions(item)}
                              >
                                Revoke
                              </Button>
                              <Button
                                variant={item.is_active ? "danger-outline" : "primary"}
                                size="sm"
                                onClick={() => void handleToggleActive(item)}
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
          if (!open) setCreateValidationError(null);
        }}
        title="Create Admin Account"
        description="Assign role, initial password, and security PIN."
      >
        <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-4" noValidate>
          {createValidationError ? (
            <div role="alert" className="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
              {createValidationError}
            </div>
          ) : null}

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
                  setCreateValidationError(null);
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
                  setCreateValidationError(null);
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
                  setCreateValidationError(null);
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
                  setCreateValidationError(null);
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
                  setCreateValidationError(null);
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
          {resetPinError ? (
            <div role="alert" className="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
              {resetPinError}
            </div>
          ) : null}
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
            <Button type="submit" variant="primary" size="md" disabled={resetPinValue.length < 4}>
              Reset PIN
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
