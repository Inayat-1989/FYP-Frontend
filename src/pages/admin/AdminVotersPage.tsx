import { useCallback, useEffect, useState, type FormEvent } from "react";
import { performWebAuthnRegistration } from "../../accessibility/webauthn";
import type { PaginatedResponse } from "../../api/client";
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
} from "../../api/voters";
import { ErrorBanner } from "../../components/StatusBadge";
import { useAdminAuth } from "../../context/AdminAuthContext";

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
  const [notice, setNotice] = useState<string | null>(null);

  // Register Citizen Modal state
  const [showCreate, setShowCreate] = useState(false);
  const [cnic, setCnic] = useState("");
  const [fullName, setFullName] = useState("");
  const [fullNameUr, setFullNameUr] = useState("");
  const [province, setProvince] = useState("Punjab");
  const [city, setCity] = useState("Lahore");
  const [district, setDistrict] = useState("Lahore");
  const [blockCodeId, setBlockCodeId] = useState("");
  const [serialNumber, setSerialNumber] = useState(1);
  const [isDisabled, setIsDisabled] = useState(true);
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>("en");
  const [creating, setCreating] = useState(false);

  // Biometric Enrollment Modal state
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
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createCitizen({
        cnic: cnic.trim(),
        full_name: fullName.trim(),
        full_name_ur: fullNameUr.trim(),
        province: province.trim(),
        city: city.trim(),
        district: district.trim(),
        block_code: blockCodeId,
        serial_number: serialNumber,
        is_disabled: isDisabled,
        preferred_language: preferredLanguage,
      });
      setShowCreate(false);
      setCnic("");
      setFullName("");
      setFullNameUr("");
      setNotice(`Registered NADRA citizen '${created.full_name}' (${created.masked_cnic}).`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleMarkDeceased(citizen: NadraCitizenRecord) {
    setError(null);
    setNotice(null);
    try {
      const updated = await updateCitizen(citizen.id, { is_deceased: true, civil_status: "DECEASED" });
      setNotice(
        `Marked '${updated.full_name}' as DECEASED. Any active voter sessions were revoked immediately.`,
      );
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    }
  }

  async function handleRevokeCredential(cred: BiometricCredentialRecord) {
    setError(null);
    setNotice(null);
    try {
      await revokeBiometricCredential(cred.id);
      setNotice(`Revoked biometric credential '${cred.credential_id}' for ${cred.citizen_name}.`);
      await Promise.all([loadSummaryAndBlocks(), loadTabData()]);
    } catch (err) {
      setError(err);
    }
  }

  async function handleEnrollWebAuthn() {
    if (!enrollTarget) {
      return;
    }
    setEnrolling(true);
    setError(null);
    setNotice(null);
    try {
      const opts = await requestBiometricRegisterOptions(enrollTarget.id);
      const attestation = await performWebAuthnRegistration(opts.public_key_options);
      const saved = await verifyBiometricRegister({
        challenge_token: opts.challenge_token,
        credential: attestation,
        biometric_provider: "WEBAUTHN",
        device_label: deviceLabel.trim() || "WebAuthn Platform Sensor",
      });
      setEnrollTarget(null);
      setNotice(`Enrolled Windows Hello fingerprint for '${saved.citizen_name}'.`);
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
    <>
      <div className="card-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.45rem" }}>NADRA Citizens, Biometrics &amp; Election Voters</h1>
          <p className="card-subtitle">
            CNICs are Fernet-encrypted + HMAC-hashed at rest; citizens and voters are never deleted (ADR-011 / US-003).
          </p>
        </div>
        {isElectionManagerOrAbove ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={blockCodes.length === 0}
            onClick={() => setShowCreate(true)}
          >
            + Register NADRA Citizen
          </button>
        ) : null}
      </div>

      <ErrorBanner error={error} />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}

      <section className="kpi-grid" aria-label="Citizen and Voter KPIs">
        <div className="kpi-card">
          <div className="kpi-label">Total NADRA Citizens</div>
          <div className="kpi-value">{summary ? summary.total_citizens : "—"}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Eligible MVP Voters</div>
          <div className="kpi-value">{summary ? summary.eligible_mvp_citizens : "—"}</div>
          {summary ? (
            <div className="field-hint">
              {summary.disabled_citizens} disabled · {summary.deceased_citizens} deceased
            </div>
          ) : null}
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Biometric Enrolled</div>
          <div className="kpi-value">{summary ? summary.enrolled_biometric_citizens : "—"}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Materialized Voters</div>
          <div className="kpi-value">{summary ? summary.total_materialized_voters : "—"}</div>
        </div>
      </section>

      <section className="card">
        <div className="toolbar">
          <div className="toolbar-group">
            <button
              type="button"
              className={`btn btn-sm ${activeTab === "citizens" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setActiveTab("citizens");
                setPage(1);
              }}
            >
              NADRA Citizens
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === "credentials" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setActiveTab("credentials");
                setPage(1);
              }}
            >
              Enrolled Biometrics
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === "voters" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setActiveTab("voters");
                setPage(1);
              }}
            >
              Materialized Election Voters
            </button>
          </div>

          <div className="toolbar-group">
            <input
              type="search"
              placeholder="Search name, block, city..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ padding: "0.45rem 0.7rem", border: "1px solid #cbd5e1", borderRadius: 6, minWidth: 210 }}
            />
            <label htmlFor="voters-page-size" style={{ fontSize: "0.82rem", color: "#475569" }}>
              Rows:
            </label>
            <select
              id="voters-page-size"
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
          {activeTab === "citizens" ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Citizen</th>
                  <th>Masked CNIC</th>
                  <th>Block &amp; Serial</th>
                  <th>Eligibility</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>Loading NADRA citizens...</td>
                  </tr>
                ) : !citizens || citizens.results.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No NADRA citizens found.</td>
                  </tr>
                ) : (
                  citizens.results.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.full_name}</strong>
                        {c.full_name_ur ? <div className="field-hint">{c.full_name_ur}</div> : null}
                        <div className="field-hint">
                          {c.city}, {c.province}
                        </div>
                      </td>
                      <td className="mono">{c.masked_cnic}</td>
                      <td>
                        <div className="mono">{c.block_code_value}</div>
                        <div className="field-hint">Serial #{c.serial_number}</div>
                      </td>
                      <td>
                        <div className="toolbar-group">
                          <span className={`badge ${c.is_eligible_for_mvp_voting ? "badge-success" : "badge-neutral"}`}>
                            {c.is_eligible_for_mvp_voting ? "MVP Eligible" : "Ineligible"}
                          </span>
                          {c.is_disabled ? <span className="badge badge-primary">Disabled</span> : null}
                          {c.is_deceased ? <span className="badge badge-danger">Deceased</span> : null}
                        </div>
                      </td>
                      <td>
                        {isElectionManagerOrAbove && !c.is_deceased ? (
                          <div className="toolbar-group">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEnrollTarget(c)}
                            >
                              Enroll Fingerprint
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => void handleMarkDeceased(c)}
                            >
                              Mark Deceased
                            </button>
                          </div>
                        ) : (
                          <span className="field-hint">{c.is_deceased ? "Deceased (locked)" : "Read-only"}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : activeTab === "credentials" ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Citizen</th>
                  <th>Provider &amp; Device</th>
                  <th>Credential ID</th>
                  <th>Sign Count &amp; Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>Loading biometric credentials...</td>
                  </tr>
                ) : !credentials || credentials.results.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No enrolled biometric credentials found.</td>
                  </tr>
                ) : (
                  credentials.results.map((cred) => (
                    <tr key={cred.id}>
                      <td>
                        <strong>{cred.citizen_name}</strong>
                        <div className="mono field-hint">{cred.citizen_masked_cnic}</div>
                      </td>
                      <td>
                        <span className="badge badge-primary">{cred.biometric_provider}</span>
                        <div className="field-hint">{cred.device_label || "Unnamed device"}</div>
                      </td>
                      <td className="mono">{cred.credential_id}</td>
                      <td>
                        <span className={`badge ${cred.is_active_credential ? "badge-success" : "badge-danger"}`}>
                          {cred.is_active_credential ? "Active" : "Revoked"}
                        </span>
                        <div className="field-hint">Sign count: {cred.sign_count}</div>
                      </td>
                      <td>
                        {isElectionManagerOrAbove && cred.is_active_credential ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => void handleRevokeCredential(cred)}
                          >
                            Revoke
                          </button>
                        ) : (
                          <span className="field-hint">{cred.revoked_at ? "Revoked" : "Read-only"}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Election</th>
                  <th>Citizen</th>
                  <th>NA Constituency &amp; Station</th>
                  <th>PA Constituency &amp; Station</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>Loading materialized election voters...</td>
                  </tr>
                ) : !voters || voters.results.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No per-election voters materialized yet.</td>
                  </tr>
                ) : (
                  voters.results.map((v) => (
                    <tr key={v.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {v.election_code}
                      </td>
                      <td>
                        <strong>{v.citizen_name}</strong>
                        <div className="mono field-hint">{v.citizen_masked_cnic}</div>
                      </td>
                      <td>
                        <strong>{v.na_constituency_code}</strong>
                        <div className="mono field-hint">{v.na_polling_station_code ?? "—"}</div>
                      </td>
                      <td>
                        <strong>{v.pa_constituency_code}</strong>
                        <div className="mono field-hint">{v.pa_polling_station_code ?? "—"}</div>
                      </td>
                      <td>
                        <span className="badge badge-success">{v.voter_status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {activePagination ? (
          <div className="pagination-bar">
            <span>
              Page {activePagination.current_page} of {Math.max(1, activePagination.total_pages)} (
              {activePagination.count} total)
            </span>
            <div className="toolbar-group">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!activePagination.previous}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!activePagination.next}
                onClick={() => setPage((p) => p + 1)}
              >
                Next →
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {showCreate ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Register NADRA Citizen">
          <div className="modal-panel">
            <div className="card-header">
              <h2 className="card-title">Register NADRA Citizen</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>
                ✕
              </button>
            </div>
            <form className="form-grid" onSubmit={handleCreateCitizen}>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="cit-cnic">13-Digit CNIC</label>
                  <input
                    id="cit-cnic"
                    placeholder="35202-1234567-1"
                    value={cnic}
                    onChange={(e) => setCnic(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="cit-lang">Preferred Language</label>
                  <select
                    id="cit-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                  >
                    <option value="en">English (en-PK)</option>
                    <option value="ur">Urdu (ur-PK)</option>
                  </select>
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="cit-name">Full Name (English)</label>
                  <input id="cit-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="cit-name-ur">Full Name (Urdu, Optional)</label>
                  <input id="cit-name-ur" dir="rtl" value={fullNameUr} onChange={(e) => setFullNameUr(e.target.value)} />
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="cit-province">Province</label>
                  <input id="cit-province" value={province} onChange={(e) => setProvince(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="cit-city">City</label>
                  <input id="cit-city" value={city} onChange={(e) => setCity(e.target.value)} required />
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="cit-block">Block Code</label>
                  <select
                    id="cit-block"
                    value={blockCodeId}
                    onChange={(e) => setBlockCodeId(e.target.value)}
                    required
                  >
                    {blockCodes.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.city} ({b.area_name || b.province})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="cit-serial">Electoral Roll Serial #</label>
                  <input
                    id="cit-serial"
                    type="number"
                    min={1}
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(Number(e.target.value))}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="cit-district">District (Optional)</label>
                <input id="cit-district" value={district} onChange={(e) => setDistrict(e.target.value)} />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={isDisabled}
                  onChange={(e) => setIsDisabled(e.target.checked)}
                />
                Visually Impaired / Disabled Citizen (Eligible for Accessible MVP Voting)
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating || !blockCodeId}>
                  {creating ? "Registering..." : "Register Citizen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {enrollTarget ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Enroll Biometric Credential">
          <div className="modal-panel">
            <div className="card-header">
              <div>
                <h2 className="card-title">Enroll Biometric Credential</h2>
                <p className="card-subtitle">
                  Citizen: <strong>{enrollTarget.full_name}</strong> ({enrollTarget.masked_cnic})
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEnrollTarget(null)}>
                ✕
              </button>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="enroll-device-label">Device Label</label>
                <input
                  id="enroll-device-label"
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                />
                <span className="field-hint">
                  Uses this laptop&apos;s built-in Windows Hello / platform fingerprint sensor only.
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEnrollTarget(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={enrolling}
                  onClick={() => void handleEnrollWebAuthn()}
                >
                  {enrolling ? "Touch Laptop Fingerprint Sensor..." : "Scan & Enroll Laptop Fingerprint"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
