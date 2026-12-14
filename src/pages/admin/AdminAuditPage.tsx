import { useCallback, useEffect, useState } from "react";
import { fetchAuditEvents, type AuditEventRecord } from "../../api/accounts";
import type { PaginatedResponse } from "../../api/client";
import { ErrorBanner, RoleBadge } from "../../components/StatusBadge";

export function AdminAuditPage() {
  const [data, setData] = useState<PaginatedResponse<AuditEventRecord> | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuditEvents({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  return (
    <>
      <div>
        <h1 style={{ margin: 0, fontSize: "1.45rem" }}>Immutable Security &amp; Operations Audit Trail</h1>
        <p className="card-subtitle">
          Append-only ledger enforced at database, ORM, API (405), and Django Admin levels (US-003).
        </p>
      </div>

      <ErrorBanner error={error} />

      <section className="card">
        <div className="toolbar">
          <input
            type="search"
            placeholder="Search action, actor, resource, or reason..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            style={{ padding: "0.45rem 0.7rem", border: "1px solid #cbd5e1", borderRadius: 6, minWidth: 280 }}
          />
          <div className="toolbar-group">
            <label htmlFor="audit-page-size" style={{ fontSize: "0.82rem", color: "#475569" }}>
              Rows:
            </label>
            <select
              id="audit-page-size"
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
                <th>Timestamp</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Actor</th>
                <th>Reason &amp; IP</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>Loading audit events...</td>
                </tr>
              ) : !data || data.results.length === 0 ? (
                <tr>
                  <td colSpan={5}>No audit events recorded yet.</td>
                </tr>
              ) : (
                data.results.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ whiteSpace: "nowrap", fontSize: "0.82rem" }}>
                      {new Date(ev.occurred_at).toLocaleString()}
                    </td>
                    <td>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {ev.action}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.82rem" }}>
                      <div>{ev.resource_type}</div>
                      {ev.resource_id ? <div className="mono field-hint">{ev.resource_id}</div> : null}
                    </td>
                    <td>
                      <div>{ev.actor_username || "System / Unauthenticated"}</div>
                      {ev.actor_role ? <RoleBadge role={ev.actor_role} /> : null}
                    </td>
                    <td style={{ fontSize: "0.82rem" }}>
                      <div>{ev.reason || "—"}</div>
                      {ev.ip_address ? <div className="mono field-hint">IP: {ev.ip_address}</div> : null}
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
              Page {data.current_page} of {Math.max(1, data.total_pages)} ({data.count} events)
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
    </>
  );
}
