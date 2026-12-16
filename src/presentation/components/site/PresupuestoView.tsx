import React, { useMemo, useState } from 'react';
import {
  DomesticSiteDataset,
  selectMonthlyComparison,
} from '../../../application/site/SiteAnalyticsSelectors';
import { PeriodFilterState, formatMonthLabel, resolveMatrixMonths } from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import { FormattedNumberInput } from '../FormattedNumberInput';
import { SiteDetailsAccordion, formatArs, formatPercent, formatUsd } from './SitePrimitives';

interface PresupuestoViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onOpenBudgetEditor: () => void;
  onSaveUsdRate?: (rate: number) => Promise<void>;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const PresupuestoView: React.FC<PresupuestoViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onOpenBudgetEditor,
  onSaveUsdRate,
  onRefresh,
  isRefreshing = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingRate, setEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState(dataset.usdExchangeRate ?? 1550);
  const [savingRate, setSavingRate] = useState(false);
  const startYm = argentinaDate().slice(0, 7);
  const matrixMonths = useMemo(() => resolveMatrixMonths(periodFilter, startYm, 12), [periodFilter, startYm]);
  const comparison = useMemo(() => selectMonthlyComparison(dataset, startYm, matrixMonths), [dataset, startYm, matrixMonths]);
  const q = searchQuery.trim().toLowerCase();

  const matrixRows = useMemo(() => {
    const { months, budgetByMonth, rate } = comparison;
    const rows = [
      {
        label: 'Ingresos',
        values: months.map((ym) => formatArs(budgetByMonth.get(ym)?.income ?? 0)),
        valueTones: months.map(() => 'text-[var(--green)]'),
        isTotal: false,
      },
      {
        label: 'Egresos',
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          return formatArs((b?.expenseArs ?? 0) + (b?.expenseUsd ?? 0) * rate);
        }),
        valueTones: months.map(() => 'text-[var(--red)] font-semibold'),
        isTotal: true,
      },
      {
        label: 'Ahorro neto',
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const totalOut = (b?.expenseArs ?? 0) + (b?.expenseUsd ?? 0) * rate;
          return formatArs((b?.income ?? 0) - totalOut);
        }),
        valueTones: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const totalOut = (b?.expenseArs ?? 0) + (b?.expenseUsd ?? 0) * rate;
          return ((b?.income ?? 0) - totalOut) >= 0
            ? 'text-[var(--green)] font-semibold'
            : 'text-[var(--red)] font-semibold';
        }),
        isTotal: true,
      },
      {
        label: 'Tasa de ahorro',
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          if (!b || b.income <= 0) return formatPercent(0);
          const totalOut = b.expenseArs + b.expenseUsd * rate;
          return formatPercent(((b.income - totalOut) / b.income) * 100);
        }),
        valueTones: months.map(() => 'text-[var(--navy)]'),
        isTotal: false,
      },
      {
        label: 'Impuestos y percepciones (% de egresos)',
        values: months.map((ym) => {
          const b = budgetByMonth.get(ym);
          const totalOut = (b?.expenseArs ?? 0) + (b?.expenseUsd ?? 0) * rate;
          if (!b || totalOut <= 0) return formatPercent(0);
          return formatPercent((b.tax / totalOut) * 100);
        }),
        valueTones: months.map(() => 'text-[var(--muted)]'),
        isTotal: false,
      },
    ];
    return q ? rows.filter((r) => r.label.toLowerCase().includes(q)) : rows;
  }, [comparison, q]);

  const usdDetailRows = useMemo(() => {
    const { months, budgetByMonth, rate } = comparison;
    return [
      {
        label: 'Egresos en dólares',
        values: months.map((ym) => formatUsd(budgetByMonth.get(ym)?.expenseUsd ?? 0)),
      },
      {
        label: 'Egresos en dólares convertidos a pesos',
        values: months.map((ym) => formatArs((budgetByMonth.get(ym)?.expenseUsd ?? 0) * rate)),
      },
    ];
  }, [comparison]);

  const incomeCats = comparison.incomeCategories.filter((c) => !q || c.toLowerCase().includes(q));
  const expenseCats = comparison.expenseCategories.filter((c) => !q || c.toLowerCase().includes(q));

  return (
    <div className="site-budget-layout space-y-6 rounded-2xl p-1">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
              Tipo de cambio · {formatArs(comparison.rate)} por USD
            </p>
            {onSaveUsdRate && !editingRate && (
              <button
                type="button"
                onClick={() => {
                  setRateDraft(comparison.rate);
                  setEditingRate(true);
                }}
                className="text-[11px] font-medium text-[var(--muted)] underline hover:text-[var(--text)]"
              >
                Cambiar
              </button>
            )}
          </div>
          {onSaveUsdRate && editingRate && (
            <div className="mt-1.5 flex items-center gap-2">
              <div className="w-32">
                <FormattedNumberInput
                  value={rateDraft}
                  onChange={setRateDraft}
                  className="h-7 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-xs font-semibold text-[var(--text)]"
                />
              </div>
              <button
                type="button"
                disabled={savingRate || rateDraft <= 0}
                onClick={async () => {
                  setSavingRate(true);
                  try {
                    await onSaveUsdRate(rateDraft);
                    setEditingRate(false);
                  } finally {
                    setSavingRate(false);
                  }
                }}
                className="rounded-md bg-[#283b55] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#314663]"
              >
                {savingRate ? '…' : 'Guardar'}
              </button>
              <button
                type="button"
                onClick={() => setEditingRate(false)}
                className="text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
              >
                Cancelar
              </button>
            </div>
          )}
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            Presupuesto mensual
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenBudgetEditor}
          className="rounded-lg border border-[#40506a] bg-[#283b55] px-3.5 py-2 text-xs font-medium text-[#f1f5fd] hover:bg-[#314663]"
        >
          Editar ingresos y egresos presupuestados
        </button>
      </header>

      <PeriodFilterBar
        filter={periodFilter}
        onApply={onApplyPeriod}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
      />

      <div className="site-table-wrap">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--line)] bg-[var(--table-head,#283b55)] text-xs font-medium text-[var(--muted)]">
              <th className="sticky left-0 z-10 bg-[var(--table-head,#283b55)] px-3.5 py-2.5 text-left whitespace-nowrap">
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
            {matrixRows.map((row, idx) => (
              <tr
                key={row.label}
                className={`border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#314663)] ${
                  row.isTotal
                    ? 'bg-[var(--table-total,#254254)]'
                    : idx % 2 === 1
                    ? 'bg-[var(--table-zebra,#233247)]'
                    : ''
                }`}
              >
                <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap font-medium text-[var(--text)]">
                  {row.label}
                </td>
                {row.values.map((val, i) => (
                  <td
                    key={comparison.months[i]}
                    className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${row.valueTones[i]}`}
                  >
                    {val}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SiteDetailsAccordion title="Egresos en dólares (USD)" count={usdDetailRows.length}>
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
              {usdDetailRows.map((row) => (
                <tr key={row.label} className="border-b border-[var(--line)] last:border-b-0">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                    {row.label}
                  </td>
                  {row.values.map((val, i) => (
                    <td key={comparison.months[i]} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--muted)]">
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SiteDetailsAccordion>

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
                    {cat}
                  </td>
                  {comparison.months.map((ym) => (
                    <td key={ym} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--green)]">
                      {formatArs(comparison.budgetByMonth.get(ym)?.incomeCats.get(cat) ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SiteDetailsAccordion>

      <SiteDetailsAccordion title="Egresos por categoría" count={expenseCats.length}>
        <div className="space-y-4">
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
                {expenseCats.map((cat) => (
                  <tr key={cat} className="border-b border-[var(--line)] last:border-b-0">
                    <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                      {cat}
                    </td>
                    {comparison.months.map((ym) => (
                      <td key={ym} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                        {formatArs(comparison.budgetByMonth.get(ym)?.expenseCats.get(cat) ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <SiteDetailsAccordion
            title="Cronograma de cuotas y vencimientos"
            count={(dataset.cashSnapshot?.plans.length ?? 0) + (dataset.cashSnapshot?.bills.length ?? 0)}
          >
            <p className="text-xs text-[var(--muted)]">
              Incluye {dataset.cashSnapshot?.plans.length ?? 0} resúmenes de tarjeta y{' '}
              {dataset.cashSnapshot?.bills.length ?? 0} facturas/cuotas con vencimiento programado.
            </p>
          </SiteDetailsAccordion>
        </div>
      </SiteDetailsAccordion>
    </div>
  );
};
