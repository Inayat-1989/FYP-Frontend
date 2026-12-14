import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  className?: string;
}

export interface DataTableProps<T> {
  columns: Array<DataTableColumn<T>>;
  data: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  toolbar?: ReactNode;
  emptyState?: ReactNode;
  pageSizeOptions?: number[];
  initialPageSize?: number;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  toolbar,
  emptyState,
  pageSizeOptions = [10, 25, 50, 100],
  initialPageSize = 10,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  function toggleSort(col: DataTableColumn<T>) {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
  }

  const sorted = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return data;
    const extractor = col.sortValue;
    return [...data].sort((a, b) => {
      const av = extractor(a);
      const bv = extractor(b);
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [columns, data, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const clampedPage = Math.min(page, totalPages);
  const visibleRows = sorted.slice((clampedPage - 1) * pageSize, clampedPage * pageSize);

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-card shadow-[var(--shadow-card)]">
      {toolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3">
          {toolbar}
        </div>
      ) : null}

      {sorted.length === 0 && emptyState ? (
        <div className="p-6">{emptyState}</div>
      ) : (
        <>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  {columns.map((col) => {
                    const isSorted = sortKey === col.key;
                    return (
                      <th
                        key={col.key}
                        className={cn(
                          "border-b border-hairline px-4 py-2.5 whitespace-nowrap select-none",
                          col.align === "right" && "text-right",
                          col.align === "center" && "text-center",
                          col.sortable && "cursor-pointer hover:text-ink",
                        )}
                        onClick={() => toggleSort(col)}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span>{col.header}</span>
                          {col.sortable ? (
                            isSorted ? (
                              sortDir === "asc" ? (
                                <ArrowUp className="size-3 text-brand" />
                              ) : (
                                <ArrowDown className="size-3 text-brand" />
                              )
                            ) : (
                              <ArrowUpDown className="size-3 opacity-45" />
                            )
                          ) : null}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {visibleRows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      "transition-colors duration-100",
                      onRowClick ? "cursor-pointer hover:bg-subtle/70" : "hover:bg-subtle/40",
                    )}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          "px-4 py-3 text-ink",
                          col.align === "right" && "text-right",
                          col.align === "center" && "text-center",
                          col.className,
                        )}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle/40 px-4 py-2.5 text-xs text-ink-secondary">
            <div className="flex items-center gap-2">
              <span className="tabular-nums">
                Showing{" "}
                <strong className="text-ink">
                  {(clampedPage - 1) * pageSize + 1}–{Math.min(clampedPage * pageSize, sorted.length)}
                </strong>{" "}
                of <strong className="text-ink">{sorted.length}</strong>
              </span>
              <span className="text-hairline">|</span>
              <label className="inline-flex items-center gap-1.5">
                <span>Rows</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="ds-focus rounded-[var(--radius-xs)] border border-hairline bg-card px-1.5 py-0.5 font-mono text-xs text-ink"
                >
                  {pageSizeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="icon-sm"
                disabled={clampedPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft />
              </Button>
              <span className="px-2 font-mono text-xs tabular-nums">
                {clampedPage} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="icon-sm"
                disabled={clampedPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
