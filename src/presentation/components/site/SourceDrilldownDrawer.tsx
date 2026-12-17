import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronRight, ExternalLink, Eye, Filter, Search, X } from 'lucide-react';
import {
  DIARIO_BOOKS,
  DiarioBookId,
  DomesticSiteDataset,
  LedgerRow,
  isTaxOrPerception,
  selectDiarioRows,
} from '../../../application/site/SiteAnalyticsSelectors';
import { formatDateShort, formatMonthLabel } from '../../../domain/shared/PeriodFilter';
import type { TransactionItem } from '../TransactionsPanel';
import { SiteColumn, SiteSortableTable, formatArs, formatUsd } from './SitePrimitives';

export interface SourceBreakdownItem {
  id: string;
  concept: string;
  detail?: string;
  category?: string;
  date?: string;
  amount: number;
  currency?: 'ARS' | 'USD';
  transactionId?: string;
  subItems?: SourceBreakdownItem[];
  subItemsTitle?: string;
}

export interface SourceDrilldownRequest {
  title: string;
  subtitle?: string;
  book: DiarioBookId;
  month?: string;
  category?: string;
  search?: string;
  onlyTax?: boolean;
  sourceTab?: string;
  sourceTabLabel?: string;
  items?: SourceBreakdownItem[];
  sourceKindLabel?: string;
  currency?: 'ARS' | 'USD';
}

interface SourceDrilldownDrawerProps {
  request: SourceDrilldownRequest | null;
  dataset: DomesticSiteDataset;
  onClose: () => void;
  onOpenInDiario: (req: SourceDrilldownRequest) => void;
  onNavigateTab: (tab: string) => void;
  onViewTransaction: (tx: TransactionItem) => void;
}

const CREDIT_NORMAL_BOOKS = new Set<DiarioBookId>([
  'tarjetas',
  'tarjetas-usd',
  'ingresos',
  'deudas',
  'deudas-usd',
]);

