import { apiRequest, buildQueryString, type PaginatedResponse } from "@/api/client";

export type DataImportType =
  | "NADRA_CITIZENS"
  | "CONSTITUENCIES"
  | "BLOCK_MAPPINGS"
  | "PARTIES"
  | "CANDIDATES"
  | "POLLING_STATIONS"
  | "SERIAL_RANGES";

export type DataImportStatus = "UPLOADED" | "VALIDATED" | "FAILED" | "PROMOTED";

export interface DataImportRecord {
  id: string;
  import_type: DataImportType;
  election: string | null;
  election_code: string | null;
  original_filename: string;
  stored_file_path: string;
  file_sha256: string;
  file_size_bytes: number;
  status: DataImportStatus;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  promoted_rows: number;
  promoted_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  created_by_username: string | null;
}

export interface ImportRowErrorRecord {
  id: string;
  row_number: number;
  field_name: string;
  error_code: string;
  message: string;
  created_at: string;
}

export interface ImportStagingRowRecord {
  id: string;
  row_number: number;
  raw_payload: Record<string, unknown>;
  is_valid: boolean;
  created_at: string;
}

export interface ImportsSummary {
  generated_at: string;
  total_imports: number;
  validated_imports: number;
  failed_imports: number;
  promoted_imports: number;
  imports_by_type: Array<{ import_type: string; count: number }>;
}

export function fetchImportsSummary(): Promise<ImportsSummary> {
  return apiRequest<ImportsSummary>("/imports/summary/", { method: "GET" });
}

export function fetchDataImports(params: {
  page?: number;
  page_size?: number;
  import_type?: string;
  status?: string;
  election?: string;
  search?: string;
  ordering?: string;
} = {}): Promise<PaginatedResponse<DataImportRecord>> {
  const qs = buildQueryString(params);
  return apiRequest<PaginatedResponse<DataImportRecord>>(`/imports/${qs}`, { method: "GET" });
}

export function uploadCsvImport(payload: {
  import_type: DataImportType;
  election?: string | null;
  file?: File | null;
  filename?: string;
  csv_content?: string;
  notes?: string;
}): Promise<DataImportRecord> {
  if (payload.file) {
    const formData = new FormData();
    formData.append("import_type", payload.import_type);
    if (payload.election) {
      formData.append("election", payload.election);
    }
    formData.append("file", payload.file);
    if (payload.notes) {
      formData.append("notes", payload.notes);
    }
    return apiRequest<DataImportRecord>("/imports/upload/", {
      method: "POST",
      body: formData,
    });
  }

  return apiRequest<DataImportRecord>("/imports/upload/", {
    method: "POST",
    body: JSON.stringify({
      import_type: payload.import_type,
      election: payload.election || null,
      filename: payload.filename || "upload.csv",
      csv_content: payload.csv_content || "",
      notes: payload.notes || "",
    }),
  });
}

export function fetchImportErrors(
  importId: string,
  params: { page?: number; page_size?: number } = {},
): Promise<PaginatedResponse<ImportRowErrorRecord>> {
  const qs = buildQueryString(params);
  return apiRequest<PaginatedResponse<ImportRowErrorRecord>>(`/imports/${importId}/errors/${qs}`, {
    method: "GET",
  });
}

export function fetchImportStagingRows(
  importId: string,
  params: { page?: number; page_size?: number } = {},
): Promise<PaginatedResponse<ImportStagingRowRecord>> {
  const qs = buildQueryString(params);
  return apiRequest<PaginatedResponse<ImportStagingRowRecord>>(`/imports/${importId}/staging-rows/${qs}`, {
    method: "GET",
  });
}

export function promoteDataImport(importId: string): Promise<DataImportRecord> {
  return apiRequest<DataImportRecord>(`/imports/${importId}/promote/`, {
    method: "POST",
  });
}
