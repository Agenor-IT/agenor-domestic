import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Eye, Pencil, RefreshCw, Search, Trash2, X } from 'lucide-react';
import {
  DIARIO_BOOKS,
  DiarioBookId,
  DomesticSiteDataset,
  LedgerRow,
  isTaxOrPerception,
  selectDiarioRows,
} from '../../../application/site/SiteAnalyticsSelectors';
import type { DomJournalEntryDTO } from '../../../domain/repositories/IAccountingRepository';
import {
  PeriodFilterState,
  formatDateShort,
  resolvePeriodRange,
} from '../../../domain/shared/PeriodFilter';
import type { TransactionItem } from '../TransactionsPanel';
import { PeriodFilterBar } from './PeriodFilterBar';
import { SiteColumn, SiteSortableTable, formatArs, formatUsd } from './SitePrimitives';

interface DiarioViewProps {
  book: DiarioBookId;
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onNewTransaction: () => void;
  onOpenAdjustment: () => void;
  onOpenTransfer?: () => void;
  onOpenUsdExchange?: () => void;
  onViewTransaction: (tx: TransactionItem) => void;
  onEditTransaction: (tx: TransactionItem) => void;
  onDeleteTransaction: (txId: string) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  presetFilter?: { category?: string; search?: string; onlyTax?: boolean } | null;
  onClearPresetFilter?: () => void;
}

const READONLY_TOOLTIP = 'Solo lectura: asiento contable / anulación (partida doble)';

