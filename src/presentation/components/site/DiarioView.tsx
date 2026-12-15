import React, { useMemo, useState } from 'react';
import {
  DIARIO_BOOKS,
  DiarioBookId,
  DomesticSiteDataset,
  LedgerRow,
  selectDiarioRows,
} from '../../../application/site/SiteAnalyticsSelectors';
import {
  PeriodFilterState,
  formatDateShort,
  resolvePeriodRange,
} from '../../../domain/shared/PeriodFilter';
import { PeriodFilterBar } from './PeriodFilterBar';
import { SiteColumn, SiteSortableTable, formatArs } from './SitePrimitives';

interface DiarioViewProps {
  book: DiarioBookId;
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onNewTransaction: () => void;
  onOpenAdjustment: () => void;
}

export const DiarioView: React.FC<DiarioViewProps> = ({
  book,
  dataset,
  periodFilter,
  onApplyPeriod,
  onNewTransaction,
  onOpenAdjustment,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const bookMeta = DIARIO_BOOKS.find((b) => b.id === book) ?? DIARIO_BOOKS[0];
  const periodInfo = useMemo(() => resolvePeriodRange(periodFilter), [periodFilter]);

  const rows = useMemo(() => selectDiarioRows(dataset, book), [dataset, book]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.concept.toLowerCase().includes(q) ||
        r.account.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q)
    );
  }, [rows, searchQuery]);

  const columns: SiteColumn<LedgerRow>[] = [
    { key: 'date', label: 'Fecha', sortValue: (r) => r.date, render: (r) => formatDateShort(r.date) },
    { key: 'concept', label: 'Concepto', sortValue: (r) => r.concept, render: (r) => r.concept },
    { key: 'account', label: 'Cuenta', sortValue: (r) => r.account, render: (r) => r.account },
    {
      key: 'debit',
      label: 'Debe',
      align: 'right',
      sortValue: (r) => r.debit,
      render: (r) => <span className="text-[var(--green)]">{r.debit ? formatArs(r.debit) : '—'}</span>,
    },
    {
      key: 'credit',
      label: 'Haber',
      align: 'right',
      sortValue: (r) => r.credit,
      render: (r) => <span className="text-[var(--red)]">{r.credit ? formatArs(r.credit) : '—'}</span>,
    },
    {
      key: 'balance',
      label: 'Saldo',
      align: 'right',
      sortValue: (r) => r.balance,
      render: (r) => <span className="font-medium">{formatArs(r.balance)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            Diario · {periodInfo.label}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            {bookMeta.label}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAdjustment}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
          >
            Ajustar saldo
          </button>
          <button
            type="button"
            onClick={onNewTransaction}
            className="rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
          >
            + Nuevo movimiento
          </button>
        </div>
      </header>

      <PeriodFilterBar
        filter={periodFilter}
        onApply={onApplyPeriod}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <SiteSortableTable
        rows={filteredRows}
        columns={columns}
        getRowKey={(r) => r.id}
        initialSortKey="date"
        initialSortDir="desc"
        emptyMessage={`Sin movimientos en ${bookMeta.label} para el período seleccionado.`}
      />
    </div>
  );
};
