import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileWarning,
  Layers,
  RefreshCw,
  Rocket,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { fetchElections, type ElectionRecord } from "@/api/elections";
import { isPendingApprovalResponse } from "@/api/governance";
import {
  fetchDataImports,
  fetchImportErrors,
  fetchImportStagingRows,
  fetchImportsSummary,
  promoteDataImport,
  uploadCsvImport,
  type DataImportRecord,
  type DataImportStatus,
  type DataImportType,
  type ImportRowErrorRecord,
  type ImportStagingRowRecord,
  type ImportsSummary,
} from "@/api/imports";
import { formatInspectorDate } from "@/components/admin/DetailInspectorDrawer";
import { KpiStatCard } from "@/components/admin/KpiStatCard";
import { ErrorBanner } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CopyButton } from "@/components/ui/CopyButton";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { validateCsvFile } from "@/lib/validators";

const IMPORT_TYPE_OPTIONS: Array<{
  value: DataImportType;
  label: string;
  needsElection: boolean;
  sampleCsv: string;
}> = [
  {
    value: "NADRA_CITIZENS",
    label: "NADRA Citizens Registry (.csv)",
    needsElection: false,
    sampleCsv:
      "cnic,full_name,full_name_ur,province,city,district,block_code,serial_number,is_disabled,is_deceased,preferred_language\n35202-1234567-1,Ahmed Khan,احمد خان,Punjab,Lahore,Lahore,BLK-LHR-001,1,true,false,ur\n",
  },
  {
    value: "CONSTITUENCIES",
    label: "ECP Constituencies (.csv)",
    needsElection: false,
    sampleCsv:
      "code,name,name_ur,assembly_type,parent_na_code,province,district,expected_eligible_voters\nNA-130,Lahore-XIV,لاہور چودہ,NATIONAL,,Punjab,Lahore,100\nPP-160,Lahore-XVI,لاہور سولہ,PROVINCIAL,NA-130,Punjab,Lahore,100\n",
  },
  {
    value: "BLOCK_MAPPINGS",
    label: "ECP Block Mappings (.csv)",
    needsElection: true,
    sampleCsv:
      "block_code,na_constituency_code,pa_constituency_code,na_voter_count,pa_voter_count\nBLK-LHR-001,NA-130,PP-160,100,100\n",
  },
  {
    value: "PARTIES",
    label: "Political Parties & Symbols (.csv)",
    needsElection: false,
    sampleCsv:
      "code,name,name_ur,short_name,symbol_code,symbol_name,symbol_name_ur\nCIVIC,Civic Accessibility Party,شہری رسائی پارٹی,CAP,SYM-LANTERN,Lantern,لالٹین\n",
  },
  {
    value: "CANDIDATES",
    label: "Election Candidates & TTS (.csv)",
    needsElection: true,
    sampleCsv:
      "constituency_code,full_name,full_name_ur,party_code,symbol_code,ballot_position\nNA-130,Dr. Ayesha Tariq,ڈاکٹر عائشہ طارق,CIVIC,SYM-LANTERN,1\n",
  },
  {
    value: "POLLING_STATIONS",
    label: "Polling Stations (.csv)",
    needsElection: false,
    sampleCsv:
      "code,name,name_ur,province,city,address,is_accessible_venue,booth_count,constituency_code\nPS-LHR-NA,Govt High School Model Town NA,گورنمنٹ ہائی سکول,Punjab,Lahore,Model Town Block A,true,2,NA-130\nPS-LHR-PA,Govt High School Model Town PA,گورنمنٹ ہائی سکول,Punjab,Lahore,Model Town Block A,true,2,PP-160\n",
  },
  {
    value: "SERIAL_RANGES",
    label: "Polling Serial Ranges (.csv)",
    needsElection: true,
    sampleCsv:
      "polling_station_code,constituency_code,block_code,serial_start,serial_end\nPS-LHR-NA,NA-130,BLK-LHR-001,1,100\nPS-LHR-PA,PP-160,BLK-LHR-001,1,100\n",
  },
];

