import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Search, X } from 'lucide-react';

export function formatArs(value: number, showSign = false): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  if (value < 0) return `-$ ${formatted}`;
  if (showSign && value > 0) return `+$ ${formatted}`;
  return `$ ${formatted}`;
}

export function formatUsd(value: number): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return value < 0 ? `-USD ${formatted}` : `USD ${formatted}`;
}

export function formatPercent(value: number): string {
  return `${new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

export interface SiteColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sticky?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

interface SiteSortableTableProps<T> {
  rows: T[];
  columns: SiteColumn<T>[];
  getRowKey: (row: T, index: number) => string;
  emptyMessage?: string;
  searchPlaceholder?: string;
  searchMatcher?: (row: T, query: string) => boolean;
  initialSortKey?: string;
  initialSortDir?: 'asc' | 'desc';
  zebra?: boolean;
  rowClassName?: (row: T) => string;
  headerSlot?: React.ReactNode;
}

export function SiteSortableTable<T>({
  rows,
  columns,
  getRowKey,
  emptyMessage = 'Sin registros para el período seleccionado.',
  searchPlaceholder,
  searchMatcher,
  initialSortKey,
  initialSortDir = 'asc',
  zebra = false,
  rowClassName,
  headerSlot,
}: SiteSortableTableProps<T>) {
  const [localSearch, setLocalSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(initialSortKey ?? null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialSortDir);

  const filtered = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q || !searchMatcher) return rows;
    return rows.filter((row) => searchMatcher(row, q));
  }, [rows, localSearch, searchMatcher]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const getVal = col.sortValue;
    return [...filtered].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), 'es', { numeric: true });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir, columns]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-2.5">
      {searchPlaceholder && searchMatcher && (
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
          />
          {localSearch && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setLocalSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="site-table-wrap">
        {headerSlot && (
          <div className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-3.5 py-2.5">
            {headerSlot}
          </div>
        )}
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const alignRight = col.align === 'right';
                return (
                  <th
                    key={col.key}
                    className={`whitespace-nowrap px-3.5 py-2.5 ${
                      alignRight ? 'text-right' : 'text-left'
                    } ${col.sticky ? 'sticky left-0 z-10 bg-[var(--table-head,#202633)]' : ''}`}
                  >
                    {col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        title={
                          isSorted && sortDir === 'asc'
                            ? 'Ordenar de mayor a menor'
                            : 'Ordenar de menor a mayor'
                        }
                        className={`inline-flex items-center gap-1 hover:text-[var(--text)] ${
                          alignRight ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-[var(--navy)]" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-[var(--navy)]" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-6 text-center text-sm text-[var(--muted)]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              sorted.map((row, idx) => (
                <tr
                  key={getRowKey(row, idx)}
                  className={`border-b border-[var(--line)] last:border-b-0 transition-colors hover:bg-[var(--panel-hover,#20252f)] ${
                    zebra && idx % 2 === 1 ? 'bg-[var(--table-zebra,transparent)]' : ''
                  } ${rowClassName ? rowClassName(row) : ''}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3.5 py-2.5 ${
                        col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                      } ${col.sticky ? 'sticky left-0 z-10 bg-[var(--panel)] font-medium' : ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface SiteDetailsAccordionProps {
  id?: string;
  title: string;
  subtitle?: string;
  count?: number;
  defaultOpen?: boolean;
  isOpen?: boolean;
  onToggle?: (open: boolean) => void;
  children: React.ReactNode;
}

export const SiteDetailsAccordion: React.FC<SiteDetailsAccordionProps> = ({
  id,
  title,
  subtitle,
  count,
  defaultOpen = false,
  isOpen,
  onToggle,
  children,
}) => (
  <details
    id={id}
    open={isOpen !== undefined ? isOpen : defaultOpen}
    onToggle={onToggle ? (e) => onToggle(e.currentTarget.open) : undefined}
    className="group overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--panel)]"
  >
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[11px] group-open:rounded-b-none px-4 py-3 text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--panel-hover,#20252f)]">
      <div className="flex flex-wrap items-center gap-2">
        <span>{title}</span>
        {typeof count === 'number' && (
          <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-xs font-medium text-[var(--muted)] tabular-nums">
            {count}
          </span>
        )}
        {subtitle && <span className="text-xs font-normal text-[var(--muted)]">{subtitle}</span>}
      </div>
      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)] transition-transform group-open:rotate-180" />
    </summary>
    <div className="border-t border-[var(--line)] p-3.5 sm:p-4">{children}</div>
  </details>
);
