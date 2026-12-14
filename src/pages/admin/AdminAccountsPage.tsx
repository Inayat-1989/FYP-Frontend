import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createAdminAccount,
  fetchAdmins,
  resetAdminPin,
  revokeAdminSessions,
  unlockAdminAccount,
  updateAdminAccount,
  type AdminRole,
  type AdminUser,
} from "../../api/accounts";
import type { PaginatedResponse } from "../../api/client";
import { ErrorBanner, RoleBadge } from "../../components/StatusBadge";
import { useAdminAuth } from "../../context/AdminAuthContext";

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
  const [notice, setNotice] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("ELECTION_MANAGER");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [creating, setCreating] = useState(false);

  const [pinTarget, setPinTarget] = useState<AdminUser | null>(null);
  const [resetPinValue, setResetPinValue] = useState("");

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
    if (!currentUser) {
      return false;
    }
    if (currentUser.role === "CREATOR_SUPERUSER") {
      return true;
    }
    if (currentUser.role === "SUPER_ADMIN") {
      return target.role === "ELECTION_MANAGER" || target.role === "VIEWER";
    }
    return false;
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createAdminAccount({
        username: username.trim(),
        email: email.trim(),
        otp_email: otpEmail.trim(),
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
      setNotice(`Created ${created.role} account '${created.username}'.`);
      await loadAdmins();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(target: AdminUser) {
    setError(null);
    setNotice(null);
    try {
      const updated = await updateAdminAccount(target.id, { is_active: !target.is_active });
      setNotice(`Account '${updated.username}' is now ${updated.is_active ? "active" : "deactivated"}.`);
      await loadAdmins();
    } catch (err) {
      setError(err);
    }
  }

  async function handleUnlock(target: AdminUser) {
    setError(null);
    setNotice(null);
    try {
      const res = await unlockAdminAccount(target.id);
      setNotice(res.detail);
      await loadAdmins();
    } catch (err) {
      setError(err);
    }
  }

  async function handleRevokeSessions(target: AdminUser) {
    setError(null);
    setNotice(null);
    try {
      const res = await revokeAdminSessions(target.id);
      setNotice(`${res.detail} (${res.revoked_sessions ?? 0} revoked)`);
    } catch (err) {
      setError(err);
    }
  }

  async function handleResetPinSubmit(event: FormEvent) {
    event.preventDefault();
    if (!pinTarget) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const res = await resetAdminPin(pinTarget.id, { new_pin: resetPinValue, revoke_sessions: true });
      setNotice(`${res.detail} (${res.revoked_sessions ?? 0} session(s) revoked)`);
      setPinTarget(null);
      setResetPinValue("");
      await loadAdmins();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <div className="card-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.45rem" }}>4-Tier Administrative Accounts (RBAC)</h1>
          <p className="card-subtitle">
            Accounts are never deleted (audit-trail immutability); deactivate or revoke sessions instead.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
          + Create Admin Account
        </button>
      </div>

      <ErrorBanner error={error} />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}

      <section className="card">
        <div className="toolbar">
          <div className="toolbar-group">
            <input
              type="search"
              placeholder="Search username or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ padding: "0.45rem 0.7rem", border: "1px solid #cbd5e1", borderRadius: 6, minWidth: 220 }}
            />
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              style={{ padding: "0.45rem 0.7rem", border: "1px solid #cbd5e1", borderRadius: 6 }}
            >
              <option value="">All Roles</option>
              <option value="CREATOR_SUPERUSER">CREATOR_SUPERUSER</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              <option value="ELECTION_MANAGER">ELECTION_MANAGER</option>
              <option value="VIEWER">VIEWER</option>
            </select>
          </div>
          <div className="toolbar-group">
            <label htmlFor="adm-page-size" style={{ fontSize: "0.82rem", color: "#475569" }}>
              Rows:
            </label>
            <select
              id="adm-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              style={{ padding: "0.35rem 0.5rem", border: "1px solid #cbd5e1", borderRadius: 6 }}
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Admin</th>
                <th>Role</th>
                <th>OTP Email</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>Loading administrative accounts...</td>
                </tr>
              ) : !data || data.results.length === 0 ? (
                <tr>
                  <td colSpan={5}>No administrative accounts found.</td>
                </tr>
              ) : (
                data.results.map((item) => {
                  const manageable = canManageTarget(item);
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.username}</strong>
                        <div className="field-hint">{item.email}</div>
                      </td>
                      <td>
                        <RoleBadge role={item.role} />
                      </td>
                      <td className="mono">{item.effective_otp_email}</td>
                      <td>
                        <div className="toolbar-group">
                          <span className={`badge ${item.is_active ? "badge-success" : "badge-neutral"}`}>
                            {item.is_active ? "Active" : "Inactive"}
                          </span>
                          {item.is_locked_out ? <span className="badge badge-danger">Locked</span> : null}
                        </div>
                      </td>
                      <td>
                        {manageable ? (
                          <div className="toolbar-group">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setPinTarget(item);
                                setResetPinValue("");
                              }}
                            >
                              Reset PIN
                            </button>
                            {item.is_locked_out ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleUnlock(item)}
                              >
                                Unlock
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleRevokeSessions(item)}
                            >
                              Revoke Sessions
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${item.is_active ? "btn-danger" : "btn-primary"}`}
                              onClick={() => handleToggleActive(item)}
                            >
                              {item.is_active ? "Deactivate" : "Activate"}
                            </button>
                          </div>
                        ) : (
                          <span className="field-hint">Higher/peer privilege tier</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {data ? (
          <div className="pagination-bar">
            <span>
              Page {data.current_page} of {Math.max(1, data.total_pages)} ({data.count} total)
            </span>
            <div className="toolbar-group">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!data.previous}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!data.next}
                onClick={() => setPage((p) => p + 1)}
              >
                Next →
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {showCreate ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Create Admin Account">
          <div className="modal-panel">
            <div className="card-header">
              <h2 className="card-title">Create Administrative Account</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>
                ✕
              </button>
            </div>
            <form className="form-grid" onSubmit={handleCreateSubmit}>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="new-adm-user">Username</label>
                  <input
                    id="new-adm-user"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-adm-role">Role</label>
                  <select id="new-adm-role" value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>
                    {creatableRoles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="new-adm-email">Primary Email</label>
                  <input
                    id="new-adm-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-adm-otp">OTP Email (Optional)</label>
                  <input
                    id="new-adm-otp"
                    type="email"
                    placeholder="Defaults to primary email"
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="new-adm-pass">Initial Password (10+ chars)</label>
                  <input
                    id="new-adm-pass"
                    type="password"
                    minLength={10}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-adm-pin">Initial PIN (4–8 digits)</label>
                  <input
                    id="new-adm-pin"
                    type="password"
                    inputMode="numeric"
                    minLength={4}
                    maxLength={8}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {pinTarget ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Reset Admin PIN">
          <div className="modal-panel" style={{ maxWidth: 420 }}>
            <div className="card-header">
              <h2 className="card-title">Reset PIN for {pinTarget.username}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPinTarget(null)}>
                ✕
              </button>
            </div>
            <form className="form-grid" onSubmit={handleResetPinSubmit}>
              <div className="field">
                <label htmlFor="reset-pin-input">New Layer-3 PIN (4–8 digits)</label>
                <input
                  id="reset-pin-input"
                  type="password"
                  inputMode="numeric"
                  minLength={4}
                  maxLength={8}
                  value={resetPinValue}
                  onChange={(e) => setResetPinValue(e.target.value.replace(/\D/g, ""))}
                  required
                />
                <span className="field-hint">All active sessions for this admin will be revoked immediately.</span>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPinTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={resetPinValue.length < 4}>
                  Reset PIN
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