export const DiarioView: React.FC<DiarioViewProps> = ({
  book,
  dataset,
  periodFilter,
  onApplyPeriod,
  onNewTransaction,
  onOpenAdjustment,
  onOpenTransfer,
  onOpenUsdExchange,
  onViewTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onRefresh,
  isRefreshing = false,
  presetFilter,
  onClearPresetFilter,
}) => {
  const [searchQuery, setSearchQuery] = useState(presetFilter?.search ?? '');
  const [inspectEntry, setInspectEntry] = useState<DomJournalEntryDTO | null>(null);

  useEffect(() => {
    if (presetFilter?.search !== undefined) {
      setSearchQuery(presetFilter.search);
    } else if (!presetFilter) {
      setSearchQuery('');
    }
  }, [presetFilter]);
  const bookMeta = DIARIO_BOOKS.find((b) => b.id === book) ?? DIARIO_BOOKS[0];
  const periodInfo = useMemo(() => resolvePeriodRange(periodFilter), [periodFilter]);
  const isUsdBook =
    book === 'bancos-usd' ||
    book === 'tarjetas-usd' ||
    book === 'egresos-usd' ||
    book === 'deudas-usd' ||
    book === 'creditos-usd';
  const formatBookAmount = isUsdBook ? formatUsd : formatArs;

  const txById = useMemo(
    () => new Map(dataset.transactions.map((tx) => [tx.id, tx])),
    [dataset.transactions]
  );
  const entryById = useMemo(
    () =>
      new Map(
        dataset.journalEntries
          .filter((e): e is DomJournalEntryDTO & { id: number } => typeof e.id === 'number')
          .map((e) => [e.id, e])
      ),
    [dataset.journalEntries]
  );
  const accountById = useMemo(
    () => new Map(dataset.accounts.map((a) => [a.id, a])),
    [dataset.accounts]
  );

  const rows = useMemo(() => selectDiarioRows(dataset, book), [dataset, book]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const catNorm = presetFilter?.category?.trim().toLowerCase();
    const onlyTax = Boolean(presetFilter?.onlyTax);
    if (!q && !catNorm && !onlyTax) return rows;
    return rows.filter((r) => {
      if (catNorm && (r.category || '').trim().toLowerCase() !== catNorm) {
        return false;
      }
      if (
        onlyTax &&
        !isTaxOrPerception(r.category || '') &&
        !isTaxOrPerception(r.concept)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.concept.toLowerCase().includes(q) ||
        r.account.toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, presetFilter]);

  const hasCustomQuery = Boolean(
    searchQuery.trim() || presetFilter?.category || presetFilter?.onlyTax
  );

  const querySummary = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    for (const r of filteredRows) {
      totalDebit += r.debit;
      totalCredit += r.credit;
    }
    const isCreditNormal =
      book === 'tarjetas' ||
      book === 'tarjetas-usd' ||
      book === 'ingresos' ||
      book === 'deudas' ||
      book === 'deudas-usd';
    const netQuery = isCreditNormal ? totalCredit - totalDebit : totalDebit - totalCredit;
    const accountBalance = hasCustomQuery
      ? netQuery
      : rows.length > 0
      ? rows[rows.length - 1].balance
      : 0;
    return { totalDebit, totalCredit, accountBalance };
  }, [filteredRows, rows, hasCustomQuery, book]);

  const handleViewRow = (row: LedgerRow) => {
    if (row.transactionId) {
      const tx = txById.get(row.transactionId);
      if (tx) {
        onViewTransaction(tx);
        return;
      }
    }
    if (row.journalEntryId != null) {
      const entry = entryById.get(row.journalEntryId);
      if (entry) {
        setInspectEntry(entry);
      }
    }
  };

  const columns: SiteColumn<LedgerRow>[] = [
    {
      key: 'date',
      label: 'Fecha',
      sortValue: (r) =>
        Number((r.date || '0000-00-00').slice(0, 10).replace(/-/g, '')) * 1_000_000 + (r.entryNumber ?? 0),
      render: (r) => formatDateShort(r.date),
    },
    { key: 'concept', label: 'Concepto', sortValue: (r) => r.concept, render: (r) => r.concept },
    { key: 'account', label: 'Cuenta', sortValue: (r) => r.account, render: (r) => r.account },
    {
      key: 'debit',
      label: 'Debe',
      align: 'right',
      sortValue: (r) => r.debit,
      render: (r) => <span className="text-[var(--green)]">{r.debit ? formatBookAmount(r.debit) : '—'}</span>,
    },
    {
      key: 'credit',
      label: 'Haber',
      align: 'right',
      sortValue: (r) => r.credit,
      render: (r) => <span className="text-[var(--red)]">{r.credit ? formatBookAmount(r.credit) : '—'}</span>,
    },
    {
      key: 'balance',
      label: 'Saldo',
      align: 'right',
      sortValue: (r) => r.balance,
      render: (r) => <span className="font-medium">{formatBookAmount(r.balance)}</span>,
    },
    {
      key: 'actions',
      label: 'Acciones',
      align: 'right',
      render: (r) => {
        const tx = r.transactionId ? txById.get(r.transactionId) : undefined;
        const entry = r.journalEntryId != null ? entryById.get(r.journalEntryId) : undefined;
        const canMutate = Boolean(r.canMutate && tx);
        const canView = Boolean(tx || entry);
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => entry && setInspectEntry(entry)}
              disabled={!entry}
              title={entry ? 'Ver asiento contable (partida doble)' : 'Sin asiento contable vinculado'}
              aria-label="Ver asiento contable"
              className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--navy)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <BookOpen className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleViewRow(r)}
              disabled={!canView}
              title={canView ? 'Ver detalle del movimiento / asiento' : 'Detalle no disponible'}
              aria-label="Ver detalle"
              className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--navy)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => tx && onEditTransaction(tx)}
              disabled={!canMutate}
              title={canMutate ? 'Editar movimiento (revierte y reimputa asiento)' : READONLY_TOOLTIP}
              aria-label="Editar movimiento"
              className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => tx && onDeleteTransaction(tx.id)}
              disabled={!canMutate}
              title={canMutate ? 'Anular movimiento (genera contra-asiento)' : READONLY_TOOLTIP}
              aria-label="Anular movimiento"
              className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--red)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  const inspectTotals = useMemo(() => {
    if (!inspectEntry) return { debit: 0, credit: 0 };
    return inspectEntry.lines.reduce(
      (acc, l) => ({ debit: acc.debit + l.debit, credit: acc.credit + l.credit }),
      { debit: 0, credit: 0 }
    );
  }, [inspectEntry]);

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
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Actualizar movimientos de la tabla sin recargar la página"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          )}
          {onOpenTransfer && (
            <button
              type="button"
              onClick={onOpenTransfer}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
            >
              Transferir
            </button>
          )}
          {onOpenUsdExchange && (
            <button
              type="button"
              onClick={onOpenUsdExchange}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
            >
              USD
            </button>
          )}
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
        hideSearch
        rightSlot={
          <>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 min-w-[125px]">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--muted)]">Total Debe</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--green)]">
                {formatBookAmount(querySummary.totalDebit)}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 min-w-[125px]">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--muted)]">Total Haber</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--red)]">
                {formatBookAmount(querySummary.totalCredit)}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 min-w-[135px]">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--muted)]">
                {hasCustomQuery ? 'Saldo consulta' : 'Saldo cuenta'}
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text)]">
                {formatBookAmount(querySummary.accountBalance)}
              </p>
            </div>
          </>
        }
      />

      <SiteSortableTable
        rows={filteredRows}
        columns={columns}
        getRowKey={(r) => r.id}
        initialSortKey="date"
        initialSortDir="desc"
        emptyMessage={`Sin movimientos en ${bookMeta.label} para el período seleccionado.`}
        headerSlot={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--muted)]">
                {filteredRows.length} {filteredRows.length === 1 ? 'movimiento' : 'movimientos'} · {periodInfo.label}
              </span>
              {presetFilter?.category && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] font-medium text-[#a2baff]">
                  <span>Categoría: {presetFilter.category}</span>
                  {onClearPresetFilter && (
                    <button
                      type="button"
                      aria-label="Quitar filtro de categoría"
                      onClick={onClearPresetFilter}
                      className="hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              )}
              {presetFilter?.onlyTax && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] font-medium text-[#a2baff]">
                  <span>Solo impuestos</span>
                  {onClearPresetFilter && (
                    <button
                      type="button"
                      aria-label="Quitar filtro de impuestos"
                      onClick={onClearPresetFilter}
                      className="hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              )}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
              <input
                id="diario-table-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar en esta pantalla (ej. combustible)"
                className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        }
      />

      {inspectEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="diario-entry-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="site-card w-full max-w-2xl overflow-hidden shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-5 py-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
                  Asiento #{inspectEntry.entryNumber} · Partida Doble
                </p>
                <h2 id="diario-entry-title" className="mt-0.5 text-base font-semibold text-[var(--text)]">
                  {inspectEntry.description}
                </h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Fecha: {formatDateShort(inspectEntry.entryDate)}
                  {inspectEntry.referenceId ? ` · Ref: ${inspectEntry.referenceId}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectEntry(null)}
                aria-label="Cerrar detalle de asiento"
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="site-table-wrap">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                      <th className="px-3.5 py-2 text-left">Cuenta</th>
                      <th className="px-3.5 py-2 text-left">Detalle</th>
                      <th className="px-3.5 py-2 text-right">Debe</th>
                      <th className="px-3.5 py-2 text-right">Haber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectEntry.lines.map((line, i) => {
                      const acc = accountById.get(line.accountId);
                      return (
                        <tr key={line.id ?? i} className="border-b border-[var(--line)] last:border-b-0">
                          <td className="px-3.5 py-2 text-[var(--text)]">
                            {acc ? `${acc.code} · ${acc.name}` : line.accountName || `Cuenta #${line.accountId}`}
                          </td>
                          <td className="px-3.5 py-2 text-xs text-[var(--muted)]">{line.memo || '—'}</td>
                          <td className="px-3.5 py-2 text-right tabular-nums text-[var(--green)]">
                            {line.debit ? formatArs(line.debit) : '—'}
                          </td>
                          <td className="px-3.5 py-2 text-right tabular-nums text-[var(--red)]">
                            {line.credit ? formatArs(line.credit) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t border-[var(--line)] bg-[var(--table-head,#202633)] font-semibold">
                      <td colSpan={2} className="px-3.5 py-2 text-xs uppercase text-[var(--muted)]">
                        Totales equilibrados
                      </td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-[var(--green)]">
                        {formatArs(inspectTotals.debit)}
                      </td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-[var(--red)]">
                        {formatArs(inspectTotals.credit)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectEntry(null)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