const USD_BOOKS = new Set<DiarioBookId>([
  'bancos-usd',
  'tarjetas-usd',
  'egresos-usd',
  'deudas-usd',
  'creditos-usd',
]);

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const SourceDrilldownDrawer: React.FC<SourceDrilldownDrawerProps> = ({
  request,
  dataset,
  onClose,
  onOpenInDiario,
  onNavigateTab,
  onViewTransaction,
}) => {
  const [activeMonth, setActiveMonth] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeSearch, setActiveSearch] = useState('');
  const [activeOnlyTax, setActiveOnlyTax] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);

  useEffect(() => {
    if (!request) return;
    setActiveMonth(request.month ?? null);
    setActiveCategory(request.category ?? null);
    setActiveSearch(request.search ?? '');
    setActiveOnlyTax(Boolean(request.onlyTax));
    setLocalQuery('');
    setExpandedItemId(null);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [request, onClose]);

  const txById = useMemo(
    () => new Map(dataset.transactions.map((tx) => [tx.id, tx])),
    [dataset.transactions]
  );

  const isBreakdownMode = request?.items !== undefined;

  const filteredItems = useMemo(() => {
    if (!request?.items) return [];
    const qNorm = normalizeSearch(localQuery);
    if (!qNorm) return request.items;
    return request.items.filter((item) => {
      const hay = normalizeSearch(
        `${item.concept} ${item.detail || ''} ${item.category || ''} ${item.date || ''}`
      );
      return hay.includes(qNorm);
    });
  }, [request, localQuery]);

  const breakdownTotal = useMemo(
    () => filteredItems.reduce((sum, item) => sum + item.amount, 0),
    [filteredItems]
  );

  const scopedRows = useMemo(() => {
    if (!request || request.items !== undefined) return [];
    const scopedDataset: DomesticSiteDataset = {
      ...dataset,
      periodFilter: activeMonth
        ? { ...dataset.periodFilter, mode: 'mes', mesFiltro: activeMonth }
        : { ...dataset.periodFilter, mode: 'todos' },
    };
    const base = selectDiarioRows(scopedDataset, request.book);
    const catNorm = activeCategory ? activeCategory.trim().toLowerCase() : null;
    const reqSearchNorm = normalizeSearch(activeSearch);
    const qNorm = normalizeSearch(localQuery);

    return base.filter((row) => {
      if (catNorm && (row.category || '').trim().toLowerCase() !== catNorm) {
        return false;
      }
      if (
        activeOnlyTax &&
        !isTaxOrPerception(row.category || '') &&
        !isTaxOrPerception(row.concept)
      ) {
        return false;
      }
      if (reqSearchNorm) {
        const hay = normalizeSearch(`${row.concept} ${row.account} ${row.category || ''}`);
        if (!hay.includes(reqSearchNorm)) return false;
      }
      if (qNorm) {
        const hay = normalizeSearch(
          `${row.concept} ${row.account} ${row.category || ''} ${row.date}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });
  }, [request, dataset, activeMonth, activeCategory, activeOnlyTax, activeSearch, localQuery]);

  const book = request?.book ?? 'egresos';
  const resolvedCurrency = request?.currency ?? (USD_BOOKS.has(book) ? 'USD' : 'ARS');
  const formatAmount = resolvedCurrency === 'USD' ? formatUsd : formatArs;
  const isCreditNormal = CREDIT_NORMAL_BOOKS.has(book);

  const summary = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    for (const r of scopedRows) {
      totalDebit += r.debit;
      totalCredit += r.credit;
    }
    const net = isCreditNormal ? totalCredit - totalDebit : totalDebit - totalCredit;
    return { totalDebit, totalCredit, net };
  }, [scopedRows, isCreditNormal]);

  if (!request) return null;

  const bookMeta = DIARIO_BOOKS.find((b) => b.id === request.book) ?? DIARIO_BOOKS[0];
  const hasAnyItemDate = filteredItems.some((i) => Boolean(i.date));
  const hasAnyItemCategory = filteredItems.some((i) => Boolean(i.category));

  const breakdownColumns: SiteColumn<SourceBreakdownItem>[] = [
    ...(hasAnyItemDate
      ? [
          {
            key: 'date',
            label: 'Fecha',
            sortValue: (item: SourceBreakdownItem) => item.date || '',
            render: (item: SourceBreakdownItem) => (
              <span className="whitespace-nowrap text-xs text-[var(--muted)]">
                {item.date ? formatDateShort(item.date) : '—'}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'concept',
      label: 'Concepto',
      sortValue: (item) => item.concept,
      render: (item) =>
        item.subItems && item.subItems.length > 0 ? (
          <button
            type="button"
            onClick={() => setExpandedItemId((prev) => (prev === item.id ? null : item.id))}
            className="flex items-center gap-1.5 text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
          >
            {expandedItemId === item.id ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{item.concept}</span>
            <span className="rounded bg-[#1b2437] px-1.5 py-0.5 text-[10px] font-medium text-[#a2baff]">
              {item.subItems.length} mov.
            </span>
          </button>
        ) : (
          <span className="font-medium text-[var(--text)]">{item.concept}</span>
        ),
    },
    {
      key: 'detail',
      label: 'Detalle / Origen',
      sortValue: (item) => item.detail || '',
      render: (item) => (
        <span className="text-xs text-[var(--muted)]">{item.detail || '—'}</span>
      ),
    },
    ...(hasAnyItemCategory
      ? [
          {
            key: 'category',
            label: 'Categoría',
            sortValue: (item: SourceBreakdownItem) => item.category || '',
            render: (item: SourceBreakdownItem) =>
              item.category ? (
                <span className="rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--muted)] whitespace-nowrap">
                  {item.category}
                </span>
              ) : (
                <span className="text-xs text-[var(--muted)]">—</span>
              ),
          },
        ]
      : []),
    {
      key: 'amount',
      label: 'Importe',
      align: 'right',
      sortValue: (item) => item.amount,
      render: (item) => {
        const fmt = (item.currency ?? resolvedCurrency) === 'USD' ? formatUsd : formatArs;
        return (
          <span
            className={`font-semibold tabular-nums ${
              item.amount > 0
                ? 'text-[var(--green)]'
                : item.amount < 0
                ? 'text-[var(--red)]'
                : 'text-[var(--muted)]'
            }`}
          >
            {fmt(item.amount)}
          </span>
        );
      },
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (item) => {
        const tx = item.transactionId ? txById.get(item.transactionId) : undefined;
        if (!tx) return null;
        return (
          <button
            type="button"
            onClick={() => onViewTransaction(tx)}
            title="Ver detalle completo de la operación"
            aria-label="Ver operación"
            className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--navy)]"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        );
      },
    },
  ];

  const ledgerColumns: SiteColumn<LedgerRow>[] = [
    {
      key: 'date',
      label: 'Fecha',
      sortValue: (r) =>
        Number((r.date || '0000-00-00').slice(0, 10).replace(/-/g, '')) * 1_000_000 +
        (r.entryNumber ?? 0),
      render: (r) => (
        <span className="whitespace-nowrap text-xs text-[var(--muted)]">
          {formatDateShort(r.date)}
        </span>
      ),
    },
    {
      key: 'concept',
      label: 'Concepto',
      sortValue: (r) => r.concept,
      render: (r) => (
        <span className="font-medium text-[var(--text)]">{r.concept}</span>
      ),
    },
    {
      key: 'category',
      label: 'Categoría',
      sortValue: (r) => r.category || '',
      render: (r) => (
        <span className="rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--muted)] whitespace-nowrap">
          {r.category || 'Sin categoría'}
        </span>
      ),
    },
    {
      key: 'account',
      label: 'Cuenta',
      sortValue: (r) => r.account,
      render: (r) => (
        <span className="text-xs text-[var(--muted)]">{r.account}</span>
      ),
    },
    {
      key: 'debit',
      label: 'Debe',
      align: 'right',
      sortValue: (r) => r.debit,
      render: (r) => (
        <span className="text-[var(--green)]">
          {r.debit ? formatAmount(r.debit) : '—'}
        </span>
      ),
    },
    {
      key: 'credit',
      label: 'Haber',
      align: 'right',
      sortValue: (r) => r.credit,
      render: (r) => (
        <span className="text-[var(--red)]">
          {r.credit ? formatAmount(r.credit) : '—'}
        </span>
      ),
    },
    {
      key: 'balance',
      label: 'Saldo',
      align: 'right',
      sortValue: (r) => r.balance,
      render: (r) => <span className="font-medium">{formatAmount(r.balance)}</span>,
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (r) => {
        const tx = r.transactionId ? txById.get(r.transactionId) : undefined;
        if (!tx) return null;
        return (
          <button
            type="button"
            onClick={() => onViewTransaction(tx)}
            title="Ver detalle completo de la operación"
            aria-label="Ver operación"
            className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--navy)]"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        );
      },
    },
  ];

  const handleOpenInDiario = () => {
    onOpenInDiario({
      ...request,
      month: activeMonth ?? undefined,
      category: activeCategory ?? undefined,
      search: activeSearch.trim() || undefined,
      onlyTax: activeOnlyTax,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-black/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-drilldown-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-[1280px] flex-col border-l border-[var(--line)] bg-[var(--panel)] text-[var(--text)] shadow-2xl lg:w-[66.666vw]">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-5 py-4">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--navy)]">
              {isBreakdownMode
                ? `Composición exacta de la celda · ${request.sourceKindLabel || bookMeta.label}`
                : `Origen del cálculo · Diario de ${bookMeta.label}`}
            </p>
            <h2
              id="source-drilldown-title"
              className="truncate text-lg font-semibold text-[var(--text)]"
            >
              {request.title}
            </h2>
            {request.subtitle && (
              <p className="text-xs text-[var(--muted)]">{request.subtitle}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {request.sourceTab && (
              <button
                type="button"
                onClick={() => onNavigateTab(request.sourceTab!)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{request.sourceTabLabel || 'Ir al módulo'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenInDiario}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
            >
              <span>Abrir en Diario filtrado</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de origen"
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Chips de filtros activos */}
        {isBreakdownMode ? (
          activeMonth && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--bg)]/50 px-5 py-2 text-xs">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)]">
                <Filter className="h-3 w-3" />
                Intersección:
              </span>
              <span className="inline-flex items-center rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] text-[#a2baff]">
                Período: {formatMonthLabel(activeMonth, 'long')}
              </span>
              {activeCategory && (
                <span className="inline-flex items-center rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] text-[#a2baff]">
                  Categoría: {activeCategory}
                </span>
              )}
            </div>
          )
        ) : (
          (activeMonth || activeCategory || activeSearch || activeOnlyTax) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--bg)]/50 px-5 py-2 text-xs">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)]">
                <Filter className="h-3 w-3" />
                Filtros:
              </span>
              {activeMonth && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] text-[#a2baff]">
                  <span>Mes: {formatMonthLabel(activeMonth, 'long')}</span>
                  <button
                    type="button"
                    aria-label="Quitar filtro de mes"
                    onClick={() => setActiveMonth(null)}
                    className="hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {activeCategory && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] text-[#a2baff]">
                  <span>Categoría: {activeCategory}</span>
                  <button
                    type="button"
                    aria-label="Quitar filtro de categoría"
                    onClick={() => setActiveCategory(null)}
                    className="hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {activeOnlyTax && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] text-[#a2baff]">
                  <span>Solo impuestos y percepciones</span>
                  <button
                    type="button"
                    aria-label="Quitar filtro de impuestos"
                    onClick={() => setActiveOnlyTax(false)}
                    className="hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {activeSearch && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#3b507a] bg-[#1b2437] px-2.5 py-0.5 text-[11px] text-[#a2baff]">
                  <span>Concepto: {activeSearch}</span>
                  <button
                    type="button"
                    aria-label="Quitar filtro de concepto"
                    onClick={() => setActiveSearch('')}
                    className="hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
          )
        )}

        {/* Cuerpo scrollable */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {isBreakdownMode ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Ítems incluidos
                  </p>
                  <p className="mt-1 text-base font-bold tabular-nums text-[var(--text)]">
                    {filteredItems.length}
                  </p>
                </div>
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Total exacto de la celda
                  </p>
                  <p
                    className={`mt-1 text-base font-bold tabular-nums ${
                      breakdownTotal > 0
                        ? 'text-[var(--green)]'
                        : breakdownTotal < 0
                        ? 'text-[var(--red)]'
                        : 'text-[var(--text)]'
                    }`}
                  >
                    {formatAmount(breakdownTotal)}
                  </p>
                </div>
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Fuente del cálculo
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold text-[var(--text)]">
                    {request.sourceKindLabel || bookMeta.label}
                  </p>
                </div>
              </div>

              <SiteSortableTable
                rows={filteredItems}
                columns={breakdownColumns}
                getRowKey={(item) => item.id}
                emptyMessage="Esta celda no tiene ítems con importe distinto de cero para ese mes."
                headerSlot={
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--muted)]">
                      {filteredItems.length}{' '}
                      {filteredItems.length === 1 ? 'ítem componente' : 'ítems componentes'}
                    </span>
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                      <input
                        type="text"
                        value={localQuery}
                        onChange={(e) => setLocalQuery(e.target.value)}
                        placeholder="Filtrar ítems de la celda..."
                        className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
                      />
                      {localQuery && (
                        <button
                          type="button"
                          aria-label="Limpiar filtro"
                          onClick={() => setLocalQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                }
              />

              {(() => {
                const expandedItem = filteredItems.find(
                  (i) => i.id === expandedItemId && i.subItems && i.subItems.length > 0
                );
                if (!expandedItem || !expandedItem.subItems) return null;
                const subItems = expandedItem.subItems;
                const subTotal = subItems.reduce((s, si) => s + si.amount, 0);
                return (
                  <div className="site-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--table-head,#202633)] px-4 py-2.5">
                      <div>
                        <h4 className="text-xs font-semibold text-[var(--text)]">
                          {expandedItem.subItemsTitle || `Detalle de ${expandedItem.concept}`}
                        </h4>
                        <p className="text-[11px] text-[var(--muted)]">
                          {subItems.length} {subItems.length === 1 ? 'movimiento real' : 'movimientos reales'} · Total:{' '}
                          <span className="font-semibold tabular-nums text-[var(--text)]">
                            {formatAmount(subTotal)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedItemId(null)}
                        aria-label="Cerrar sub-detalle"
                        className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)]/60 text-[11px] font-medium text-[var(--muted)]">
                            <th className="px-3.5 py-2 text-left">Fecha</th>
                            <th className="px-3.5 py-2 text-left">Concepto</th>
                            <th className="px-3.5 py-2 text-left">Detalle / Medio</th>
                            <th className="px-3.5 py-2 text-right">Importe</th>
                            <th className="px-2 py-2 text-right" />
                          </tr>
                        </thead>
                        <tbody>
                          {subItems.map((si) => {
                            const subTx = si.transactionId ? txById.get(si.transactionId) : undefined;
                            const fmt = (si.currency ?? resolvedCurrency) === 'USD' ? formatUsd : formatArs;
                            return (
                              <tr
                                key={si.id}
                                className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]"
                              >
                                <td className="px-3.5 py-2 whitespace-nowrap text-[var(--muted)]">
                                  {si.date ? formatDateShort(si.date) : '—'}
                                </td>
                                <td className="px-3.5 py-2 font-medium text-[var(--text)]">{si.concept}</td>
                                <td className="px-3.5 py-2 text-[var(--muted)]">{si.detail || '—'}</td>
                                <td
                                  className={`px-3.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                                    si.amount > 0
                                      ? 'text-[var(--green)]'
                                      : si.amount < 0
                                      ? 'text-[var(--red)]'
                                      : 'text-[var(--muted)]'
                                  }`}
                                >
                                  {fmt(si.amount)}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {subTx && (
                                    <button
                                      type="button"
                                      onClick={() => onViewTransaction(subTx)}
                                      title="Ver detalle completo de la operación"
                                      aria-label="Ver operación"
                                      className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--navy)]"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Movimientos
                  </p>
                  <p className="mt-1 text-base font-bold tabular-nums text-[var(--text)]">
                    {scopedRows.length}
                  </p>
                </div>
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Total Debe
                  </p>
                  <p className="mt-1 text-base font-bold tabular-nums text-[var(--green)]">
                    {formatAmount(summary.totalDebit)}
                  </p>
                </div>
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Total Haber
                  </p>
                  <p className="mt-1 text-base font-bold tabular-nums text-[var(--red)]">
                    {formatAmount(summary.totalCredit)}
                  </p>
                </div>
                <div className="site-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Neto filtrado
                  </p>
                  <p className="mt-1 text-base font-bold tabular-nums text-[var(--text)]">
                    {formatAmount(summary.net)}
                  </p>
                </div>
              </div>

              <SiteSortableTable
                rows={scopedRows}
                columns={ledgerColumns}
                getRowKey={(r) => r.id}
                initialSortKey="date"
                initialSortDir="desc"
                emptyMessage="No hay movimientos registrados para esta combinación de filtros."
                headerSlot={
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--muted)]">
                      {scopedRows.length}{' '}
                      {scopedRows.length === 1 ? 'registro encontrado' : 'registros encontrados'}
                    </span>
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                      <input
                        type="text"
                        value={localQuery}
                        onChange={(e) => setLocalQuery(e.target.value)}
                        placeholder="Filtrar dentro del detalle..."
                        className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
                      />
                      {localQuery && (
                        <button
                          type="button"
                          aria-label="Limpiar filtro"
                          onClick={() => setLocalQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                }
              />
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
