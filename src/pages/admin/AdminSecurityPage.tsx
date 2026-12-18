import { KeyRound, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  changeOwnPin,
  fetchOwnSessions,
  revokeAllOwnSessions,
  revokeSession,
  type AdminSessionInfo,
} from "@/api/accounts";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { sanitizePinDigits } from "@/lib/validators";

export function AdminSecurityPage() {
  const { user, session: currentSession, refreshProfile } = useAdminAuth();

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<unknown>(null);

  const [sessions, setSessions] = useState<AdminSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<unknown>(null);

  // Themed Confirm Dialogs (F2-85) & Row Detail Inspector (F2-88)
  const [confirmSessionAction, setConfirmSessionAction] = useState<
    | { kind: "revoke_one"; session: AdminSessionInfo }
    | { kind: "revoke_others" }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<unknown>(null);
  const [inspectSession, setInspectSession] = useState<AdminSessionInfo | null>(null);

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
    if (currentPin.length < 4 || newPin.length < 4) {
      setPinError(new Error("PIN must be 4 to 8 numeric digits."));
      return;
    }
    if (currentPin === newPin) {
      setPinError(new Error("New PIN must be different from your current PIN."));
      return;
    }
    setPinBusy(true);
    try {
      const res = await changeOwnPin({ current_pin: currentPin, new_pin: newPin });
      toast.success(
        `${res.detail}${res.revoked_sessions ? ` (${res.revoked_sessions} other session(s) signed out)` : ""}`,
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

  async function executeConfirmedSessionAction() {
    if (!confirmSessionAction) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (confirmSessionAction.kind === "revoke_one") {
        const res = await revokeSession(confirmSessionAction.session.id);
        toast.success(res.detail);
        if (inspectSession?.id === confirmSessionAction.session.id) {
          setInspectSession(null);
        }
      } else {
        const res = await revokeAllOwnSessions(false);
        toast.success(`${res.detail} (${res.revoked_sessions ?? 0} revoked)`);
      }
      setConfirmSessionAction(null);
      await loadSessions();
    } catch (err) {
      setConfirmError(err);
    } finally {
      setConfirmBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-ink">PIN &amp; Sessions</h1>
        <p className="text-xs text-ink-muted">
          Signed in as <strong className="text-ink">{user?.username}</strong> · OTP Email:{" "}
          <span className="text-ink-secondary">{user?.effective_otp_email}</span>
        </p>
      </div>

      {/* Rotate PIN Card */}
      <Card className="max-w-xl">
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-brand" />
              <span>Change Security PIN</span>
            </CardTitle>
            <CardDescription>
              Updating your PIN signs out all other active sessions while keeping this browser signed in.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handlePinSubmit(e)} className="space-y-4">
            <ErrorBanner error={pinError} />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="sec-current-pin" className="block text-xs font-medium text-ink-secondary">
                  Current PIN
                </label>
                <input
                  id="sec-current-pin"
                  type="password"
                  inputMode="numeric"
                  minLength={4}
                  maxLength={8}
                  value={currentPin}
                  onChange={(e) => {
                    setCurrentPin(sanitizePinDigits(e.target.value));
                    setPinError(null);
                  }}
                  required
                  className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-sm tabular-nums text-ink focus:border-brand"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="sec-new-pin" className="block text-xs font-medium text-ink-secondary">
                  New PIN (4–8 digits)
                </label>
                <input
                  id="sec-new-pin"
                  type="password"
                  inputMode="numeric"
                  minLength={4}
                  maxLength={8}
                  value={newPin}
                  onChange={(e) => {
                    setNewPin(sanitizePinDigits(e.target.value));
                    setPinError(null);
                  }}
                  required
                  className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-sm tabular-nums text-ink focus:border-brand"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={pinBusy}
                disabled={currentPin.length < 4 || newPin.length < 4}
              >
                Update PIN
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Active Sessions Card */}
      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Active Sessions</CardTitle>
              <CardDescription>Server-tracked sessions that can be revoked immediately.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw />}
                loading={sessionsLoading}
                onClick={() => void loadSessions()}
              >
                Refresh
              </Button>
              <Button
                variant="danger-outline"
                size="sm"
                leftIcon={<LogOut />}
                onClick={() => {
                  setConfirmError(null);
                  setConfirmSessionAction({ kind: "revoke_others" });
                }}
              >
                Sign Out Other Sessions
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="px-5 pt-2">
            <ErrorBanner error={sessionError} />
          </div>

          {sessionsLoading ? (
            <div className="p-6 text-center text-xs text-ink-muted">Loading sessions...</div>
          ) : sessions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldCheck />}
                title="No sessions found"
                description="Active administrative login sessions will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Issued</th>
                    <th className="px-4 py-2.5">Last Activity</th>
                    <th className="px-4 py-2.5">Expires</th>
                    <th className="px-4 py-2.5">IP Address</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {sessions.map((item) => {
                    const isCurrent = currentSession?.id === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setInspectSession(item)}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isCurrent ? (
                            <Badge tone="brand" dot>
                              Current Session
                            </Badge>
                          ) : item.is_active_session ? (
                            <Badge tone="emerald">Active</Badge>
                          ) : (
                            <Badge tone="neutral">Revoked / Expired</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                          {new Date(item.issued_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                          {new Date(item.last_activity_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink-secondary tabular-nums">
                          {new Date(item.expires_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink-muted tabular-nums">
                          {item.ip_address || "—"}
                        </td>
                        <td
                          className="px-4 py-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.is_active_session && !isCurrent ? (
                            <Button
                              variant="danger-outline"
                              size="sm"
                              onClick={() => {
                                setConfirmError(null);
                                setConfirmSessionAction({ kind: "revoke_one", session: item });
                              }}
                            >
                              Revoke
                            </Button>
                          ) : (
                            <span className="text-[11px] text-ink-muted">{item.revocation_reason || "—"}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Themed Confirm Dialog: Revoke Sessions (F2-85) */}
      <ConfirmDialog
        open={Boolean(confirmSessionAction)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmSessionAction(null);
            setConfirmError(null);
          }
        }}
        title={
          confirmSessionAction?.kind === "revoke_others"
            ? "Sign Out All Other Sessions"
            : "Revoke Administrative Session"
        }
        description={
          confirmSessionAction?.kind === "revoke_others"
            ? "Revokes all other active sessions on your account while keeping this browser signed in."
            : "Immediately terminates the selected administrative session."
        }
        confirmLabel={confirmSessionAction?.kind === "revoke_others" ? "Sign Out Others" : "Revoke Session"}
        tone="danger"
        loading={confirmBusy}
        error={confirmError}
        onConfirm={executeConfirmedSessionAction}
      />

      {/* Row-Click Session Detail Inspector Drawer (F2-88) */}
      <DetailInspectorDrawer
        open={Boolean(inspectSession)}
        onOpenChange={(open) => !open && setInspectSession(null)}
        title="Administrative Session Details"
        description="Server-tracked session timestamps, origin, and revocation metadata."
        badges={
          inspectSession ? (
            currentSession?.id === inspectSession.id ? (
              <Badge tone="brand" dot>
                Current Session
              </Badge>
            ) : inspectSession.is_active_session ? (
              <Badge tone="emerald">Active</Badge>
            ) : (
              <Badge tone="neutral">Revoked / Expired</Badge>
            )
          ) : null
        }
        sections={
          inspectSession
            ? [
                {
                  title: "Session Metadata",
                  fields: [
                    { label: "Session ID", value: inspectSession.id, copyValue: inspectSession.id, tabular: true, fullWidth: true },
                    { label: "Issued At", value: formatInspectorDate(inspectSession.issued_at), tabular: true },
                    { label: "Last Activity", value: formatInspectorDate(inspectSession.last_activity_at), tabular: true },
                    { label: "Expires At", value: formatInspectorDate(inspectSession.expires_at), tabular: true },
                    { label: "IP Address", value: inspectSession.ip_address || "—", tabular: true },
                    { label: "Revocation Reason", value: inspectSession.revocation_reason || "None", fullWidth: true },
                  ],
                },
              ]
            : []
        }
        footer={
          inspectSession && inspectSession.is_active_session && currentSession?.id !== inspectSession.id ? (
            <Button
              variant="danger-outline"
              size="sm"
              onClick={() => {
                setConfirmError(null);
                setConfirmSessionAction({ kind: "revoke_one", session: inspectSession });
              }}
            >
              Revoke Session
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
