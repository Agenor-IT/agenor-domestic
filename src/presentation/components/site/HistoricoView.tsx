import React, { useMemo, useState } from 'react';
import {
  DomesticSiteDataset,
  selectDiarioRows,
  selectMonthlyComparison,
} from '../../../application/site/SiteAnalyticsSelectors';
import {
  PeriodFilterState,
  formatDateShort,
  formatMonthLabel,
  resolveMatrixMonths,
} from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import {
  SiteColumn,
  SiteDetailsAccordion,
  SiteSortableTable,
  formatArs,
  formatPercent,
} from './SitePrimitives';

interface HistoricoViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const HistoricoView: React.FC<HistoricoViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onRefresh,
  isRefreshing = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [drilldown, setDrilldown] = useState<'ingresos' | 'egresos' | null>(null);

  const currentYear = Number(argentinaDate().slice(0, 4));
  const startYm = `${currentYear}-01`;
  const matrixMonths = useMemo(() => resolveMatrixMonths(periodFilter, startYm, 12), [periodFilter, startYm]);
  const comparison = useMemo(() => selectMonthlyComparison(dataset, startYm, matrixMonths), [dataset, startYm, matrixMonths]);
  const q = searchQuery.trim().toLowerCase();

  const drilldownRows = useMemo(() => {
    if (!drilldown) return [];
    return selectDiarioRows(dataset, drilldown);
  }, [dataset, drilldown]);

  const visibleMonths = useMemo(() => {
    if (periodFilter.mode !== 'todos') return comparison.months;
    const active = comparison.months.filter((ym) => {
      const b = comparison.actualByMonth.get(ym);
      return (b?.income ?? 0) > 0 || (b?.expense ?? 0) > 0;
    });
    return active.length > 0 ? active : comparison.months;
  }, [comparison, periodFilter.mode]);

  const summaryRows = useMemo(() => {
    const { actualByMonth } = comparison;
    const rows = [
      {
        key: 'ingresos',
        label: 'Ingresos',
        action: () => setDrilldown('ingresos'),
        actionTitle: 'Ver diario de ingresos',
        values: visibleMonths.map((ym) => actualByMonth.get(ym)?.income ?? 0),
        format: (v: number) => formatArs(v),
        tone: 'text-[var(--green)]',
        dynamicSign: false,
      },
      {
        key: 'egresos',
        label: 'Egresos',
        action: () => setDrilldown('egresos'),
        actionTitle: 'Ver diario de egresos',
        values: visibleMonths.map((ym) => actualByMonth.get(ym)?.expense ?? 0),
        format: (v: number) => formatArs(v),
        tone: 'text-[var(--red)]',
        dynamicSign: false,
      },
      {
        key: 'ahorro',
        label: 'Ahorro neto',
        values: visibleMonths.map((ym) => {
          const b = actualByMonth.get(ym);
          return (b?.income ?? 0) - (b?.expense ?? 0);
        }),
        format: (v: number) => formatArs(v),
        tone: 'font-semibold',
        dynamicSign: true,
      },
      {
        key: 'tasa',
        label: 'Tasa de ahorro',
        values: visibleMonths.map((ym) => {
          const b = actualByMonth.get(ym);
          if (!b || b.income <= 0) return 0;
          return ((b.income - b.expense) / b.income) * 100;
        }),
        format: (v: number) => formatPercent(v),
        tone: 'text-[var(--navy)]',
        dynamicSign: false,
      },
      {
        key: 'impuestos',
        label: 'Impuestos y percepciones (% de egresos)',
        values: visibleMonths.map((ym) => {
          const b = actualByMonth.get(ym);
          if (!b || b.expense <= 0) return 0;
          return (b.tax / b.expense) * 100;
        }),
        format: (v: number) => formatPercent(v),
        tone: 'text-[var(--muted)]',
        dynamicSign: false,
      },
    ];
    return q ? rows.filter((r) => r.label.toLowerCase().includes(q)) : rows;
  }, [comparison, visibleMonths, q]);

  const drilldownCols: SiteColumn<(typeof drilldownRows)[number]>[] = [
    { key: 'date', label: 'Fecha', sortValue: (r) => r.date, render: (r) => formatDateShort(r.date) },
    { key: 'concept', label: 'Concepto', sortValue: (r) => r.concept, render: (r) => r.concept },
    { key: 'account', label: 'Cuenta', sortValue: (r) => r.account, render: (r) => r.account },
    { key: 'debit', label: 'Debe', align: 'right', sortValue: (r) => r.debit, render: (r) => formatArs(r.debit) },
    { key: 'credit', label: 'Haber', align: 'right', sortValue: (r) => r.credit, render: (r) => formatArs(r.credit) },
    { key: 'balance', label: 'Saldo', align: 'right', sortValue: (r) => r.balance, render: (r) => formatArs(r.balance) },
  ];

  const incomeCats = useMemo(
    () =>
      comparison.incomeCategories
        .filter((c) => !q || c.toLowerCase().includes(q))
        .filter((c) => visibleMonths.some((ym) => (comparison.actualByMonth.get(ym)?.incomeCats.get(c) ?? 0) > 0)),
    [comparison, visibleMonths, q]
  );

  const expenseCats = useMemo(
    () =>
      comparison.expenseCategories
        .filter((c) => !q || c.toLowerCase().includes(q))
        .filter((c) => visibleMonths.some((ym) => (comparison.actualByMonth.get(ym)?.expenseCats.get(c) ?? 0) > 0)),
    [comparison, visibleMonths, q]
  );

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">Evolución real</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">Histórico</h1>
      </header>

      <PeriodFilterBar
        filter={periodFilter}
        onApply={onApplyPeriod}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
      />

      <div className={`grid gap-6 ${drilldown ? 'xl:grid-cols-12' : 'grid-cols-1'}`}>
        <div className={drilldown ? 'xl:col-span-7 space-y-6' : 'space-y-6'}>
          <div className="site-table-wrap">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                  <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                    Concepto
                  </th>
                  {visibleMonths.map((ym) => (
                    <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {formatMonthLabel(ym, 'numeric')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summaryRows.map((row) => (
                  <tr key={row.key} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                    <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap">
                      {row.action ? (
                        <button
                          type="button"
                          onClick={row.action}
                          title={row.actionTitle}
                          className="font-medium text-[var(--navy)] hover:underline"
                        >
                          {row.label}
                        </button>
                      ) : (
                        <span className="font-medium text-[var(--text)]">{row.label}</span>
                      )}
                    </td>
                    {row.values.map((v, i) => (
                      <td
                        key={visibleMonths[i]}
                        className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${
                          row.dynamicSign
                            ? v >= 0
                              ? 'text-[var(--green)] font-semibold'
                              : 'text-[var(--red)] font-semibold'
                            : row.tone
                        }`}
                      >
                        {row.format(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <SiteDetailsAccordion title="Ingresos por categoría" count={incomeCats.length}>
            <div className="site-table-wrap">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                    <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left">
                      Concepto
                    </th>
                    {visibleMonths.map((ym) => (
                      <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        {formatMonthLabel(ym, 'numeric')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {incomeCats.map((cat) => (
                    <tr key={cat} className="border-b border-[var(--line)] last:border-b-0">
                      <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                        {cat}
                      </td>
                      {visibleMonths.map((ym) => (
                        <td key={ym} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--green)]">
                          {formatArs(comparison.actualByMonth.get(ym)?.incomeCats.get(cat) ?? 0)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SiteDetailsAccordion>

          <SiteDetailsAccordion title="Egresos por categoría" count={expenseCats.length}>
            <div className="site-table-wrap">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                    <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left">
                      Concepto
                    </th>
                    {visibleMonths.map((ym) => (
                      <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        {formatMonthLabel(ym, 'numeric')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {expenseCats.map((cat) => (
                    <tr key={cat} className="border-b border-[var(--line)] last:border-b-0">
                      <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                        {cat}
                      </td>
                      {visibleMonths.map((ym) => (
                        <td key={ym} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                          {formatArs(comparison.actualByMonth.get(ym)?.expenseCats.get(cat) ?? 0)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SiteDetailsAccordion>
        </div>

        {drilldown && (
          <aside id="diario-historico" className="xl:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text)]">
                {drilldown === 'ingresos' ? 'Diario de ingresos' : 'Diario de egresos'}
              </h2>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                Cerrar panel
              </button>
            </div>
            <SiteSortableTable
              rows={drilldownRows}
              columns={drilldownCols}
              getRowKey={(r) => r.id}
              initialSortKey="date"
              initialSortDir="desc"
            />
          </aside>
        )}
      </div>
    </div>
  );
};
