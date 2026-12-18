import {
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Vote,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { performWebAuthnRegistration } from "@/accessibility/webauthn";
import type { PaginatedResponse } from "@/api/client";
import {
  createCitizen,
  fetchBiometricCredentials,
  fetchBlockCodes,
  fetchBlockSerialAssignments,
  fetchCitizens,
  fetchElectionVoters,
  fetchVotersSummary,
  requestBiometricRegisterOptions,
  revokeBiometricCredential,
  updateCitizen,
  verifyBiometricRegister,
  type BiometricCredentialRecord,
  type BlockCodeRecord,
  type BlockSerialAssignmentRecord,
  type ElectionVoterRecord,
  type NadraCitizenRecord,
  type PreferredLanguage,
  type VotersSummary,
} from "@/api/voters";
import { DetailInspectorDrawer, formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  formatCnicMasked,
  PAKISTAN_PROVINCES,
  sanitizeCnicDigits,
  sanitizeEnglishName,
  sanitizeLocationName,
  sanitizePositiveIntString,
  sanitizeUrduText,
} from "@/lib/validators";

type ActiveTab = "citizens" | "credentials" | "voters" | "serials";

type InspectVoterEntity =
  | { kind: "citizen"; record: NadraCitizenRecord }
  | { kind: "credential"; record: BiometricCredentialRecord }
  | { kind: "voter"; record: ElectionVoterRecord }
  | { kind: "serial"; record: BlockSerialAssignmentRecord };

export function AdminVotersPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>("citizens");
  const [summary, setSummary] = useState<VotersSummary | null>(null);
  const [citizens, setCitizens] = useState<PaginatedResponse<NadraCitizenRecord> | null>(null);
  const [credentials, setCredentials] = useState<PaginatedResponse<BiometricCredentialRecord> | null>(null);
  const [voters, setVoters] = useState<PaginatedResponse<ElectionVoterRecord> | null>(null);
  const [blockSerials, setBlockSerials] = useState<PaginatedResponse<BlockSerialAssignmentRecord> | null>(null);
  const [blockCodes, setBlockCodes] = useState<BlockCodeRecord[]>([]);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [cnicDigits, setCnicDigits] = useState("");
  const [fullName, setFullName] = useState("");
  const [fullNameUr, setFullNameUr] = useState("");
  const [province, setProvince] = useState<string>("Punjab");
  const [city, setCity] = useState("Lahore");
  const [district, setDistrict] = useState("Lahore");
  const [blockCodeId, setBlockCodeId] = useState("");
  const [serialNumberStr, setSerialNumberStr] = useState("1");
  const [isDisabled, setIsDisabled] = useState(true);
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>("ur");
  const [createDrawerError, setCreateDrawerError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);

  const [enrollTarget, setEnrollTarget] = useState<NadraCitizenRecord | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("Laptop Windows Hello Fingerprint");
  const [enrolling, setEnrolling] = useState(false);
  const [enrollDrawerError, setEnrollDrawerError] = useState<unknown>(null);

  // Themed Confirm Dialogs (F2-85)
  const [deceasedTarget, setDeceasedTarget] = useState<NadraCitizenRecord | null>(null);
  const [revokeCredTarget, setRevokeCredTarget] = useState<BiometricCredentialRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<unknown>(null);

  // Row-click Side Detail Inspector (F2-88)
  const [inspectItem, setInspectItem] = useState<InspectVoterEntity | null>(null);

  const loadSummaryAndBlocks = useCallback(async () => {
    try {
      const [sumRes, blocksRes] = await Promise.all([
        fetchVotersSummary(),
        fetchBlockCodes({ page: 1, page_size: 100 }),
      ]);
      setSummary(sumRes);
      setBlockCodes(blocksRes.results);
      setBlockCodeId((prev) => prev || blocksRes.results[0]?.id || "");
    } catch (err) {
      setError(err);
    }
  }, []);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = { page, page_size: pageSize, search: search.trim() || undefined };
      if (activeTab === "citizens") {
        setCitizens(await fetchCitizens(query));
      } else if (activeTab === "credentials") {
        setCredentials(await fetchBiometricCredentials(query));
      } else if (activeTab === "voters") {
        setVoters(await fetchElectionVoters(query));
      } else {
        setBlockSerials(await fetchBlockSerialAssignments(query));
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, pageSize, search]);

  useEffect(() => {
    void loadSummaryAndBlocks();
  }, [loadSummaryAndBlocks]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  async function handleCreateCitizen(event: FormEvent) {
    event.preventDefault();
    setCreateDrawerError(null);

    if (cnicDigits.length !== 13) {
      setCreateDrawerError(new Error("CNIC must contain exactly 13 digits."));
      return;
    }
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setCreateDrawerError(new Error("Full Name (English) must be at least 2 alphabetic characters."));
      return;
    }
    const trimmedCity = city.trim();
    if (trimmedCity.length < 2) {
      setCreateDrawerError(new Error("City must be at least 2 alphabetic characters."));
      return;
    }
    const serialNum = Number.parseInt(serialNumberStr, 10);
    if (!Number.isFinite(serialNum) || serialNum < 1 || serialNum > 999999) {
      setCreateDrawerError(new Error("Serial number must be a whole number between 1 and 999,999."));
      return;
    }
    if (!blockCodeId) {
      setCreateDrawerError(new Error("Please select a valid Block Code."));
      return;
    }

    setCreating(true);
    try {
      const created = await createCitizen({
        cnic: formatCnicMasked(cnicDigits),
        full_name: trimmedName,
        full_name_ur: fullNameUr.trim(),
        province: province.trim(),
        city: trimmedCity,
        district: district.trim(),
        block_code: blockCodeId,
        serial_number: serialNum,
        is_disabled: isDisabled,
        preferred_language: preferredLanguage,
      });
      setShowCreate(false);
      setCnicDigits("");
      setFullName("");
      setFullNameUr("");
      setSerialNumberStr("1");
      setCreateDrawerError(null);
      toast.success(`Registered citizen '${created.full_name}' (${created.masked_cnic}).`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      // EVOT-89: Surface API errors (e.g. DUPLICATE_BLOCK_SERIAL_NUMBER / DUPLICATE_CITIZEN_CNIC) inside open drawer
      setCreateDrawerError(err);
    } finally {
      setCreating(false);
    }
  }

  async function confirmMarkDeceased() {
    if (!deceasedTarget) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      const updated = await updateCitizen(deceasedTarget.id, { is_deceased: true, civil_status: "DECEASED" });
      toast.success(`Marked '${updated.full_name}' as deceased.`);
      setDeceasedTarget(null);
      if (inspectItem?.kind === "citizen" && inspectItem.record.id === updated.id) {
        setInspectItem({ kind: "citizen", record: updated });
      }
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setConfirmError(err);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function confirmRevokeCredential() {
    if (!revokeCredTarget) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      const updated = await revokeBiometricCredential(revokeCredTarget.id);
      toast.success(`Revoked biometric credential for ${revokeCredTarget.citizen_name}.`);
      setRevokeCredTarget(null);
      if (inspectItem?.kind === "credential" && inspectItem.record.id === updated.id) {
        setInspectItem({ kind: "credential", record: updated });
      }
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setConfirmError(err);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleEnrollWebAuthn() {
    if (!enrollTarget) return;
    setEnrolling(true);
    setEnrollDrawerError(null);
    try {
      const opts = await requestBiometricRegisterOptions(enrollTarget.id);
      const attestation = await performWebAuthnRegistration(opts.public_key_options);
      const saved = await verifyBiometricRegister({
        challenge_token: opts.challenge_token,
        credential: attestation,
        biometric_provider: "WEBAUTHN",
        device_label: deviceLabel.trim() || "Laptop Fingerprint Sensor",
      });
      setEnrollTarget(null);
      setEnrollDrawerError(null);
      toast.success(`Enrolled laptop fingerprint for '${saved.citizen_name}'.`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setEnrollDrawerError(err);
    } finally {
      setEnrolling(false);
    }
  }

  const activePagination =
    activeTab === "citizens"
      ? citizens
      : activeTab === "credentials"
        ? credentials
        : activeTab === "voters"
          ? voters
          : blockSerials;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Citizens &amp; Biometrics</h1>
          <p className="text-xs text-ink-muted">
            Manage NADRA citizens, laptop fingerprint enrollments, and per-election voters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw />}
            loading={loading}
            onClick={() => void Promise.all([loadSummaryAndBlocks(), loadTabData()])}
          >
            Refresh
          </Button>
          {isElectionManagerOrAbove ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus />}
              disabled={blockCodes.length === 0}
              onClick={() => setShowCreate(true)}
            >
              Register Citizen
            </Button>
          ) : null}
        </div>
      </div>

      <ErrorBanner error={error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard label="Total Citizens" value={summary?.total_citizens ?? 0} icon={<Users />} tone="brand" />
        <KpiStatCard
          label="Eligible Voters"
          value={summary?.eligible_mvp_citizens ?? 0}
          icon={<UserCheck />}
          tone="teal"
          sublabel={summary ? `${summary.disabled_citizens} disabled · ${summary.deceased_citizens} deceased` : undefined}
        />
        <KpiStatCard
          label="Biometric Enrolled"
          value={summary?.enrolled_biometric_citizens ?? 0}
          icon={<Fingerprint />}
          tone="brand"
        />
        <KpiStatCard
          label="Election Voters"
          value={summary?.total_materialized_voters ?? 0}
          icon={<Vote />}
          tone="teal"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={activeTab === "citizens" ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  setActiveTab("citizens");
                  setPage(1);
                }}
              >
                NADRA Citizens
              </Button>
              <Button
                variant={activeTab === "credentials" ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  setActiveTab("credentials");
                  setPage(1);
                }}
              >
                Enrolled Biometrics
              </Button>
              <Button
                variant={activeTab === "voters" ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  setActiveTab("voters");
                  setPage(1);
                }}
              >
                Election Voters
              </Button>
              <Button
                variant={activeTab === "serials" ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  setActiveTab("serials");
                  setPage(1);
                }}
              >
                Block Serials
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  placeholder="Search name, block, city..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="ds-focus h-8 w-52 max-w-full rounded-[var(--radius-control)] border border-hairline bg-card pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand"
                />
              </div>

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
            <div className="p-6 text-center text-xs text-ink-muted">Loading records...</div>
          ) : activeTab === "citizens" ? (
            !citizens || citizens.results.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Users />}
                  title="No NADRA citizens found"
                  description="Register a citizen or upload a NADRA CSV via CSV Data Imports."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Citizen</th>
                      <th className="px-4 py-2.5">Masked CNIC</th>
                      <th className="px-4 py-2.5">Block &amp; Serial</th>
                      <th className="px-4 py-2.5">Eligibility</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {citizens.results.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setInspectItem({ kind: "citizen", record: c })}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{c.full_name}</div>
                          <div className="text-[11px] text-ink-muted">
                            {c.city}, {c.province}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink tabular-nums">{c.masked_cnic}</td>
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <div className="font-medium text-ink">{c.block_code_value}</div>
                          <div className="text-[11px] text-ink-muted">Serial #{c.serial_number}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={c.is_eligible_for_mvp_voting ? "emerald" : "neutral"}>
                              {c.is_eligible_for_mvp_voting ? "Eligible" : "Ineligible"}
                            </Badge>
                            {c.is_disabled ? <Badge tone="brand">Disabled</Badge> : null}
                            {c.is_deceased ? <Badge tone="crimson">Deceased</Badge> : null}
                          </div>
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          {isElectionManagerOrAbove && !c.is_deceased ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Fingerprint />}
                                onClick={() => {
                                  setEnrollDrawerError(null);
                                  setEnrollTarget(c);
                                }}
                              >
                                Enroll
                              </Button>
                              <Button
                                variant="danger-outline"
                                size="sm"
                                onClick={() => {
                                  setConfirmError(null);
                                  setDeceasedTarget(c);
                                }}
                              >
                                Mark Deceased
                              </Button>
                            </div>
                          ) : (
                            <div className="text-right text-[11px] text-ink-muted">
                              {c.is_deceased ? "Deceased" : "Read-only"}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : activeTab === "credentials" ? (
            !credentials || credentials.results.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Fingerprint />}
                  title="No enrolled biometric credentials found"
                  description="Enroll a citizen's laptop fingerprint from the NADRA Citizens tab."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Citizen</th>
                      <th className="px-4 py-2.5">Device</th>
                      <th className="px-4 py-2.5">Credential ID</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {credentials.results.map((cred) => (
                      <tr
                        key={cred.id}
                        onClick={() => setInspectItem({ kind: "credential", record: cred })}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{cred.citizen_name}</div>
                          <div className="text-[11px] text-ink-muted tabular-nums">{cred.citizen_masked_cnic}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="brand">{cred.biometric_provider}</Badge>
                          <div className="mt-1 text-[11px] text-ink-muted">{cred.device_label || "Platform Sensor"}</div>
                        </td>
                        <td className="px-4 py-3 max-w-[180px] truncate text-ink-secondary tabular-nums">
                          {cred.credential_id}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={cred.is_active_credential ? "emerald" : "crimson"}>
                            {cred.is_active_credential ? "Active" : "Revoked"}
                          </Badge>
                          <div className="mt-1 text-[11px] text-ink-muted tabular-nums">Sign count: {cred.sign_count}</div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {isElectionManagerOrAbove && cred.is_active_credential ? (
                            <Button
                              variant="danger-outline"
                              size="sm"
                              onClick={() => {
                                setConfirmError(null);
                                setRevokeCredTarget(cred);
                              }}
                            >
                              Revoke
                            </Button>
                          ) : (
                            <span className="text-[11px] text-ink-muted">
                              {cred.revoked_at ? "Revoked" : "Read-only"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : activeTab === "voters" ? (
            !voters || voters.results.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ShieldCheck />}
                  title="No materialized election voters yet"
                  description="Eligible voters are materialized automatically when an election is scheduled or opened."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Election</th>
                      <th className="px-4 py-2.5">Citizen</th>
                      <th className="px-4 py-2.5">NA Constituency</th>
                      <th className="px-4 py-2.5">PA Constituency</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {voters.results.map((v) => (
                      <tr
                        key={v.id}
                        onClick={() => setInspectItem({ kind: "voter", record: v })}
                        className="cursor-pointer transition-colors hover:bg-subtle/60"
                      >
                        <td className="px-4 py-3 font-semibold text-ink whitespace-nowrap tabular-nums">
                          {v.election_code}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{v.citizen_name}</div>
                          <div className="text-[11px] text-ink-muted tabular-nums">{v.citizen_masked_cnic}</div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <div className="font-medium text-ink">{v.na_constituency_code}</div>
                          <div className="text-[11px] text-ink-muted">{v.na_polling_station_code ?? "—"}</div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <div className="font-medium text-ink">{v.pa_constituency_code}</div>
                          <div className="text-[11px] text-ink-muted">{v.pa_polling_station_code ?? "—"}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone="emerald">{v.voter_status}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : !blockSerials || blockSerials.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Users />}
                title="No assigned block serial numbers"
                description="Each registered citizen automatically reserves a unique (block_code, serial_number) entry."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-hairline bg-subtle text-[11px] font-medium text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">Block Code</th>
                    <th className="px-4 py-2.5">Serial #</th>
                    <th className="px-4 py-2.5">Assigned Citizen</th>
                    <th className="px-4 py-2.5">Masked CNIC</th>
                    <th className="px-4 py-2.5">Assigned At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {blockSerials.results.map((bs) => (
                    <tr
                      key={bs.id}
                      onClick={() => setInspectItem({ kind: "serial", record: bs })}
                      className="cursor-pointer transition-colors hover:bg-subtle/60"
                    >
                      <td className="px-4 py-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                        {bs.block_code_value}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge tone="brand" className="tabular-nums">
                          #{bs.serial_number}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">{bs.citizen_name}</td>
                      <td className="px-4 py-3 text-ink-secondary tabular-nums">{bs.citizen_masked_cnic}</td>
                      <td className="px-4 py-3 text-ink-muted tabular-nums whitespace-nowrap">
                        {new Date(bs.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activePagination ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle/40 px-4 py-2.5 text-xs text-ink-secondary">
              <span className="tabular-nums">
                Page <strong className="text-ink">{activePagination.current_page}</strong> of{" "}
                <strong className="text-ink">{Math.max(1, activePagination.total_pages)}</strong> (
                {activePagination.count} total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<ChevronLeft />}
                  disabled={!activePagination.previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={<ChevronRight />}
                  disabled={!activePagination.next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Register Citizen Drawer */}
      <Drawer
        open={showCreate}
        onOpenChange={(open) => {
          setShowCreate(open);
          if (!open) setCreateDrawerError(null);
        }}
        title="Register NADRA Citizen"
        description="CNIC is encrypted and hashed before storage. Serial numbers are unique per block."
      >
        <form onSubmit={(e) => void handleCreateCitizen(e)} className="space-y-4" noValidate>
          <ErrorBanner error={createDrawerError} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="cit-cnic" className="block text-xs font-medium text-ink-secondary">
                  13-Digit CNIC *
                </label>
                <span className={`text-[11px] font-medium tabular-nums ${cnicDigits.length === 13 ? "text-success" : "text-ink-muted"}`}>
                  {cnicDigits.length} / 13
                </span>
              </div>
              <input
                id="cit-cnic"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="xxxxx-xxxxxxx-x"
                value={formatCnicMasked(cnicDigits)}
                onChange={(e) => {
                  setCnicDigits(sanitizeCnicDigits(e.target.value));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs tabular-nums text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-lang" className="block text-xs font-medium text-ink-secondary">
                Booth Voice Language
              </label>
              <select
                id="cit-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                <option value="ur">Urdu (ur-PK)</option>
                <option value="en">English (en-PK)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-name" className="block text-xs font-medium text-ink-secondary">
                Full Name (English) *
              </label>
              <input
                id="cit-name"
                type="text"
                minLength={2}
                maxLength={120}
                placeholder="Letters only"
                value={fullName}
                onChange={(e) => {
                  setFullName(sanitizeEnglishName(e.target.value));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-name-ur" className="block text-xs font-medium text-ink-secondary">
                Urdu Name (Optional — TTS)
              </label>
              <input
                id="cit-name-ur"
                type="text"
                dir={fullNameUr ? "rtl" : "ltr"}
                maxLength={120}
                placeholder="Urdu script only (optional)"
                value={fullNameUr}
                onChange={(e) => setFullNameUr(sanitizeUrduText(e.target.value))}
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-province" className="block text-xs font-medium text-ink-secondary">
                Province *
              </label>
              <select
                id="cit-province"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                {PAKISTAN_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-city" className="block text-xs font-medium text-ink-secondary">
                City *
              </label>
              <input
                id="cit-city"
                type="text"
                minLength={2}
                maxLength={80}
                placeholder="e.g. Lahore"
                value={city}
                onChange={(e) => {
                  setCity(sanitizeLocationName(e.target.value));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-block" className="block text-xs font-medium text-ink-secondary">
                Block Code *
              </label>
              <select
                id="cit-block"
                value={blockCodeId}
                onChange={(e) => {
                  setBlockCodeId(e.target.value);
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
              >
                {blockCodes.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.city}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="cit-serial" className="block text-xs font-medium text-ink-secondary">
                Serial # (1–999999) *
              </label>
              <input
                id="cit-serial"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="1"
                value={serialNumberStr}
                onChange={(e) => {
                  setSerialNumberStr(sanitizePositiveIntString(e.target.value, 6));
                  setCreateDrawerError(null);
                }}
                required
                className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs tabular-nums text-ink focus:border-brand"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cit-district" className="block text-xs font-medium text-ink-secondary">
              District (Optional)
            </label>
            <input
              id="cit-district"
              type="text"
              maxLength={80}
              placeholder="e.g. Lahore"
              value={district}
              onChange={(e) => setDistrict(sanitizeLocationName(e.target.value))}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={isDisabled}
              onChange={(e) => setIsDisabled(e.target.checked)}
              className="size-4 accent-[var(--brand-primary)]"
            />
            <span>Visually impaired / disabled citizen (eligible for accessible voting)</span>
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={creating}
              disabled={
                !blockCodeId ||
                cnicDigits.length !== 13 ||
                fullName.trim().length < 2 ||
                city.trim().length < 2 ||
                !serialNumberStr
              }
            >
              Register Citizen
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Enroll Fingerprint Drawer */}
      <Drawer
        open={Boolean(enrollTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setEnrollTarget(null);
            setEnrollDrawerError(null);
          }
        }}
        title="Enroll Laptop Fingerprint"
        description={
          enrollTarget ? `${enrollTarget.full_name} (${enrollTarget.masked_cnic})` : undefined
        }
      >
        <div className="space-y-4">
          <ErrorBanner error={enrollDrawerError} />

          <div className="space-y-1.5">
            <label htmlFor="enroll-device-label" className="block text-xs font-medium text-ink-secondary">
              Device Label
            </label>
            <input
              id="enroll-device-label"
              type="text"
              minLength={2}
              maxLength={100}
              value={deviceLabel}
              onChange={(e) => {
                setDeviceLabel(e.target.value.slice(0, 100));
                setEnrollDrawerError(null);
              }}
              className="ds-focus h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink focus:border-brand"
            />
            <p className="text-[11px] text-ink-muted">
              Uses this laptop&apos;s built-in Windows Hello platform fingerprint sensor.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-4">
            <Button variant="secondary" size="md" onClick={() => setEnrollTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Fingerprint />}
              loading={enrolling}
              onClick={() => void handleEnrollWebAuthn()}
            >
              Scan &amp; Enroll
            </Button>
          </div>
        </div>
      </Drawer>

      {/* Themed Confirm Dialog: Mark Deceased (F2-85) */}
      <ConfirmDialog
        open={Boolean(deceasedTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeceasedTarget(null);
            setConfirmError(null);
          }
        }}
        title="Mark Citizen as Deceased"
        description="This immediately blocks voter login and revokes any active voting sessions."
        details={
          deceasedTarget ? (
            <span>
              Mark <strong>{deceasedTarget.full_name}</strong> ({deceasedTarget.masked_cnic}) as deceased? Any active
              voter sessions for this citizen will be immediately revoked while preserving historical records.
            </span>
          ) : null
        }
        confirmLabel="Confirm Mark Deceased"
        tone="danger"
        loading={confirmBusy}
        error={confirmError}
        onConfirm={confirmMarkDeceased}
      />

      {/* Themed Confirm Dialog: Revoke Biometric Credential (F2-85) */}
      <ConfirmDialog
        open={Boolean(revokeCredTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeCredTarget(null);
            setConfirmError(null);
          }
        }}
        title="Revoke Biometric Credential"
        description="The citizen will need to re-enroll a fingerprint before biometric login."
        details={
          revokeCredTarget ? (
            <span>
              Revoke enrolled <strong>{revokeCredTarget.biometric_provider}</strong> credential for{" "}
              <strong>{revokeCredTarget.citizen_name}</strong> ({revokeCredTarget.citizen_masked_cnic})?
            </span>
          ) : null
        }
        confirmLabel="Revoke Credential"
        tone="danger"
        loading={confirmBusy}
        error={confirmError}
        onConfirm={confirmRevokeCredential}
      />

      {/* Row-Click Side Detail Inspector Drawer (F2-88) */}
      <DetailInspectorDrawer
        open={Boolean(inspectItem)}
        onOpenChange={(open) => !open && setInspectItem(null)}
        title={
          inspectItem?.kind === "citizen"
            ? inspectItem.record.full_name
            : inspectItem?.kind === "credential"
              ? `Biometric — ${inspectItem.record.citizen_name}`
              : inspectItem?.kind === "voter"
                ? `${inspectItem.record.election_code} — ${inspectItem.record.citizen_name}`
                : inspectItem?.kind === "serial"
                  ? `${inspectItem.record.block_code_value} · Serial #${inspectItem.record.serial_number}`
                  : "Record Details"
        }
        description={
          inspectItem?.kind === "citizen"
            ? "NADRA civil registry profile and voting eligibility."
            : inspectItem?.kind === "credential"
              ? "WebAuthn/FIDO2 public-key credential bound to permanent citizen."
              : inspectItem?.kind === "voter"
                ? "Election-scoped materialized voter and resolved polling stations."
                : "Per-block unique serial number assignment."
        }
        badges={
          inspectItem?.kind === "citizen" ? (
            <>
              <Badge tone={inspectItem.record.is_eligible_for_mvp_voting ? "emerald" : "neutral"}>
                {inspectItem.record.is_eligible_for_mvp_voting ? "Eligible" : "Ineligible"}
              </Badge>
              {inspectItem.record.is_disabled ? <Badge tone="brand">Disabled</Badge> : null}
              {inspectItem.record.is_deceased ? <Badge tone="crimson">Deceased</Badge> : null}
            </>
          ) : inspectItem?.kind === "credential" ? (
            <>
              <Badge tone="brand">{inspectItem.record.biometric_provider}</Badge>
              <Badge tone={inspectItem.record.is_active_credential ? "emerald" : "crimson"}>
                {inspectItem.record.is_active_credential ? "Active" : "Revoked"}
              </Badge>
            </>
          ) : inspectItem?.kind === "voter" ? (
            <Badge tone="emerald">{inspectItem.record.voter_status}</Badge>
          ) : inspectItem?.kind === "serial" ? (
            <Badge tone="brand">Serial #{inspectItem.record.serial_number}</Badge>
          ) : null
        }
        sections={
          inspectItem?.kind === "citizen"
            ? [
                {
                  title: "Citizen Identity",
                  fields: [
                    { label: "Full Name (English)", value: inspectItem.record.full_name },
                    { label: "Full Name (Urdu)", value: inspectItem.record.full_name_ur || "—", rtl: true },
                    { label: "Masked CNIC", value: inspectItem.record.masked_cnic, tabular: true },
                    { label: "Civil Status", value: inspectItem.record.civil_status },
                    { label: "Preferred Language", value: inspectItem.record.preferred_language.toUpperCase() },
                    { label: "Record ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true },
                  ],
                },
                {
                  title: "Geography & Block Serial",
                  fields: [
                    { label: "Province", value: inspectItem.record.province },
                    { label: "City", value: inspectItem.record.city },
                    { label: "District", value: inspectItem.record.district || "—" },
                    { label: "Block Code", value: inspectItem.record.block_code_value, tabular: true },
                    { label: "Serial Number", value: `#${inspectItem.record.serial_number}`, tabular: true },
                  ],
                },
                {
                  title: "Audit Attribution",
                  fields: [
                    { label: "Created At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                    { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                    { label: "Created By (ID)", value: inspectItem.record.created_by ?? "System", tabular: true },
                    { label: "Updated By (ID)", value: inspectItem.record.updated_by ?? "System", tabular: true },
                  ],
                },
              ]
            : inspectItem?.kind === "credential"
              ? [
                  {
                    title: "Credential Metadata",
                    fields: [
                      { label: "Citizen", value: inspectItem.record.citizen_name },
                      { label: "Masked CNIC", value: inspectItem.record.citizen_masked_cnic, tabular: true },
                      { label: "Provider", value: inspectItem.record.biometric_provider },
                      { label: "Device Label", value: inspectItem.record.device_label || "Platform Sensor" },
                      { label: "Sign Count", value: inspectItem.record.sign_count, tabular: true },
                      { label: "AAGUID", value: inspectItem.record.aaguid || "—", tabular: true },
                      {
                        label: "Credential ID",
                        value: inspectItem.record.credential_id,
                        copyValue: inspectItem.record.credential_id,
                        tabular: true,
                        fullWidth: true,
                      },
                    ],
                  },
                  {
                    title: "Usage & Lifecycle",
                    fields: [
                      { label: "Last Used", value: formatInspectorDate(inspectItem.record.last_used_at), tabular: true },
                      { label: "Revoked At", value: formatInspectorDate(inspectItem.record.revoked_at), tabular: true },
                      { label: "Enrolled At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                      { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                    ],
                  },
                ]
              : inspectItem?.kind === "voter"
                ? [
                    {
                      title: "Election Voter Scope",
                      fields: [
                        { label: "Election", value: inspectItem.record.election_code, tabular: true },
                        { label: "Voter Status", value: inspectItem.record.voter_status },
                        { label: "Citizen Name", value: inspectItem.record.citizen_name },
                        { label: "Masked CNIC", value: inspectItem.record.citizen_masked_cnic, tabular: true },
                        { label: "Record ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true, fullWidth: true },
                      ],
                    },
                    {
                      title: "Constituencies & Polling Stations",
                      fields: [
                        { label: "NA Constituency", value: inspectItem.record.na_constituency_code, tabular: true },
                        { label: "NA Polling Station", value: inspectItem.record.na_polling_station_code ?? "Unassigned", tabular: true },
                        { label: "PA Constituency", value: inspectItem.record.pa_constituency_code, tabular: true },
                        { label: "PA Polling Station", value: inspectItem.record.pa_polling_station_code ?? "Unassigned", tabular: true },
                      ],
                    },
                    {
                      title: "Audit Attribution",
                      fields: [
                        { label: "Materialized At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                        { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                      ],
                    },
                  ]
                : inspectItem?.kind === "serial"
                  ? [
                      {
                        title: "Block Serial Assignment",
                        fields: [
                          { label: "Block Code", value: inspectItem.record.block_code_value, tabular: true },
                          { label: "Serial Number", value: `#${inspectItem.record.serial_number}`, tabular: true },
                          { label: "Assigned Citizen", value: inspectItem.record.citizen_name },
                          { label: "Masked CNIC", value: inspectItem.record.citizen_masked_cnic, tabular: true },
                          { label: "Assignment ID", value: inspectItem.record.id, copyValue: inspectItem.record.id, tabular: true, fullWidth: true },
                        ],
                      },
                      {
                        title: "Audit Attribution",
                        fields: [
                          { label: "Created At", value: formatInspectorDate(inspectItem.record.created_at), tabular: true },
                          { label: "Updated At", value: formatInspectorDate(inspectItem.record.updated_at), tabular: true },
                        ],
                      },
                    ]
                  : []
        }
        footer={
          isElectionManagerOrAbove && inspectItem?.kind === "citizen" && !inspectItem.record.is_deceased ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Fingerprint />}
                onClick={() => {
                  const target = inspectItem.record;
                  setInspectItem(null);
                  setEnrollDrawerError(null);
                  setEnrollTarget(target);
                }}
              >
                Enroll Fingerprint
              </Button>
              <Button
                variant="danger-outline"
                size="sm"
                onClick={() => {
                  setConfirmError(null);
                  setDeceasedTarget(inspectItem.record);
                }}
              >
                Mark Deceased
              </Button>
            </div>
          ) : isElectionManagerOrAbove &&
            inspectItem?.kind === "credential" &&
            inspectItem.record.is_active_credential ? (
            <Button
              variant="danger-outline"
              size="sm"
              onClick={() => {
                setConfirmError(null);
                setRevokeCredTarget(inspectItem.record);
              }}
            >
              Revoke Credential
            </Button>
          ) : null
        }
      />
    </div>
  );
}
