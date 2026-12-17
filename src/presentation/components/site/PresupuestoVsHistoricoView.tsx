import React, { useMemo, useState } from 'react';
import {
  DiarioBookId,
  DomesticSiteDataset,
  selectBudgetCellItems,
  selectHistoricalCellItems,
  selectMonthlyComparison,
} from '../../../application/site/SiteAnalyticsSelectors';
import { PeriodFilterState, formatMonthLabel, resolveMatrixMonths } from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import { SiteDetailsAccordion, formatArs } from './SitePrimitives';
import type { SourceBreakdownItem, SourceDrilldownRequest } from './SourceDrilldownDrawer';

interface PresupuestoVsHistoricoViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
  onOpenInDiario?: (req: SourceDrilldownRequest) => void;
  onNavigateTab?: (tab: string) => void;
}

function formatPp(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)} pp`;
}

export const PresupuestoVsHistoricoView: React.FC<PresupuestoVsHistoricoViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onRefresh,
  isRefreshing = false,
  onDrilldown,
  onOpenInDiario,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const currentYear = Number(argentinaDate().slice(0, 4));
  const startYm = `${currentYear}-01`;
  const matrixMonths = useMemo(() => resolveMatrixMonths(periodFilter, startYm, 12), [periodFilter, startYm]);
  const comparison = useMemo(() => selectMonthlyComparison(dataset, startYm, matrixMonths), [dataset, startYm, matrixMonths]);
  const q = searchQuery.trim().toLowerCase();

  const rows = useMemo(() => {
    const { months, actualByMonth, budgetByMonth, rate } = comparison;
    const list = [
      {
        label: 'Ingresos',
        book: 'ingresos' as DiarioBookId,
        itemKind: 'income' as const,
        onlyTax: false,
        values: months.map((ym) => (budgetByMonth.get(ym)?.income ?? 0) - (actualByMonth.get(ym)?.income ?? 0)),
        isPp: false,
        colorMode: 'favorableIfNegative' as const,
      },
      {
        label: 'Egresos en pesos',
        book: 'egresos' as DiarioBookId,
        itemKind: 'expense' as const,
        onlyTax: false,
        values: months.map((ym) => (budgetByMonth.get(ym)?.expenseArs ?? 0) - (actualByMonth.get(ym)?.expense ?? 0)),
        isPp: false,
        colorMode: 'favorableIfPositive' as const,
      },
      {
        label: 'Egresos totales en pesos',
        book: 'egresos' as DiarioBookId,
        itemKind: 'expense' as const,
        onlyTax: false,
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const a = actualByMonth.get(ym);
          return ((b?.expenseArs ?? 0) + (b?.expenseUsd ?? 0) * rate) - (a?.expense ?? 0);
        }),
        isPp: false,
        colorMode: 'favorableIfPositive' as const,
      },
      {
        label: 'Ahorro neto',
        book: 'egresos' as DiarioBookId,
        itemKind: 'net' as const,
        onlyTax: false,
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const a = actualByMonth.get(ym);
          const bNet = (b?.income ?? 0) - ((b?.expenseArs ?? 0) + (b?.expenseUsd ?? 0) * rate);
          const aNet = (a?.income ?? 0) - (a?.expense ?? 0);
          return bNet - aNet;
        }),
        isPp: false,
        colorMode: 'favorableIfNegative' as const,
      },
      {
        label: 'Tasa de ahorro',
        book: 'ingresos' as DiarioBookId,
        itemKind: 'net' as const,
        onlyTax: false,
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const a = actualByMonth.get(ym);
          const bRate = b && b.income > 0 ? ((b.income - b.expenseArs) / b.income) * 100 : 0;
          const aRate = a && a.income > 0 ? ((a.income - a.expense) / a.income) * 100 : 0;
          return bRate - aRate;
        }),
        isPp: true,
        colorMode: 'favorableIfNegative' as const,
      },
      {
        label: 'Impuestos y percepciones (% de egresos)',
        book: 'egresos' as DiarioBookId,
        itemKind: 'tax' as const,
        onlyTax: true,
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const a = actualByMonth.get(ym);
          const bTax = b && b.expenseArs > 0 ? (b.tax / b.expenseArs) * 100 : 0;
          const aTax = a && a.expense > 0 ? (a.tax / a.expense) * 100 : 0;
          return bTax - aTax;
        }),
        isPp: true,
        colorMode: 'favorableIfPositive' as const,
      },
    ];
    return q ? list.filter((r) => r.label.toLowerCase().includes(q)) : list;
  }, [comparison, q]);

  const buildComparisonItems = (
    kind: 'income' | 'expense' | 'net' | 'tax',
    ym: string,
    category?: string
  ): SourceBreakdownItem[] => {
    const budgetItems = selectBudgetCellItems(dataset, { kind, month: ym, category, baseYm: dataset.ipcBaseYm }).map((it) => ({
      ...it,
      id: `cmp-${it.id}`,
      detail: `Presupuestado · ${it.detail || ''}`.replace(/ · $/, ''),
    }));
    const actualItems = selectHistoricalCellItems(dataset, { kind, month: ym, category }).map((it) => ({
      ...it,
      id: `cmp-${it.id}`,
      amount: -it.amount,
      detail: `Real · ${it.detail || ''}`.replace(/ · $/, ''),
    }));
    return [...budgetItems, ...actualItems];
  };

  const incomeCats = comparison.incomeCategories.filter((c) => !q || c.toLowerCase().includes(q));
  const expenseCats = comparison.expenseCategories.filter((c) => !q || c.toLowerCase().includes(q));

  const deltaColor = (v: number, mode: 'favorableIfNegative' | 'favorableIfPositive') => {
    if (Math.abs(v) < 0.005) return 'text-[var(--muted)]';
    const isFavorable = mode === 'favorableIfPositive' ? v > 0 : v < 0;
    return isFavorable ? 'text-[#a6e7b5]' : 'text-[#ffb3b5]';
  };

  return (
    <div className="site-budget-layout space-y-6 rounded-2xl p-1">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">Comparativo mensual</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
          Presupuesto vs. Histórico
        </h1>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Presupuesto menos histórico. Verde: favorable (más ingreso o ahorro, o menor gasto). Rojo: desfavorable.
        </p>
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
            <tr className="border-b border-[var(--line)] bg-[var(--table-head,#283b55)] text-xs font-medium text-[var(--muted)]">
              <th className="sticky left-0 z-10 bg-[var(--table-head,#283b55)] px-3.5 py-2.5 text-left whitespace-nowrap">
                Diferencias por mes
              </th>
              {comparison.months.map((ym) => (
                <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                  {formatMonthLabel(ym, 'numeric')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={row.label}
                className={`border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#314663)] ${
                  idx % 2 === 1 ? 'bg-[var(--table-zebra,#233247)]' : ''
                }`}
              >
                <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap font-medium text-[var(--text)]">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInDiario?.({
                        title: `Comparativo · ${row.label}`,
                        book: row.book,
                        onlyTax: row.onlyTax,
                      })
                    }
                    className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                  >
                    {row.label}
                  </button>
                </td>
                {row.values.map((v, i) => {
                  const ym = comparison.months[i];
                  return (
                    <td
                      key={ym}
                      className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${deltaColor(v, row.colorMode)}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown?.({
                            title: `${row.label} · ${formatMonthLabel(ym, 'long')}`,
                            book: row.book,
                            month: ym,
                            onlyTax: row.onlyTax,
                            sourceTab: 'presupuesto',
                            sourceTabLabel: 'Ver Presupuesto',
                            sourceKindLabel: 'Comparativo: Presupuesto menos Real',
                            items: buildComparisonItems(row.itemKind, ym),
                          })
                        }
                        className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                      >
                        {Math.abs(v) < 0.005 ? '—' : row.isPp ? formatPp(v) : formatArs(v, true)}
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
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#283b55)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#283b55)] px-3.5 py-2.5 text-left">
                  Concepto
                </th>
                {comparison.months.map((ym) => (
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
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInDiario?.({
                          title: `Ingresos · ${cat}`,
                          book: 'ingresos',
                          category: cat,
                        })
                      }
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {cat}
                    </button>
                  </td>
                  {comparison.months.map((ym) => {
                    const diff =
                      (comparison.budgetByMonth.get(ym)?.incomeCats.get(cat) ?? 0) -
                      (comparison.actualByMonth.get(ym)?.incomeCats.get(cat) ?? 0);
                    return (
                      <td key={ym} className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${deltaColor(diff, 'favorableIfNegative')}`}>
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `Ingresos · ${cat}`,
                              subtitle: formatMonthLabel(ym, 'long'),
                              book: 'ingresos',
                              month: ym,
                              category: cat,
                              sourceTab: 'presupuesto',
                              sourceTabLabel: 'Ver Presupuesto',
                              sourceKindLabel: 'Comparativo: Presupuesto menos Real',
                              items: buildComparisonItems('income', ym, cat),
                            })
                          }
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {Math.abs(diff) < 0.005 ? '—' : formatArs(diff, true)}
                        </button>
                      </td>
                    );
                  })}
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
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#283b55)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#283b55)] px-3.5 py-2.5 text-left">
                  Concepto
                </th>
                {comparison.months.map((ym) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {formatMonthLabel(ym, 'numeric')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {expenseCats.map((cat) => {
                const isDebt = cat.startsWith('Deuda · ');
                const isUsd = cat === 'Egresos en Dólares (USD)';
                const book: DiarioBookId = isDebt ? 'deudas' : isUsd ? 'egresos-usd' : 'egresos';
                const search = isDebt ? cat.replace('Deuda · ', '') : undefined;
                const category = isDebt || isUsd ? undefined : cat;
                const sourceTab = isDebt ? 'deudas' : 'presupuesto';
                const sourceTabLabel = isDebt ? 'Ir a Deudas' : 'Ver Presupuesto';
                return (
                <tr key={cat} className="border-b border-[var(--line)] last:border-b-0">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                    <button
                      type="button"
                      onClick={() => {
                        if (isDebt) {
                          onNavigateTab?.('deudas');
                        } else {
                          onOpenInDiario?.({
                            title: `Egresos · ${cat}`,
                            book,
                            category,
                            search,
                          });
                        }
                      }}
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {cat}
                    </button>
                  </td>
                  {comparison.months.map((ym) => {
                    const diff =
                      (comparison.budgetByMonth.get(ym)?.expenseCats.get(cat) ?? 0) -
                      (comparison.actualByMonth.get(ym)?.expenseCats.get(cat) ?? 0);
                    return (
                      <td key={ym} className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${deltaColor(diff, 'favorableIfPositive')}`}>
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `Egresos · ${cat}`,
                              subtitle: formatMonthLabel(ym, 'long'),
                              book,
                              month: ym,
                              category,
                              search,
                              sourceTab,
                              sourceTabLabel,
                              sourceKindLabel: 'Comparativo: Presupuesto menos Real',
                              items: buildComparisonItems('expense', ym, cat),
                            })
                          }
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {Math.abs(diff) < 0.005 ? '—' : formatArs(diff, true)}
                        </button>
                      </td>
                    );
                  })}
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
