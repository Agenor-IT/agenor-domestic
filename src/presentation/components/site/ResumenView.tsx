import React, { useMemo, useState } from 'react';
import { Check, ListTodo, Search, X } from 'lucide-react';
import type { AgendaItem } from '../../../application/home/HomeDueTasks';
import {
  DiarioBookId,
  DomesticSiteDataset,
  selectFlowProjection,
  selectResumenData,
} from '../../../application/site/SiteAnalyticsSelectors';
import {
  PeriodFilterState,
  formatDateShort,
  formatMonthLabel,
  resolvePeriodRange,
} from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import {
  SiteColumn,
  SiteDetailsAccordion,
  SiteSortableTable,
  formatArs,
  formatUsd,
} from './SitePrimitives';
import type { SourceDrilldownRequest } from './SourceDrilldownDrawer';

interface ResumenViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onNavigate: (tab: string) => void;
  onNewTransaction: () => void;
  onOpenTransfer?: () => void;
  onOpenUsdExchange?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
  agendaItems?: AgendaItem[];
  onToggleAgendaItem?: (id: string) => Promise<void> | void;
  onRegisterAgendaPayment?: (item: AgendaItem) => void;
}

export const ResumenView: React.FC<ResumenViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onNavigate,
  onNewTransaction,
  onOpenTransfer,
  onOpenUsdExchange,
  onRefresh,
  isRefreshing = false,
  onDrilldown,
  agendaItems = [],
  onToggleAgendaItem,
  onRegisterAgendaPayment,
}) => {
  const today = argentinaDate();
  const pendingAgenda = useMemo(
    () => agendaItems.filter((item) => !item.completed).slice(0, 5),
    [agendaItems]
  );
  const overdueCount = useMemo(
    () => agendaItems.filter((item) => !item.completed && item.dueDate < today).length,
    [agendaItems, today]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [providerCurrency, setProviderCurrency] = useState<'ARS' | 'USD'>('ARS');
  const [providerSearch, setProviderSearch] = useState('');
  const currentYm = argentinaDate().slice(0, 7);
  const periodInfo = useMemo(() => resolvePeriodRange(periodFilter), [periodFilter]);
  const resumen = useMemo(() => selectResumenData(dataset), [dataset]);
  const flow = useMemo(() => selectFlowProjection(dataset, currentYm), [dataset, currentYm]);

  const maxEvolution = useMemo(() => {
    const vals = resumen.monthlyEvolution.flatMap((m) => [m.income, m.expense]);
    return Math.max(1, ...vals);
  }, [resumen.monthlyEvolution]);

  const q = searchQuery.trim().toLowerCase();
  const pq = providerSearch.trim().toLowerCase();

  const filteredProvidersArs = useMemo(() => {
    const term = pq || q;
    if (!term) return resumen.providersArs;
    return resumen.providersArs.filter(
      (p) => p.name.toLowerCase().includes(term) || p.identification.toLowerCase().includes(term)
    );
  }, [resumen.providersArs, q, pq]);

  const filteredProvidersUsd = useMemo(() => {
    const term = pq || q;
    if (!term) return resumen.providersUsd;
    return resumen.providersUsd.filter(
      (p) => p.name.toLowerCase().includes(term) || p.identification.toLowerCase().includes(term)
    );
  }, [resumen.providersUsd, q, pq]);

  const activeProviderRows = providerCurrency === 'USD' ? filteredProvidersUsd : filteredProvidersArs;
  const activeProviderTotal = useMemo(
    () =>
      activeProviderRows.reduce(
        (sum, r) => sum + (providerCurrency === 'USD' ? r.expensesUsd : r.expensesArs),
        0
      ),
    [activeProviderRows, providerCurrency]
  );

  const filteredLiquidity = useMemo(() => {
    if (!q) return resumen.accountLiquidity;
    return resumen.accountLiquidity.filter((a) => a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q));
  }, [resumen.accountLiquidity, q]);

  const filteredTopIncomes = useMemo(() => {
    if (!q) return resumen.topIncomes;
    return resumen.topIncomes.filter((i) => i.name.toLowerCase().includes(q));
  }, [resumen.topIncomes, q]);

  const filteredTopExpenses = useMemo(() => {
    if (!q) return resumen.topExpenses;
    return resumen.topExpenses.filter((i) => i.name.toLowerCase().includes(q));
  }, [resumen.topExpenses, q]);

  const filteredCreditors = useMemo(() => {
    if (!q) return resumen.creditorRows;
    return resumen.creditorRows.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.note || '').toLowerCase().includes(q)
    );
  }, [resumen.creditorRows, q]);

  const creditorCols: SiteColumn<(typeof resumen.creditorRows)[number]>[] = [
    {
      key: 'name',
      label: 'Acreedor',
      sortValue: (r) => r.name,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            onDrilldown?.({
              title: `Acreedor · ${r.name}`,
              book: 'deudas',
              search: r.name,
              sourceTab: 'deudas',
              sourceTabLabel: 'Ir a Deudas',
            })
          }
          className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
        >
          {r.name}
        </button>
      ),
    },
    {
      key: 'balanceArs',
      label: 'Saldo ARS',
      align: 'right',
      sortValue: (r) => r.balanceArs,
      render: (r) => formatArs(r.balanceArs),
    },
    {
      key: 'balanceUsd',
      label: 'Saldo USD',
      align: 'right',
      sortValue: (r) => r.balanceUsd,
      render: (r) => formatUsd(r.balanceUsd),
    },
    { key: 'note', label: 'Aclaración', sortValue: (r) => r.note, render: (r) => r.note },
  ];

  const providerCols: SiteColumn<(typeof activeProviderRows)[number]>[] = [
    {
      key: 'name',
      label: 'Proveedor / identificación',
      sortValue: (r) => r.name,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            onDrilldown?.({
              title: `Proveedor · ${r.name}`,
              book: providerCurrency === 'USD' ? 'egresos-usd' : 'egresos',
              month: periodFilter.mode === 'mes' ? periodFilter.mesFiltro : undefined,
              search: r.name === 'Por identificar' ? undefined : r.name,
            })
          }
          className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
        >
          {r.name}
        </button>
      ),
    },
    {
      key: 'movements',
      label: 'Movimientos',
      align: 'right',
      sortValue: (r) => r.movements,
      render: (r) => r.movements,
    },
    providerCurrency === 'USD'
      ? {
          key: 'expensesUsd',
          label: 'Egresos USD',
          align: 'right',
          sortValue: (r) => r.expensesUsd,
          render: (r) => <span className="text-[var(--red)]">{formatUsd(r.expensesUsd)}</span>,
        }
      : {
          key: 'expensesArs',
          label: 'Egresos ARS',
          align: 'right',
          sortValue: (r) => r.expensesArs,
          render: (r) => <span className="text-[var(--red)]">{formatArs(r.expensesArs)}</span>,
        },
    {
      key: 'lastDate',
      label: 'Último egreso',
      sortValue: (r) => r.lastDate,
      render: (r) => (r.lastDate ? formatDateShort(r.lastDate) : '—'),
    },
    {
      key: 'identification',
      label: 'Identificación',
      sortValue: (r) => r.identification,
      render: (r) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
            r.identification === 'Identificado'
              ? 'bg-[var(--greenSoft)] text-[var(--green)]'
              : 'bg-[var(--redSoft)] text-[var(--warn,#f1c27b)]'
          }`}
        >
          {r.identification}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-baseline justify-between gap-2 sm:block">
          <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            {periodInfo.label}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            Resumen financiero
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-[var(--muted)]">
          <span className="hidden sm:inline">Datos en vivo · Supabase</span>
          {onOpenTransfer && (
            <button
              type="button"
              onClick={onOpenTransfer}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
            >
              Transferir
            </button>
          )}
          {onOpenUsdExchange && (
            <button
              type="button"
              onClick={onOpenUsdExchange}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)]"
            >
              USD
            </button>
          )}
          <button
            type="button"
            onClick={onNewTransaction}
            className="hidden sm:inline-flex rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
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
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
      />

      {/* Indicadores principales */}
      <section aria-label="Indicadores principales" className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('diario/caja')}
          className="site-hero-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Efectivo en Caja</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums truncate">
            {formatArs(resumen.cashBalanceArs)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] truncate">Disponible efectivo</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diario/bancos')}
          className="site-hero-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Caja de Ahorro</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums truncate">
            {formatArs(resumen.bankBalanceArs)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] tabular-nums truncate">
            {formatUsd(resumen.disponibleUsd)} aparte
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diario/tarjetas')}
          className="site-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Deuda en Tarjeta</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--red)] tabular-nums truncate">
            {formatArs(resumen.cardDebt)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] tabular-nums truncate">
            {formatUsd(resumen.cardDebtUsd)} USD aparte
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('creditos')}
          className="site-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Disponible Tarjeta</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--green)] tabular-nums truncate">
            {formatArs(resumen.cardAvailableCredit)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] tabular-nums truncate">
            Lím. {formatArs(resumen.cardCreditLimit)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diario/ingresos')}
          className="site-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Ingresos</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--green)] tabular-nums truncate">
            {formatArs(resumen.ingresosPeriodo)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] tabular-nums truncate">
            Cobrado {formatArs(resumen.cobradoPeriodo)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diario/egresos')}
          className="site-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Egresos</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--red)] tabular-nums truncate">
            {formatArs(resumen.gastosPeriodo)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] tabular-nums truncate">
            Pagado {formatArs(resumen.pagadoPeriodo)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('deudas')}
          className="site-card min-w-0 p-2.5 sm:p-4 text-left transition-colors hover:border-[var(--navy)]"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Deuda Largo Plazo</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight text-[var(--warn,#f1c27b)] tabular-nums truncate">
            {formatArs(resumen.totalDebtBalance)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] truncate">Préstamos y cuotas</p>
        </button>

        <div className="site-card min-w-0 p-2.5 sm:p-4">
          <p className="text-[11px] sm:text-xs font-medium text-[var(--muted)] truncate">Ahorro del período</p>
          <p
            className={`mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-tight tabular-nums truncate ${
              resumen.resultadoPeriodo >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
            }`}
          >
            {formatArs(resumen.resultadoPeriodo)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[var(--muted)] truncate">Ingresos − egresos</p>
        </div>
      </section>

      {/* Agenda y próximos vencimientos */}
      <section aria-label="Agenda y próximos vencimientos" className="site-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListTodo className="h-4 w-4 text-[var(--navy)]" />
            <h2 className="text-base font-semibold text-[var(--text)]">
              Agenda y próximos vencimientos
            </h2>
            {overdueCount > 0 && (
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-400">
                {overdueCount} vencido{overdueCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('agenda')}
            className="text-xs font-medium text-[var(--navy)] hover:underline cursor-pointer"
          >
            Ver agenda completa →
          </button>
        </div>
        {pendingAgenda.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            No tenés vencimientos ni recordatorios pendientes próximos.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {pendingAgenda.map((item) => {
              const isOverdue = item.dueDate < today;
              return (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {(onRegisterAgendaPayment || onToggleAgendaItem) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (item.paymentPreset && onRegisterAgendaPayment) {
                            onRegisterAgendaPayment(item);
                          } else if (onToggleAgendaItem) {
                            void onToggleAgendaItem(item.id);
                          }
                        }}
                        title={item.paymentPreset && onRegisterAgendaPayment ? 'Registrar pago y asiento contable' : 'Marcar listo'}
                        aria-label={`${item.paymentPreset && onRegisterAgendaPayment ? 'Registrar pago' : 'Marcar listo'}: ${item.title}`}
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--muted)] text-transparent hover:border-[var(--navy)]"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    )}
                    <span className="truncate font-medium text-[var(--text)]">{item.title}</span>
                    <span className="hidden truncate text-[var(--muted)] sm:inline">
                      · {item.detail}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 tabular-nums font-medium ${
                      isOverdue ? 'text-[var(--red)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {formatDateShort(item.dueDate)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Flujo de caja & Deudas */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="site-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text)]">Flujo de caja</h2>
            <button
              type="button"
              onClick={() => onNavigate('flujo')}
              className="text-xs font-medium text-[var(--navy)] hover:underline"
            >
              Ver proyección completa
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <p className="text-xs text-[var(--muted)]">Cierre proyectado</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">
                {formatArs(flow.arsCols[0]?.saldoFinal ?? resumen.disponibleArs)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Saldo estimado · {formatMonthLabel(currentYm, 'short')}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <p className="text-xs text-[var(--muted)]">Saldo proyectado por mes</p>
              <ul className="mt-1.5 space-y-1 text-xs tabular-nums">
                {flow.arsCols.slice(1, 4).map((col) => (
                  <li key={col.ym} className="flex items-center justify-between">
                    <span className="text-[var(--muted)]">{formatMonthLabel(col.ym, 'short')}</span>
                    <span className="font-medium text-[var(--text)]">{formatArs(col.saldoFinal)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="site-warn-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text)]">Deudas</h2>
            <button
              type="button"
              onClick={() => onNavigate('deudas')}
              className="text-xs font-medium text-[var(--navy)] hover:underline"
            >
              Gestionar deudas
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <p className="text-xs text-[var(--muted)]">
                {resumen.debts[0]?.creditor || 'Deuda principal'}
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--warn,#f1c27b)]">
                {formatArs(resumen.debts[0]?.balance ?? 0)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {resumen.debts[0] ? `${resumen.debts[0].type} · Saldo pendiente` : 'Sin deudas registradas'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <p className="text-xs text-[var(--muted)]">Pasivo total registrado</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">
                {formatArs(resumen.totalDebtBalance + resumen.cardDebt)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">Deudas + saldo tarjeta</p>
            </div>
          </div>
        </div>
      </section>

      {/* Ingresos y gastos: Evolución mensual + Top categorías */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text)]">Ingresos y gastos</h2>
          <button
            type="button"
            onClick={() => onNavigate('historico')}
            className="text-xs font-medium text-[var(--navy)] hover:underline"
          >
            Ver histórico
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="site-card p-4">
            <h3 className="text-sm font-semibold text-[var(--text)]">Evolución mensual en pesos</h3>
            <div className="mt-4 flex h-40 items-end justify-around gap-2 border-b border-[var(--line)] pb-2">
              {resumen.monthlyEvolution.length === 0 ? (
                <p className="self-center text-xs text-[var(--muted)]">Sin movimientos registrados</p>
              ) : (
                resumen.monthlyEvolution.map((m) => (
                  <div key={m.ym} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-32 w-full items-end justify-center gap-1">
                      <div
                        title={`Ingresos: ${formatArs(m.income)}`}
                        style={{ height: `${Math.max(4, (m.income / maxEvolution) * 100)}%` }}
                        className="w-3 rounded-t bg-[var(--green)]"
                      />
                      <div
                        title={`Gastos: ${formatArs(m.expense)}`}
                        style={{ height: `${Math.max(4, (m.expense / maxEvolution) * 100)}%` }}
                        className="w-3 rounded-t bg-[var(--red)]"
                      />
                    </div>
                    <span className="text-[11px] text-[var(--muted)]">{m.label}</span>
                  </div>
                ))
              )}
            </div>
            <div className="mt-2 flex items-center gap-4 text-xs text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--green)]" /> Ingresos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--red)]" /> Gastos
              </span>
            </div>
          </div>

          <div className="site-card p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)]">Principales ingresos</h3>
            {filteredTopIncomes.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">Sin ingresos para el filtro actual</p>
            ) : (
              <ul className="space-y-2.5">
                {filteredTopIncomes.map((item) => (
                  <li key={item.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown?.({
                            title: `Ingresos · ${item.name}`,
                            book: 'ingresos',
                            search: item.name,
                          })
                        }
                        className="truncate text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <span className="font-medium tabular-nums text-[var(--green)]">{formatArs(item.amount)}</span>
                    </div>
                    <meter value={item.percent} min={0} max={100} className="h-1.5 w-full accent-[var(--green)]" />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="site-card p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)]">Principales gastos</h3>
            {filteredTopExpenses.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">Sin gastos para el filtro actual</p>
            ) : (
              <ul className="space-y-2.5">
                {filteredTopExpenses.map((item) => (
                  <li key={item.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown?.({
                            title: `Egresos · ${item.name}`,
                            book: 'egresos',
                            search: item.name,
                          })
                        }
                        className="truncate text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <span className="font-medium tabular-nums text-[var(--red)]">{formatArs(item.amount)}</span>
                    </div>
                    <meter value={item.percent} min={0} max={100} className="h-1.5 w-full accent-[var(--red)]" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Patrimonio y liquidez + Acreedores */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="site-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text)]">Patrimonio y liquidez</h2>
            <button
              type="button"
              onClick={() => onNavigate('bienes')}
              className="text-xs font-medium text-[var(--navy)] hover:underline"
            >
              Gestionar bienes
            </button>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
            <p className="text-xs text-[var(--muted)]">Patrimonio neto registrado</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--text)]">
              {formatArs(resumen.patrimonioNeto)}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {formatUsd(resumen.disponibleUsd)} aparte
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--muted)]">Dinero disponible por cuenta</p>
            <ul className="divide-y divide-[var(--line)] text-xs tabular-nums">
              {filteredLiquidity.map((acc) => {
                const book: DiarioBookId = acc.code.startsWith('1.1.01.')
                  ? 'caja'
                  : acc.code === '1.1.02.03'
                  ? 'bancos-usd'
                  : 'bancos';
                return (
                <li key={acc.code} className="flex items-center justify-between py-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onDrilldown?.({
                        title: `Cuenta · ${acc.name}`,
                        book,
                      })
                    }
                    className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                  >
                    {acc.name}
                  </button>
                  <span className="font-medium text-[var(--text)]">
                    {acc.balanceUsd !== 0 ? formatUsd(acc.balanceUsd) : formatArs(acc.balanceArs)}
                  </span>
                </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text)]">Acreedores</h2>
            <button
              type="button"
              onClick={() => onNavigate('deudas')}
              className="text-xs font-medium text-[var(--navy)] hover:underline"
            >
              Ver en Deudas
            </button>
          </div>
          <SiteSortableTable
            rows={filteredCreditors}
            columns={creditorCols}
            getRowKey={(r) => r.id}
            emptyMessage="No hay acreedores cargados."
          />
        </div>
      </section>

      {/* Acordeones inferiores: Proveedores, Vehículos, Inmuebles */}
      <section className="space-y-3">
        <SiteDetailsAccordion
          title="Proveedores"
          subtitle="Consumos separados por moneda (Pesos y Dólares)"
          count={filteredProvidersArs.length + filteredProvidersUsd.length}
        >
          <SiteSortableTable
            key={providerCurrency}
            rows={activeProviderRows}
            columns={providerCols}
            getRowKey={(r) => `${providerCurrency}-${r.name}`}
            initialSortKey={providerCurrency === 'USD' ? 'expensesUsd' : 'expensesArs'}
            initialSortDir="desc"
            emptyMessage={
              providerCurrency === 'USD'
                ? 'Sin consumos en dólares para este período.'
                : 'Sin consumos en pesos para este período.'
            }
            headerSlot={
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                    <input
                      type="text"
                      value={providerSearch}
                      onChange={(e) => setProviderSearch(e.target.value)}
                      placeholder="Buscar en proveedores"
                      className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
                    />
                    {providerSearch && (
                      <button
                        type="button"
                        aria-label="Limpiar búsqueda de proveedores"
                        onClick={() => setProviderSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label="Moneda de proveedores"
                    className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setProviderCurrency('ARS')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        providerCurrency === 'ARS'
                          ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                          : 'text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      Pesos (ARS) ({filteredProvidersArs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProviderCurrency('USD')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        providerCurrency === 'USD'
                          ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                          : 'text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      Dólares (USD) ({filteredProvidersUsd.length})
                    </button>
                  </div>
                </div>

                <span className="text-xs font-semibold tabular-nums text-[var(--red)]">
                  Total {providerCurrency}:{' '}
                  {providerCurrency === 'USD'
                    ? formatUsd(activeProviderTotal)
                    : formatArs(activeProviderTotal)}
                </span>
              </div>
            }
          />
        </SiteDetailsAccordion>

        <SiteDetailsAccordion title="Vehículos" count={resumen.vehicles.length}>
          <SiteSortableTable
            rows={resumen.vehicles}
            columns={[
              { key: 'date', label: 'Fecha', sortValue: (r) => r.acquisitionDate, render: (r) => formatDateShort(r.acquisitionDate) },
              {
                key: 'name',
                label: 'Concepto',
                sortValue: (r) => r.name,
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => onNavigate('bienes')}
                    className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                  >
                    {r.name}
                  </button>
                ),
              },
              { key: 'category', label: 'Tipo', sortValue: (r) => r.category, render: (r) => r.category },
              {
                key: 'value',
                label: 'Valor neto',
                align: 'right',
                sortValue: (r) => r.acquisitionCost - r.accumulatedDepreciation,
                render: (r) => formatArs(r.acquisitionCost - r.accumulatedDepreciation),
              },
            ]}
            getRowKey={(r) => r.id}
            emptyMessage="Sin vehículos registrados en Bienes de Uso."
          />
        </SiteDetailsAccordion>

        <SiteDetailsAccordion title="Inmuebles" count={resumen.realEstate.length}>
          <SiteSortableTable
            rows={resumen.realEstate}
            columns={[
              { key: 'date', label: 'Fecha', sortValue: (r) => r.acquisitionDate, render: (r) => formatDateShort(r.acquisitionDate) },
              {
                key: 'name',
                label: 'Concepto',
                sortValue: (r) => r.name,
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => onNavigate('bienes')}
                    className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                  >
                    {r.name}
                  </button>
                ),
              },
              { key: 'category', label: 'Tipo', sortValue: (r) => r.category, render: (r) => r.category },
              {
                key: 'value',
                label: 'Valor neto',
                align: 'right',
                sortValue: (r) => r.acquisitionCost - r.accumulatedDepreciation,
                render: (r) => formatArs(r.acquisitionCost - r.accumulatedDepreciation),
              },
            ]}
            getRowKey={(r) => r.id}
            emptyMessage="Sin inmuebles registrados en Bienes de Uso."
          />
        </SiteDetailsAccordion>
      </section>
    </div>
  );
};
