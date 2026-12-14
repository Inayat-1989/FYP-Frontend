import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  changeOwnPin,
  fetchOwnSessions,
  revokeAllOwnSessions,
  revokeSession,
  type AdminSessionInfo,
} from "../../api/accounts";
import { ErrorBanner } from "../../components/StatusBadge";
import { useAdminAuth } from "../../context/AdminAuthContext";

export function AdminSecurityPage() {
  const { user, session: currentSession, refreshProfile } = useAdminAuth();

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<unknown>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  const [sessions, setSessions] = useState<AdminSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<unknown>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionError(null);
    try {
      const res = await fetchOwnSessions({ page: 1, page_size: 25 });
      setSessions(res.results);
    } catch (err) {
      setSessionError(err);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handlePinSubmit(event: FormEvent) {
    event.preventDefault();
    setPinError(null);
    setPinSuccess(null);
    setPinBusy(true);
    try {
      const res = await changeOwnPin({ current_pin: currentPin, new_pin: newPin });
      setPinSuccess(
        `${res.detail}${
          res.revoked_sessions ? ` (${res.revoked_sessions} other active session(s) revoked)` : ""
        }`,
      );
      setCurrentPin("");
      setNewPin("");
      await Promise.all([refreshProfile(), loadSessions()]);
    } catch (err) {
      setPinError(err);
    } finally {
      setPinBusy(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setSessionError(null);
    setSessionNotice(null);
    try {
      const res = await revokeSession(sessionId);
      setSessionNotice(res.detail);
      await loadSessions();
    } catch (err) {
      setSessionError(err);
    }
  }

  async function handleRevokeAllOthers() {
    setSessionError(null);
    setSessionNotice(null);
    try {
      const res = await revokeAllOwnSessions(false);
      setSessionNotice(`${res.detail} (${res.revoked_sessions ?? 0} revoked)`);
      await loadSessions();
    } catch (err) {
      setSessionError(err);
    }
  }

  return (
    <>
      <div>
        <h1 style={{ margin: 0, fontSize: "1.45rem" }}>Account Security: PIN &amp; Active Sessions</h1>
        <p className="card-subtitle">
          Signed in as <strong>{user?.username}</strong> · OTP Delivery Email:{" "}
          <span className="mono">{user?.effective_otp_email}</span>
        </p>
      </div>

      <section className="card" style={{ maxWidth: 560 }}>
        <h2 className="card-title">Rotate Layer-3 Administrative PIN</h2>
        <p className="card-subtitle" style={{ marginBottom: "1rem" }}>
          Changing your PIN immediately revokes all other active sessions while keeping this browser signed in.
        </p>

        <form className="form-grid" onSubmit={handlePinSubmit}>
          <ErrorBanner error={pinError} />
          {pinSuccess ? (
            <div className="alert alert-success" role="status">
              {pinSuccess}
            </div>
          ) : null}

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="sec-current-pin">Current PIN</label>
              <input
                id="sec-current-pin"
                type="password"
                inputMode="numeric"
                minLength={4}
                maxLength={8}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="sec-new-pin">New PIN (4–8 digits)</label>
              <input
                id="sec-new-pin"
                type="password"
                inputMode="numeric"
                minLength={4}
                maxLength={8}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={pinBusy || currentPin.length < 4 || newPin.length < 4}>
              {pinBusy ? "Updating PIN..." : "Update My PIN"}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Your Admin Sessions</h2>
            <p className="card-subtitle">Every 3-layer login session is tracked server-side and revocable.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevokeAllOthers}>
            Sign Out Other Sessions
          </button>
        </div>

        <ErrorBanner error={sessionError} />
        {sessionNotice ? (
          <div className="alert alert-info" role="status" style={{ marginBottom: "0.75rem" }}>
            {sessionNotice}
          </div>
        ) : null}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Issued</th>
                <th>Last Activity</th>
                <th>Expires</th>
                <th>IP Address</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {sessionsLoading ? (
                <tr>
                  <td colSpan={6}>Loading sessions...</td>
                </tr>
              ) : sessions.length === 0 ? (
                <tr>
                  <td colSpan={6}>No sessions found.</td>
                </tr>
              ) : (
                sessions.map((item) => {
                  const isCurrent = currentSession?.id === item.id;
                  return (
                    <tr key={item.id}>
                      <td>
                        {isCurrent ? (
                          <span className="badge badge-primary">Current Session</span>
                        ) : item.is_active_session ? (
                          <span className="badge badge-success">Active</span>
                        ) : (
                          <span className="badge badge-neutral">Revoked / Expired</span>
                        )}
                      </td>
                      <td>{new Date(item.issued_at).toLocaleString()}</td>
                      <td>{new Date(item.last_activity_at).toLocaleString()}</td>
                      <td>{new Date(item.expires_at).toLocaleString()}</td>
                      <td className="mono">{item.ip_address || "—"}</td>
                      <td>
                        {item.is_active_session && !isCurrent ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleRevokeSession(item.id)}
                          >
                            Revoke
                          </button>
                        ) : (
                          <span className="field-hint">{item.revocation_reason || "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