function downloadCsvTemplate(meta: (typeof IMPORT_TYPE_OPTIONS)[number]) {
  const blob = new Blob([meta.sampleCsv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${meta.value.toLowerCase()}_template.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function importStatusTone(status: DataImportStatus): "emerald" | "brand" | "crimson" | "amber" | "neutral" {
  switch (status) {
    case "PROMOTED":
      return "emerald";
    case "VALIDATED":
      return "brand";
    case "FAILED":
      return "crimson";
    case "UPLOADED":
      return "amber";
    default:
      return "neutral";
  }
}

export function AdminImportsPage() {
  const { user } = useAdminAuth();
  const canManage = user?.role !== "VIEWER";

  const [summary, setSummary] = useState<ImportsSummary | null>(null);
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [imports, setImports] = useState<DataImportRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [filterType, setFilterType] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Upload form state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importType, setImportType] = useState<DataImportType>("NADRA_CITIZENS");
  const [selectedElection, setSelectedElection] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);

  // Inspector drawer state
  const [inspectRecord, setInspectRecord] = useState<DataImportRecord | null>(null);
  const [inspectTab, setInspectTab] = useState<"details" | "errors" | "staging">("errors");
  const [rowErrors, setRowErrors] = useState<ImportRowErrorRecord[]>([]);
  const [stagingRows, setStagingRows] = useState<ImportStagingRowRecord[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<unknown>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [promoteTarget, setPromoteTarget] = useState<DataImportRecord | null>(null);
  const [promoteError, setPromoteError] = useState<unknown>(null);

  const selectedTypeMeta = IMPORT_TYPE_OPTIONS.find((opt) => opt.value === importType);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    try {
      const [sumData, listData, elecData] = await Promise.all([
        fetchImportsSummary(),
        fetchDataImports({
          page,
          page_size: 20,
          import_type: filterType || undefined,
          status: filterStatus || undefined,
          ordering: "-created_at",
        }),
        fetchElections({ page_size: 50 }),
      ]);
      setSummary(sumData);
      setImports(listData.results);
      setTotalCount(listData.count);
      setElections(elecData.results);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.accessibleMessage : "Failed to load CSV imports.");
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterType, page]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleUploadSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canManage) return;
    const validationErr = validateCsvFile(selectedFile);
    if (validationErr) {
      setFileError(validationErr);
      toast.error(validationErr);
      return;
    }
    if (selectedTypeMeta?.needsElection && !selectedElection) {
      toast.error("Please select the target election for this ECP setup CSV.");
      return;
    }
    setUploading(true);
    try {
      const created = await uploadCsvImport({
        import_type: importType,
        election: selectedElection || null,
        file: selectedFile,
        notes: notes.trim().slice(0, 250),
      });
      toast.success(
        created.error_rows > 0
          ? `Uploaded with ${created.error_rows} row error(s). Inspect errors before fixing.`
          : `Validated ${created.valid_rows} row(s) cleanly. Ready to promote.`,
      );
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setNotes("");
      await loadData();
      if (created.error_rows > 0) {
        void openInspector(created, "errors");
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.accessibleMessage : "CSV upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function openInspector(record: DataImportRecord, tab: "details" | "errors" | "staging") {
    setInspectRecord(record);
    setInspectTab(tab);
    setInspectLoading(true);
    setInspectError(null);
    try {
      const [errRes, stageRes] = await Promise.all([
        fetchImportErrors(record.id, { page_size: 100 }),
        fetchImportStagingRows(record.id, { page_size: 50 }),
      ]);
      setRowErrors(errRes.results);
      setStagingRows(stageRes.results);
    } catch (err) {
      setInspectError(err);
    } finally {
      setInspectLoading(false);
    }
  }

  async function confirmPromote() {
    if (!canManage || !promoteTarget) return;
    setPromotingId(promoteTarget.id);
    setPromoteError(null);
    try {
      const promoted = await promoteDataImport(promoteTarget.id);
      if (isPendingApprovalResponse(promoted)) {
        toast.success(promoted.message);
      } else {
        toast.success(`Promoted ${promoted.promoted_rows} row(s) into production tables.`);
        if (inspectRecord?.id === promoteTarget.id) {
          setInspectRecord(promoted);
        }
      }
      setPromoteTarget(null);
      await loadData();
    } catch (err) {
      setPromoteError(err);
    } finally {
      setPromotingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">CSV Data Imports</h1>
          <p className="text-xs text-ink-muted">
            Two-step upload, validation &amp; permanent SHA-256 retention for NADRA &amp; ECP datasets.
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} onClick={() => void loadData()} loading={loading}>
          Refresh
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard label="Total Retained CSVs" value={summary?.total_imports ?? 0} icon={<Layers />} tone="brand" />
        <KpiStatCard label="Validated (Ready)" value={summary?.validated_imports ?? 0} icon={<FileSpreadsheet />} tone="teal" />
        <KpiStatCard label="Promoted" value={summary?.promoted_imports ?? 0} icon={<CheckCircle2 />} tone="brand" />
        <KpiStatCard label="Failed Validation" value={summary?.failed_imports ?? 0} icon={<FileWarning />} tone="crimson" />
      </div>

      {/* Upload Form (Election Manager & above) */}
      {canManage ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upload &amp; Validate CSV</CardTitle>
              <CardDescription>
                Only .csv files are accepted. Files are permanently retained on disk with SHA-256 checksums.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="import-type" className="block text-xs font-medium text-ink-secondary">
                    Dataset Type
                  </label>
                  <select
                    id="import-type"
                    value={importType}
                    onChange={(e) => setImportType(e.target.value as DataImportType)}
                    className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
                  >
                    {IMPORT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="import-election" className="block text-xs font-medium text-ink-secondary">
                    Target Election {selectedTypeMeta?.needsElection ? "*" : "(Optional)"}
                  </label>
                  <select
                    id="import-election"
                    value={selectedElection}
                    onChange={(e) => setSelectedElection(e.target.value)}
                    className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
                  >
                    <option value="">None / Global</option>
                    {elections.map((el) => (
                      <option key={el.id} value={el.id}>
                        {el.code} — {el.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="import-file" className="block text-xs font-medium text-ink-secondary">
                    CSV File *
                  </label>
                  <input
                    ref={fileInputRef}
                    id="import-file"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      const err = file ? validateCsvFile(file) : null;
                      setFileError(err);
                      setSelectedFile(err ? null : file);
                    }}
                    className="ds-focus block h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-2.5 py-1.5 text-xs text-ink file:mr-2 file:rounded-[4px] file:border-0 file:bg-brand-soft file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-brand"
                  />
                  {fileError ? <p className="text-[11px] font-medium text-danger">{fileError}</p> : null}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="import-notes" className="block text-xs font-medium text-ink-secondary">
                    Audit Note
                  </label>
                  <input
                    id="import-notes"
                    type="text"
                    maxLength={250}
                    placeholder="e.g. Q4 NADRA update"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value.slice(0, 250))}
                    className="ds-focus h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-card px-3 text-xs text-ink"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download />}
                  onClick={() => {
                    if (selectedTypeMeta) {
                      downloadCsvTemplate(selectedTypeMeta);
                      toast.success(`Downloaded ${selectedTypeMeta.value.toLowerCase()}_template.csv`);
                    }
                  }}
                >
                  Download Sample CSV Template
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  leftIcon={<Upload />}
                  loading={uploading}
                  disabled={!selectedFile || Boolean(fileError) || (Boolean(selectedTypeMeta?.needsElection) && !selectedElection)}
                >
                  Upload &amp; Validate CSV
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Error Banner */}
      {errorText ? (
        <div role="alert" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger">
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      ) : null}

      {/* Retained Imports Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div>
              <CardTitle>Retained Import Ledger</CardTitle>
              <CardDescription>{totalCount} immutable CSV record(s) archived</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by type"
                value={filterType}
                onChange={(e) => {
                  setPage(1);
                  setFilterType(e.target.value);
                }}
                className="ds-focus h-8 rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 text-xs text-ink"
              >
                <option value="">All Types</option>
                {IMPORT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.value}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={filterStatus}
                onChange={(e) => {
                  setPage(1);
                  setFilterStatus(e.target.value);
                }}
                className="ds-focus h-8 rounded-[var(--radius-control)] border border-hairline bg-card px-2.5 text-xs text-ink"
              >
                <option value="">All Statuses</option>
                <option value="VALIDATED">Validated</option>
                <option value="PROMOTED">Promoted</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {imports.length === 0 ? (
            <EmptyState
              icon={<FileSpreadsheet />}
              title="No CSV imports found"
              description="Upload a NADRA citizen list or ECP electoral setup CSV above to begin."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline text-[11px] font-medium text-ink-muted">
                    <th className="py-2.5 pr-3">File &amp; Type</th>
                    <th className="py-2.5 pr-3">Election</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Rows (Valid / Err)</th>
                    <th className="py-2.5 pr-3">SHA-256</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {imports.map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => void openInspector(rec, rec.error_rows > 0 ? "errors" : "details")}
                      className="cursor-pointer transition-colors hover:bg-subtle/60"
                    >
                      <td className="py-3 pr-3">
                        <div className="font-medium text-ink">{rec.original_filename}</div>
                        <div className="text-[11px] text-ink-muted">{rec.import_type}</div>
                      </td>
                      <td className="py-3 pr-3 text-ink-secondary tabular-nums">{rec.election_code ?? "Global"}</td>
                      <td className="py-3 pr-3">
                        <Badge tone={importStatusTone(rec.status)}>{rec.status}</Badge>
                      </td>
                      <td className="py-3 pr-3 tabular-nums">
                        <span className="font-medium text-ink">{rec.total_rows}</span>{" "}
                        <span className="text-success">({rec.valid_rows} ok</span>
                        {rec.error_rows > 0 ? <span className="text-danger"> / {rec.error_rows} err</span> : null}
                        <span className="text-ink-muted">)</span>
                      </td>
                      <td className="py-3 pr-3" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1 tabular-nums text-ink-muted">
                          <span>{rec.file_sha256.slice(0, 12)}…</span>
                          <CopyButton value={rec.file_sha256} label="Copy SHA-256" />
                        </div>
                      </td>
                      <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Eye />}
                            onClick={() => void openInspector(rec, rec.error_rows > 0 ? "errors" : "staging")}
                          >
                            Inspect
                          </Button>
                          {canManage && rec.status === "VALIDATED" && rec.error_rows === 0 ? (
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon={<Rocket />}
                              loading={promotingId === rec.id}
                              onClick={() => {
                                setPromoteError(null);
                                setPromoteTarget(rec);
                              }}
                            >
                              Promote
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Row Details, Errors & Staging Preview Drawer */}
      <Drawer
        open={Boolean(inspectRecord)}
        onOpenChange={(open) => {
          if (!open) {
            setInspectRecord(null);
            setInspectError(null);
          }
        }}
        size="lg"
        title={inspectRecord ? inspectRecord.original_filename : "Import Details"}
        description={
          inspectRecord
            ? `${inspectRecord.import_type} • ${inspectRecord.total_rows} total rows • ${inspectRecord.error_rows} error(s)`
            : undefined
        }
        footer={
          inspectRecord && canManage && inspectRecord.status === "VALIDATED" && inspectRecord.error_rows === 0 ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Rocket />}
              loading={promotingId === inspectRecord.id}
              onClick={() => {
                setPromoteError(null);
                setPromoteTarget(inspectRecord);
              }}
            >
              Promote to Production
            </Button>
          ) : undefined
        }
      >
        {inspectRecord ? (
          <div className="space-y-4">
            <ErrorBanner error={inspectError} />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={inspectTab === "details" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setInspectTab("details")}
              >
                Metadata
              </Button>
              <Button
                variant={inspectTab === "errors" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setInspectTab("errors")}
              >
                Row Errors ({rowErrors.length})
              </Button>
              <Button
                variant={inspectTab === "staging" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setInspectTab("staging")}
              >
                Staged Preview ({stagingRows.length})
              </Button>
            </div>

            {inspectTab === "details" ? (
              <dl className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">Status</dt>
                  <dd className="mt-1">
                    <Badge tone={importStatusTone(inspectRecord.status)}>{inspectRecord.status}</Badge>
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">Dataset Type</dt>
                  <dd className="mt-0.5 font-medium text-ink">{inspectRecord.import_type}</dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">Target Election</dt>
                  <dd className="mt-0.5 font-medium text-ink tabular-nums">{inspectRecord.election_code ?? "Global"}</dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">File Size</dt>
                  <dd className="mt-0.5 font-medium text-ink tabular-nums">
                    {inspectRecord.file_size_bytes.toLocaleString()} bytes
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">Row Summary</dt>
                  <dd className="mt-0.5 font-medium text-ink tabular-nums">
                    {inspectRecord.total_rows} total · {inspectRecord.valid_rows} valid · {inspectRecord.error_rows} errors ·{" "}
                    {inspectRecord.promoted_rows} promoted
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">Uploaded / Promoted</dt>
                  <dd className="mt-0.5 font-medium text-ink tabular-nums">
                    {formatInspectorDate(inspectRecord.created_at)}
                    {inspectRecord.promoted_at ? ` · Promoted ${formatInspectorDate(inspectRecord.promoted_at)}` : ""}
                  </dd>
                </div>
                <div className="sm:col-span-2 rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">SHA-256 Checksum</dt>
                  <dd className="mt-0.5 flex items-center justify-between gap-2 break-all font-medium text-ink tabular-nums">
                    <span>{inspectRecord.file_sha256}</span>
                    <CopyButton value={inspectRecord.file_sha256} label="Copy SHA-256" />
                  </dd>
                </div>
                <div className="sm:col-span-2 rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                  <dt className="text-[11px] text-ink-muted">Retained Server Path</dt>
                  <dd className="mt-0.5 break-all font-medium text-ink tabular-nums">
                    {inspectRecord.stored_file_path}
                  </dd>
                </div>
                {inspectRecord.notes ? (
                  <div className="sm:col-span-2 rounded-[var(--radius-control)] border border-hairline bg-subtle/30 px-3 py-2">
                    <dt className="text-[11px] text-ink-muted">Audit Note</dt>
                    <dd className="mt-0.5 font-medium text-ink">{inspectRecord.notes}</dd>
                  </div>
                ) : null}
              </dl>
            ) : inspectLoading ? (
              <div className="py-8 text-center text-xs text-ink-muted">Loading rows...</div>
            ) : inspectTab === "errors" ? (
              rowErrors.length === 0 ? (
                <div className="rounded-[var(--radius-control)] border border-success-border bg-success-soft p-4 text-xs text-success">
                  Zero validation errors. This CSV is clean and safe to promote.
                </div>
              ) : (
                <div className="space-y-2">
                  {rowErrors.map((err) => (
                    <div
                      key={err.id}
                      className="rounded-[var(--radius-control)] border border-danger-border bg-danger-soft/50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-medium text-danger">
                        <span>
                          Row {err.row_number} • {err.field_name || "row"}
                        </span>
                        <Badge tone="crimson">{err.error_code}</Badge>
                      </div>
                      <p className="mt-1 text-ink-secondary">{err.message}</p>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-2">
                {stagingRows.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-[var(--radius-control)] border border-hairline bg-subtle/40 p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium text-ink tabular-nums">Row {row.row_number}</span>
                      <Badge tone={row.is_valid ? "emerald" : "crimson"}>{row.is_valid ? "Valid" : "Invalid"}</Badge>
                    </div>
                    <pre className="overflow-x-auto text-[11px] text-ink-secondary">
                      {JSON.stringify(row.raw_payload, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Drawer>

      {/* Themed Confirm Dialog: Promote CSV Import (F2-85) */}
      <ConfirmDialog
        open={Boolean(promoteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPromoteTarget(null);
            setPromoteError(null);
          }
        }}
        title="Promote Validated CSV to Production"
        description="Atomically writes all validated staging rows into live database tables."
        details={
          promoteTarget ? (
            <span>
              Promote <strong>{promoteTarget.valid_rows}</strong> validated row(s) from{" "}
              <strong>{promoteTarget.original_filename}</strong> ({promoteTarget.import_type})
              {promoteTarget.election_code ? ` into election ${promoteTarget.election_code}` : ""}?
            </span>
          ) : null
        }
        confirmLabel="Confirm & Promote"
        tone="brand"
        loading={Boolean(promoteTarget && promotingId === promoteTarget.id)}
        error={promoteError}
        onConfirm={confirmPromote}
      />
    </div>
  );
}
