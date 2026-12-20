'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  className?: string;
}

export interface TableFilter {
  key: string;
  label: string;
  options: Array<{ label: string; value: string }>;
}

export interface DemoTableProps<T extends Record<string, unknown>> {
  tableId: string;
  rows: T[];
  columns: Array<Column<T>>;
  searchKeys: Array<keyof T & string>;
  filters?: TableFilter[];
  initialQuery?: string;
  pageSize?: number;
  emptyLabel?: string;
}

/** Client table with TanStack Query-powered search/filter and pagination over demonstration data. */
export function DemoTable<T extends Record<string, unknown>>({
  tableId,
  rows,
  columns,
  searchKeys,
  filters = [],
  initialQuery = '',
  pageSize = 10,
  emptyLabel = 'No matching records',
}: DemoTableProps<T>) {
  const [search, setSearch] = useState(initialQuery);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);

  const { data: filtered = [], isFetching } = useQuery({
    queryKey: ['admin-table', tableId, search, filterValues],
    queryFn: async () => {
      const needle = search.trim().toLowerCase();
      return rows.filter((row) => {
        if (needle) {
          const haystack = searchKeys.map((key) => String(row[key] ?? '')).join(' ').toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        for (const [key, value] of Object.entries(filterValues)) {
          if (value && String(row[key as keyof T] ?? '').toLowerCase() !== value.toLowerCase()) return false;
        }
        return true;
      });
    },
    placeholderData: (previous) => previous ?? rows,
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = useMemo(() => filtered.slice(safePage * pageSize, safePage * pageSize + pageSize), [filtered, pageSize, safePage]);
  const hasActiveFilters = Boolean(search.trim()) || Object.values(filterValues).some(Boolean);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 md:px-5">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            placeholder="Search…"
            aria-label={`Search ${tableId}`}
            className="admin-input w-full pl-8"
          />
        </div>
        {filters.map((filter) => (
          <select
            key={filter.key}
            aria-label={filter.label}
            value={filterValues[filter.key] ?? ''}
            onChange={(event) => {
              setFilterValues((current) => ({ ...current, [filter.key]: event.target.value }));
              setPage(0);
            }}
            className="admin-input min-w-[130px]"
          >
            <option value="">All {filter.label.toLowerCase()}</option>
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ))}
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilterValues({});
              setPage(0);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-medium text-secondary transition hover:text-ink"
          >
            <RotateCcw size={13} /> Reset
          </button>
        ) : null}
        <span className="ml-auto text-[11px] text-muted" aria-live="polite">
          {isFetching ? 'Updating…' : `${filtered.length} record${filtered.length === 1 ? '' : 's'}`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-line bg-surface2/60">
              {columns.map((column) => (
                <th key={column.key} scope="col" className={`whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted md:px-5 ${column.className ?? ''}`}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-5 py-10 text-center text-sm text-muted">
                  {emptyLabel}
                </td>
              </tr>
            ) : (
              pageRows.map((row, rowIndex) => (
                <tr key={String(row.id ?? rowIndex)} className="border-b border-line last:border-b-0 hover:bg-surface2/40">
                  {columns.map((column) => (
                    <td key={column.key} className={`px-4 py-3 align-middle text-secondary md:px-5 ${column.className ?? ''}`}>
                      {column.render ? column.render(row) : String(row[column.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted md:px-5">
          <span>
            Page {safePage + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={safePage === 0}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface2 text-secondary disabled:opacity-40"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
              disabled={safePage >= totalPages - 1}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface2 text-secondary disabled:opacity-40"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
