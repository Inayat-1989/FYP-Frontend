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
  fetchCitizens,
  fetchElectionVoters,
  fetchVotersSummary,
  requestBiometricRegisterOptions,
  revokeBiometricCredential,
  updateCitizen,
  verifyBiometricRegister,
  type BiometricCredentialRecord,
  type BlockCodeRecord,
  type ElectionVoterRecord,
  type NadraCitizenRecord,
  type PreferredLanguage,
  type VotersSummary,
} from "@/api/voters";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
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

type ActiveTab = "citizens" | "credentials" | "voters";

export function AdminVotersPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>("citizens");
  const [summary, setSummary] = useState<VotersSummary | null>(null);
  const [citizens, setCitizens] = useState<PaginatedResponse<NadraCitizenRecord> | null>(null);
  const [credentials, setCredentials] = useState<PaginatedResponse<BiometricCredentialRecord> | null>(null);
  const [voters, setVoters] = useState<PaginatedResponse<ElectionVoterRecord> | null>(null);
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
  const [formValidationError, setFormValidationError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [enrollTarget, setEnrollTarget] = useState<NadraCitizenRecord | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("Laptop Windows Hello Fingerprint");
  const [enrolling, setEnrolling] = useState(false);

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
      } else {
        setVoters(await fetchElectionVoters(query));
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
    setFormValidationError(null);

    if (cnicDigits.length !== 13) {
      setFormValidationError("CNIC must contain exactly 13 digits.");
      return;
    }
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFormValidationError("Full Name (English) must be at least 2 alphabetic characters.");
      return;
    }
    const trimmedCity = city.trim();
    if (trimmedCity.length < 2) {
      setFormValidationError("City must be at least 2 alphabetic characters.");
      return;
    }
    const serialNum = Number.parseInt(serialNumberStr, 10);
    if (!Number.isFinite(serialNum) || serialNum < 1 || serialNum > 999999) {
      setFormValidationError("Serial number must be a whole number between 1 and 999,999.");
      return;
    }
    if (!blockCodeId) {
      setFormValidationError("Please select a valid Block Code.");
      return;
    }

    setCreating(true);
    setError(null);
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
      setFormValidationError(null);
      toast.success(`Registered citizen '${created.full_name}' (${created.masked_cnic}).`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleMarkDeceased(citizen: NadraCitizenRecord) {
    if (!window.confirm(`Mark "${citizen.full_name}" as deceased? Any active voter sessions will be revoked.`)) {
      return;
    }
    setError(null);
    try {
      const updated = await updateCitizen(citizen.id, { is_deceased: true, civil_status: "DECEASED" });
      toast.success(`Marked '${updated.full_name}' as deceased.`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    }
  }

  async function handleRevokeCredential(cred: BiometricCredentialRecord) {
    setError(null);
    try {
      await revokeBiometricCredential(cred.id);
      toast.success(`Revoked biometric credential for ${cred.citizen_name}.`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    }
  }

  async function handleEnrollWebAuthn() {
    if (!enrollTarget) return;
    setEnrolling(true);
    setError(null);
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
      toast.success(`Enrolled laptop fingerprint for '${saved.citizen_name}'.`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    } finally {
      setEnrolling(false);
    }
  }

  const activePagination =
    activeTab === "citizens" ? citizens : activeTab === "credentials" ? credentials : voters;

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
                      <tr key={c.id} className="hover:bg-subtle/40">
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
                        <td className="px-4 py-3">
                          {isElectionManagerOrAbove && !c.is_deceased ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Fingerprint />}
                                onClick={() => setEnrollTarget(c)}
                              >
                                Enroll
                              </Button>
                              <Button
                                variant="danger-outline"
                                size="sm"
                                onClick={() => void handleMarkDeceased(c)}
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
                      <tr key={cred.id} className="hover:bg-subtle/40">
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
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isElectionManagerOrAbove && cred.is_active_credential ? (
                            <Button
                              variant="danger-outline"
                              size="sm"
                              onClick={() => void handleRevokeCredential(cred)}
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
          ) : !voters || voters.results.length === 0 ? (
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
                    <tr key={v.id} className="hover:bg-subtle/40">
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
          if (!open) setFormValidationError(null);
        }}
        title="Register NADRA Citizen"
        description="CNIC is encrypted and hashed before storage. All fields are strictly validated."
      >
        <form onSubmit={(e) => void handleCreateCitizen(e)} className="space-y-4" noValidate>
          {formValidationError ? (
            <div role="alert" className="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
              {formValidationError}
            </div>
          ) : null}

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
                  setFormValidationError(null);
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
                  setFormValidationError(null);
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
                  setFormValidationError(null);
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
                onChange={(e) => setBlockCodeId(e.target.value)}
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
                  setFormValidationError(null);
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
        onOpenChange={(open) => !open && setEnrollTarget(null)}
        title="Enroll Laptop Fingerprint"
        description={
          enrollTarget ? `${enrollTarget.full_name} (${enrollTarget.masked_cnic})` : undefined
        }
      >
        <div className="space-y-4">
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
              onChange={(e) => setDeviceLabel(e.target.value.slice(0, 100))}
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
    </div>
  );
}
