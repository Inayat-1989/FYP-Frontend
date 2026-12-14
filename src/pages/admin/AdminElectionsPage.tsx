import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { PaginatedResponse } from "../../api/client";
import {
  createElection,
  fetchElectionReconciliation,
  fetchElections,
  transitionElectionStatus,
  type ElectionReconciliationReport,
  type ElectionRecord,
  type ElectionStatus,
} from "../../api/elections";
import { ElectionStatusBadge, ErrorBanner } from "../../components/StatusBadge";
import { useAdminAuth } from "../../context/AdminAuthContext";

const NEXT_TRANSITIONS: Record<ElectionStatus, ElectionStatus[]> = {
  DRAFT: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["OPEN", "CANCELLED"],
  OPEN: ["SUSPENDED", "CLOSED"],
  SUSPENDED: ["OPEN", "CLOSED"],
  CLOSED: ["TALLYING"],
  TALLYING: ["CERTIFIED"],
  CERTIFIED: [],
  CANCELLED: [],
};

export function AdminElectionsPage() {
  const { isElectionManagerOrAbove } = useAdminAuth();

  const [data, setData] = useState<PaginatedResponse<ElectionRecord> | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedRecon, setSelectedRecon] = useState<ElectionReconciliationReport | null>(null);
  const [reconLoading, setReconLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newTitleUr, setNewTitleUr] = useState("");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");
  const [creating, setCreating] = useState(false);

  const loadElections = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchElections({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, statusFilter]);

  useEffect(() => {
    void loadElections();
  }, [loadElections]);

  async function handleInspectReconciliation(electionId: string) {
    setReconLoading(true);
    setError(null);
    try {
      const report = await fetchElectionReconciliation(electionId);
      setSelectedRecon(report);
    } catch (err) {
      setError(err);
    } finally {
      setReconLoading(false);
    }
  }

  async function handleTransition(election: ElectionRecord, targetStatus: ElectionStatus) {
    const confirmed = window.confirm(
      `Confirm transitioning election "${election.code}" from ${election.status} to ${targetStatus}?`,
    );
    if (!confirmed) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const updated = await transitionElectionStatus(election.id, {
        target_status: targetStatus,
        reason: `Admin Portal transition to ${targetStatus}`,
      });
      setNotice(`Election ${updated.code} is now ${updated.status}.`);
      await loadElections();
      if (selectedRecon?.election_id === election.id) {
        await handleInspectReconciliation(election.id);
      }
    } catch (err) {
      setError(err);
    }
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createElection({
        code: newCode.trim().toUpperCase(),
        title: newTitle.trim(),
        title_ur: newTitleUr.trim(),
        timezone_name: "Asia/Karachi",
        scheduled_start_at: new Date(newStart).toISOString(),
        scheduled_end_at: new Date(newEnd).toISOString(),
      });
      setShowCreate(false);
      setNewCode("");
      setNewTitle("");
      setNewTitleUr("");
      setNotice(`Created DRAFT election ${created.code}. Configure NA/PA constituencies & blocks before scheduling.`);
      await loadElections();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <div className="card-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.45rem" }}>Elections &amp; Strict NA/PA Reconciliation</h1>
          <p className="card-subtitle">
            Elections cannot be deleted (ADR-013) and lock configuration automatically once SCHEDULED (ADR-014/016).
          </p>
        </div>
        {isElectionManagerOrAbove ? (
          <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
            + New DRAFT Election
          </button>
        ) : (
          <span className="badge badge-neutral">Read-Only (VIEWER)</span>
        )}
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
              placeholder="Search election code or title..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ padding: "0.45rem 0.7rem", border: "1px solid #cbd5e1", borderRadius: 6, minWidth: 240 }}
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              style={{ padding: "0.45rem 0.7rem", border: "1px solid #cbd5e1", borderRadius: 6 }}
            >
              <option value="">All Statuses</option>
              {(["DRAFT", "SCHEDULED", "OPEN", "SUSPENDED", "CLOSED", "TALLYING", "CERTIFIED", "CANCELLED"] as const).map(
                (st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className="toolbar-group">
            <label htmlFor="elec-page-size" style={{ fontSize: "0.82rem", color: "#475569" }}>
              Rows:
            </label>
            <select
              id="elec-page-size"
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
                <th>Code &amp; Title</th>
                <th>Status</th>
                <th>Schedule Window</th>
                <th>Setup Counts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>Loading elections...</td>
                </tr>
              ) : !data || data.results.length === 0 ? (
                <tr>
                  <td colSpan={5}>No elections match your filter.</td>
                </tr>
              ) : (
                data.results.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong className="mono">{item.code}</strong>
                      <div>{item.title}</div>
                      {item.title_ur ? <div className="field-hint">{item.title_ur}</div> : null}
                    </td>
                    <td>
                      <ElectionStatusBadge status={item.status} />
                      {item.is_configuration_frozen ? (
                        <div className="field-hint" style={{ marginTop: "0.25rem" }}>
                          Frozen
                        </div>
                      ) : null}
                    </td>
                    <td style={{ fontSize: "0.82rem" }}>
                      <div>Start: {new Date(item.scheduled_start_at).toLocaleString()}</div>
                      <div>End: {new Date(item.scheduled_end_at).toLocaleString()}</div>
                    </td>
                    <td style={{ fontSize: "0.82rem" }}>
                      <div>{item.constituency_count} constituencies</div>
                      <div>{item.block_mapping_count} block mappings</div>
                      <div>
                        {item.candidate_count} nominations · {item.polling_station_count} stations
                      </div>
                    </td>
                    <td>
                      <div className="toolbar-group">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleInspectReconciliation(item.id)}
                        >
                          Check NA/PA
                        </button>
                        {isElectionManagerOrAbove
                          ? NEXT_TRANSITIONS[item.status].map((target) => (
                              <button
                                key={target}
                                type="button"
                                className={`btn btn-sm ${
                                  target === "CANCELLED" ? "btn-danger" : "btn-primary"
                                }`}
                                onClick={() => handleTransition(item, target)}
                              >
                                → {target}
                              </button>
                            ))
                          : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data ? (
          <div className="pagination-bar">
            <span>
              Showing page {data.current_page} of {Math.max(1, data.total_pages)} ({data.count} total)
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

      {reconLoading ? (
        <section className="card">Running strict NA-vs-PA reconciliation check...</section>
      ) : selectedRecon ? (
        <section className="card" aria-label="NA vs PA Reconciliation Report">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Reconciliation Diagnostics: <span className="mono">{selectedRecon.election_code}</span>
              </h2>
              <p className="card-subtitle">
                NA Expected: <strong>{selectedRecon.total_na_expected_voters}</strong> · PA Sum:{" "}
                <strong>{selectedRecon.total_pa_expected_voters}</strong> · Mapped Blocks:{" "}
                <strong>{selectedRecon.total_block_mappings}</strong>
              </p>
            </div>
            <div className="toolbar-group">
              <span className={`badge ${selectedRecon.is_reconciled ? "badge-success" : "badge-danger"}`}>
                {selectedRecon.is_reconciled ? "RECONCILED (READY)" : "MISMATCH (BLOCKED)"}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedRecon(null)}>
                Close
              </button>
            </div>
          </div>

          {selectedRecon.discrepancies.length > 0 ? (
            <div className="alert alert-error" role="alert" style={{ marginBottom: "1rem" }}>
              <strong>{selectedRecon.discrepancies.length} Blocking Discrepancy(ies) Found:</strong>
              <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.2rem" }}>
                {selectedRecon.discrepancies.map((item, idx) => (
                  <li key={`${item.code}-${idx}`}>
                    <span className="mono">[{item.code}]</span> {item.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="alert alert-success" role="status">
              All National and Provincial constituency counts and block mappings match strictly. Ready to SCHEDULE.
            </div>
          )}
        </section>
      ) : null}

      {showCreate ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Create DRAFT Election">
          <div className="modal-panel">
            <div className="card-header">
              <h2 className="card-title">Create New DRAFT Election</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>
                ✕
              </button>
            </div>
            <form className="form-grid" onSubmit={handleCreateSubmit}>
              <div className="field">
                <label htmlFor="elec-code">Election Code</label>
                <input
                  id="elec-code"
                  placeholder="GE-2026-DEMO"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="elec-title">Title (English)</label>
                <input
                  id="elec-title"
                  placeholder="General Election 2026"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="elec-title-ur">Title (Urdu — Optional)</label>
                <input
                  id="elec-title-ur"
                  placeholder="عام انتخابات 2026"
                  value={newTitleUr}
                  onChange={(e) => setNewTitleUr(e.target.value)}
                />
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="elec-start">Scheduled Start</label>
                  <input
                    id="elec-start"
                    type="datetime-local"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="elec-end">Scheduled End</label>
                  <input
                    id="elec-end"
                    type="datetime-local"
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? "Creating..." : "Create DRAFT Election"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
