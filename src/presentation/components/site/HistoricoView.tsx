import React, { useMemo, useState } from 'react';
import {
  DiarioBookId,
  DomesticSiteDataset,
  selectHistoricalCellItems,
  selectMonthlyComparison,
} from '../../../application/site/SiteAnalyticsSelectors';
import {
  PeriodFilterState,
  formatMonthLabel,
  resolveMatrixMonths,
} from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import {
  SiteDetailsAccordion,
  formatArs,
  formatPercent,
} from './SitePrimitives';
import type { SourceDrilldownRequest } from './SourceDrilldownDrawer';

interface HistoricoViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
  onOpenInDiario?: (req: SourceDrilldownRequest) => void;
}

export const HistoricoView: React.FC<HistoricoViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onRefresh,
  isRefreshing = false,
  onDrilldown,
  onOpenInDiario,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const currentYear = Number(argentinaDate().slice(0, 4));
  const startYm = `${currentYear}-01`;
  const matrixMonths = useMemo(() => resolveMatrixMonths(periodFilter, startYm, 12), [periodFilter, startYm]);
  const comparison = useMemo(() => selectMonthlyComparison(dataset, startYm, matrixMonths), [dataset, startYm, matrixMonths]);
  const q = searchQuery.trim().toLowerCase();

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
        book: 'ingresos' as DiarioBookId,
        itemKind: 'income' as const,
        onlyTax: false,
        values: visibleMonths.map((ym) => actualByMonth.get(ym)?.income ?? 0),
        format: (v: number) => formatArs(v),
        tone: 'text-[var(--green)]',
        dynamicSign: false,
      },
      {
        key: 'egresos',
        label: 'Egresos',
        book: 'egresos' as DiarioBookId,
        itemKind: 'expense' as const,
        onlyTax: false,
        values: visibleMonths.map((ym) => actualByMonth.get(ym)?.expense ?? 0),
        format: (v: number) => formatArs(v),
        tone: 'text-[var(--red)]',
        dynamicSign: false,
      },
      {
        key: 'ahorro',
        label: 'Ahorro neto',
        book: 'egresos' as DiarioBookId,
        itemKind: 'net' as const,
        onlyTax: false,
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
        book: 'ingresos' as DiarioBookId,
        itemKind: 'net' as const,
        onlyTax: false,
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
        book: 'egresos' as DiarioBookId,
        itemKind: 'tax' as const,
        onlyTax: true,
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
        defaultMode="todos"
      />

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
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInDiario?.({
                        title: `Histórico · ${row.label}`,
                        book: row.book,
                        onlyTax: row.onlyTax,
                      })
                    }
                    title={`Ir al Diario de ${row.label}`}
                    className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                  >
                    {row.label}
                  </button>
                </td>
                {row.values.map((v, i) => {
                  const ym = visibleMonths[i];
                  return (
                    <td
                      key={ym}
                      className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${
                        row.dynamicSign
                          ? v >= 0
                            ? 'text-[var(--green)] font-semibold'
                            : 'text-[var(--red)] font-semibold'
                          : row.tone
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown?.({
                            title: `${row.label} · ${formatMonthLabel(ym, 'long')}`,
                            book: row.book,
                            month: ym,
                            onlyTax: row.onlyTax,
                            sourceKindLabel: 'Movimientos reales del histórico',
                            items: selectHistoricalCellItems(dataset, {
                              kind: row.itemKind,
                              month: ym,
                            }),
                          })
                        }
                        title={`Ver movimientos exactos de ${row.label} en ${formatMonthLabel(ym, 'long')}`}
                        className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                      >
                        {row.format(v)}
                      </button>
                    </td>
                  );
                })}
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
                <tr key={cat} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInDiario?.({
                          title: `Ingresos · ${cat}`,
                          book: 'ingresos',
                          category: cat,
                        })
                      }
                      title={`Ir al Diario filtrado por ${cat}`}
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {cat}
                    </button>
                  </td>
                  {visibleMonths.map((ym) => (
                    <td key={ym} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--green)]">
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown?.({
                            title: `Ingresos · ${cat}`,
                            subtitle: formatMonthLabel(ym, 'long'),
                            book: 'ingresos',
                            month: ym,
                            category: cat,
                            sourceKindLabel: 'Movimientos reales del histórico',
                            items: selectHistoricalCellItems(dataset, {
                              kind: 'income',
                              month: ym,
                              category: cat,
                            }),
                          })
                        }
                        title={`Ver movimientos exactos de ${cat} en ${formatMonthLabel(ym, 'long')}`}
                        className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                      >
                        {formatArs(comparison.actualByMonth.get(ym)?.incomeCats.get(cat) ?? 0)}
                      </button>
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
              {expenseCats.map((cat) => {
                const isUsdCat = cat === 'Egresos en Dólares (USD)';
                const book: DiarioBookId = isUsdCat ? 'egresos-usd' : 'egresos';
                const catFilter = isUsdCat ? undefined : cat;
                return (
                  <tr key={cat} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                    <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInDiario?.({
                            title: `Egresos · ${cat}`,
                            book,
                            category: catFilter,
                          })
                        }
                        title={`Ir al Diario filtrado por ${cat}`}
                        className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                      >
                        {cat}
                      </button>
                    </td>
                    {visibleMonths.map((ym) => (
                      <td key={ym} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `Egresos · ${cat}`,
                              subtitle: formatMonthLabel(ym, 'long'),
                              book,
                              month: ym,
                              category: catFilter,
                              currency: 'ARS',
                              sourceKindLabel: 'Movimientos reales del histórico',
                              items: selectHistoricalCellItems(dataset, {
                                kind: 'expense',
                                month: ym,
                                category: cat,
                              }),
                            })
                          }
                          title={`Ver movimientos exactos de ${cat} en ${formatMonthLabel(ym, 'long')}`}
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {formatArs(comparison.actualByMonth.get(ym)?.expenseCats.get(cat) ?? 0)}
                        </button>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SiteDetailsAccordion>
    </div>
  );
};
