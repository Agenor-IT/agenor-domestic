import React, { useMemo, useState } from 'react';
import {
  DomesticSiteDataset,
  selectFlowProjection,
} from '../../../application/site/SiteAnalyticsSelectors';
import { PeriodFilterState, formatMonthLabel, resolveMatrixMonths } from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import { SiteDetailsAccordion, formatArs, formatUsd } from './SitePrimitives';

interface FlujoViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onOpenCardsPlanner: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const FlujoView: React.FC<FlujoViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onOpenCardsPlanner,
  onRefresh,
  isRefreshing = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [notesQuery, setNotesQuery] = useState('');
  const startYm = argentinaDate().slice(0, 7);
  const matrixMonths = useMemo(() => resolveMatrixMonths(periodFilter, startYm, 12), [periodFilter, startYm]);

  const flow = useMemo(() => selectFlowProjection(dataset, startYm, matrixMonths), [dataset, startYm, matrixMonths]);
  const q = searchQuery.trim().toLowerCase();

  const arsRows = useMemo(
    () => [
      { label: 'Saldo inicial', values: flow.arsCols.map((c) => c.saldoInicial), highlight: false, dynamicSign: false },
      { label: 'Cobros previstos', values: flow.arsCols.map((c) => c.cobros), positive: true, dynamicSign: false },
      { label: 'Pagos operativos (efectivo y transferencia)', values: flow.arsCols.map((c) => -c.pagosEfectivo), negative: true, dynamicSign: false },
      { label: 'Pagos de tarjeta de crédito (resumen y cuotas)', values: flow.arsCols.map((c) => -c.cuotasTarjeta), negative: true, dynamicSign: false },
      { label: 'Deudas bancarias y financieras', values: flow.arsCols.map((c) => -c.deudasBancarias), negative: true, dynamicSign: false },
      { label: 'Otros pagos previstos en pesos', values: flow.arsCols.map((c) => -c.otrosPagos), negative: true, dynamicSign: false },
      { label: 'Compra de dólares · costo en pesos', values: flow.arsCols.map((c) => -c.compraUsdArs), dynamicSign: false },
      { label: 'Reintegro estimado de impuestos · ARS', values: flow.arsCols.map((c) => c.reintegroImpuestos), positive: true, dynamicSign: false },
      { label: 'Flujo neto', values: flow.arsCols.map((c) => c.neto), highlight: true, dynamicSign: true },
      { label: 'Saldo final', values: flow.arsCols.map((c) => c.saldoFinal), highlight: true, dynamicSign: true },
    ].filter((r) => !q || r.label.toLowerCase().includes(q)),
    [flow.arsCols, q]
  );

  const usdRows = useMemo(
    () => [
      { label: 'Saldo inicial', values: flow.usdCols.map((c) => c.saldoInicial), isRate: false },
      { label: 'Ingresos previstos', values: flow.usdCols.map((c) => c.ingresosUsd), isRate: false },
      { label: 'Egresos previstos', values: flow.usdCols.map((c) => -c.egresosUsd), isRate: false },
      { label: 'Compra prevista de USD', values: flow.usdCols.map((c) => c.compraUsd), isRate: false },
      { label: 'Flujo neto', values: flow.usdCols.map((c) => c.neto), isRate: false },
      { label: 'Saldo final', values: flow.usdCols.map((c) => c.saldoFinal), isRate: false },
      { label: 'Tipo de cambio · ARS/USD', values: flow.usdCols.map((c) => c.rate), isRate: true },
    ].filter((r) => !q || r.label.toLowerCase().includes(q)),
    [flow.usdCols, q]
  );

  const filteredItems = useMemo(
    () =>
      flow.itemizedRows.filter(
        (r) => !q || r.label.toLowerCase().includes(q) || r.group.toLowerCase().includes(q)
      ),
    [flow.itemizedRows, q]
  );

  const filteredBankDebts = useMemo(
    () =>
      flow.bankDebtRows.filter(
        (r) => !q || r.creditor.toLowerCase().includes(q) || r.concept.toLowerCase().includes(q)
      ),
    [flow.bankDebtRows, q]
  );

  const notes = useMemo(() => {
    const list = [
      `Criterio financiero real: parte de tu liquidez actual (${formatArs(flow.arsCols[0]?.saldoInicial ?? 0)}) y en el mes en curso solo suma/resta cobros y pagos pendientes.`,
      'Ingresos recurrentes (alquileres y clientes) arrastran automáticamente el último cobro real confirmado del histórico.',
      'Tarjetas y deudas bancarias impactan en la fecha real de pago/vencimiento (no al momento del devengamiento).',
      `Tarjetas y vencimientos cargados desde el planificador mensual (${dataset.cashSnapshot?.plans.length ?? 0} resúmenes).`,
    ];
    const nq = notesQuery.trim().toLowerCase();
    return nq ? list.filter((n) => n.toLowerCase().includes(nq)) : list;
  }, [flow.arsCols, dataset.cashSnapshot, notesQuery]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">Proyección 12 meses</p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">Flujo de caja</h1>
        </div>
        <button
          type="button"
          onClick={onOpenCardsPlanner}
          className="rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
        >
          Planificar tarjetas y vencimientos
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

      {/* Flujo en pesos */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[var(--text)]">Flujo en pesos</h2>
        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Flujo en pesos
                </th>
                {flow.months.map((ym, idx) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {idx === 0 && ym === startYm ? `${formatMonthLabel(ym, 'short')} (rest.)` : formatMonthLabel(ym, 'short')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {arsRows.map((row) => (
                <tr
                  key={row.label}
                  className={`border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)] ${
                    row.highlight ? 'bg-[#1b2437]/40 font-semibold' : ''
                  }`}
                >
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                    {row.label}
                  </td>
                  {row.values.map((val, idx) => (
                    <td
                      key={flow.months[idx]}
                      className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${
                        row.dynamicSign
                          ? val >= 0
                            ? 'text-[var(--green)]'
                            : 'text-[var(--red)]'
                          : row.positive && val > 0
                          ? 'text-[var(--green)]'
                          : row.negative && val < 0
                          ? 'text-[var(--red)]'
                          : 'text-[var(--text)]'
                      }`}
                    >
                      {formatArs(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Flujo en dólares */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[var(--text)]">Flujo en dólares</h2>
        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Mes
                </th>
                {flow.months.map((ym, idx) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {idx === 0 && ym === startYm ? `${formatMonthLabel(ym, 'short')} (rest.)` : formatMonthLabel(ym, 'short')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usdRows.map((row) => (
                <tr key={row.label} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                    {row.label}
                  </td>
                  {row.values.map((val, idx) => (
                    <td key={flow.months[idx]} className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--text)]">
                      {row.isRate ? formatArs(val) : formatUsd(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <SiteDetailsAccordion title="Detalle de deudas bancarias proyectadas" count={filteredBankDebts.length}>
        {filteredBankDebts.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            No hay deudas bancarias ni financieras activas con cronograma cargado en Deudas.
          </p>
        ) : (
          <div className="site-table-wrap">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                  <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                    Acreedor / Préstamo
                  </th>
                  {flow.months.map((ym) => (
                    <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {formatMonthLabel(ym, 'short')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredBankDebts.map((debt) => (
                  <tr key={debt.id} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                    <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                      <span className="font-medium">{debt.creditor}</span>
                      <span className="text-[11px] text-[var(--muted)] ml-1.5">· {debt.concept}</span>
                    </td>
                    {debt.values.map((v, i) => (
                      <td key={flow.months[i]} className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                        {formatArs(v)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-[var(--line)] bg-[#1b2437]/40 font-semibold">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                    Total deudas bancarias y financieras
                  </td>
                  {flow.arsCols.map((c) => (
                    <td key={c.ym} className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                      {formatArs(-c.deudasBancarias)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </SiteDetailsAccordion>

      <SiteDetailsAccordion title="Detalle mensual en pesos" count={filteredItems.length}>
        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Concepto
                </th>
                {flow.months.map((ym, idx) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {idx === 0 && ym === startYm ? `${formatMonthLabel(ym, 'short')} (rest.)` : formatMonthLabel(ym, 'short')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                    <span className="text-[11px] text-[var(--muted)] mr-1.5">{item.group} ·</span>
                    {item.label}
                  </td>
                  {item.values.map((v, i) => (
                    <td
                      key={flow.months[i]}
                      className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${
                        v >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
                      }`}
                    >
                      {formatArs(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SiteDetailsAccordion>

      <SiteDetailsAccordion title="Notas del flujo" count={notes.length}>
        <div className="space-y-3">
          <input
            type="text"
            value={notesQuery}
            onChange={(e) => setNotesQuery(e.target.value)}
            placeholder="Buscar en notas del flujo"
            className="h-8 w-full max-w-xs rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
          />
          <ul className="space-y-1.5 text-xs text-[var(--muted)] list-disc pl-4">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      </SiteDetailsAccordion>
    </div>
  );
};
