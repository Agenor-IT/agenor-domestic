import React, { useMemo, useState } from 'react';
import {
  DomesticSiteDataset,
  selectFlowProjection,
} from '../../../application/site/SiteAnalyticsSelectors';
import { PeriodFilterState, formatMonthLabel, resolveMatrixMonths } from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import { SiteDetailsAccordion, formatArs, formatUsd } from './SitePrimitives';
import { FlujoProyectadoPanel } from './FlujoProyectadoPanel';

type FlowDetailKey = 'cobros' | 'pagosEfectivo' | 'cuotasTarjeta' | 'deudasBancarias' | 'otrosPagos';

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
  const [viewMode, setViewMode] = useState<'real' | 'proyectado'>('real');
  const [openDetail, setOpenDetail] = useState<Record<FlowDetailKey, boolean>>({
    cobros: false,
    pagosEfectivo: false,
    cuotasTarjeta: false,
    deudasBancarias: false,
    otrosPagos: false,
  });
  const startYm = argentinaDate().slice(0, 7);
  const matrixMonths = useMemo(() => resolveMatrixMonths(periodFilter, startYm, 12), [periodFilter, startYm]);

  const flow = useMemo(() => selectFlowProjection(dataset, startYm, matrixMonths), [dataset, startYm, matrixMonths]);
  const q = searchQuery.trim().toLowerCase();

  const handleSelectConcept = (key: FlowDetailKey) => {
    setOpenDetail((prev) => ({ ...prev, [key]: true }));
    requestAnimationFrame(() => {
      document.getElementById(`flujo-detalle-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const arsRows = useMemo(
    () => [
      { label: 'Saldo inicial', values: flow.arsCols.map((c) => c.saldoInicial), highlight: false, dynamicSign: false, detailKey: undefined as FlowDetailKey | undefined },
      { label: 'Cobros previstos', values: flow.arsCols.map((c) => c.cobros), positive: true, dynamicSign: false, detailKey: 'cobros' as FlowDetailKey },
      { label: 'Pagos operativos (efectivo y transferencia)', values: flow.arsCols.map((c) => -c.pagosEfectivo), negative: true, dynamicSign: false, detailKey: 'pagosEfectivo' as FlowDetailKey },
      { label: 'Pagos de tarjeta de crédito (resumen y cuotas)', values: flow.arsCols.map((c) => -c.cuotasTarjeta), negative: true, dynamicSign: false, detailKey: 'cuotasTarjeta' as FlowDetailKey },
      { label: 'Deudas bancarias y financieras', values: flow.arsCols.map((c) => -c.deudasBancarias), negative: true, dynamicSign: false, detailKey: 'deudasBancarias' as FlowDetailKey },
      { label: 'Otros pagos previstos en pesos', values: flow.arsCols.map((c) => -c.otrosPagos), negative: true, dynamicSign: false, detailKey: 'otrosPagos' as FlowDetailKey },
      { label: 'Compra de dólares · costo en pesos', values: flow.arsCols.map((c) => -c.compraUsdArs), dynamicSign: false, detailKey: undefined as FlowDetailKey | undefined },
      { label: 'Reintegro estimado de impuestos · ARS', values: flow.arsCols.map((c) => c.reintegroImpuestos), positive: true, dynamicSign: false, detailKey: undefined as FlowDetailKey | undefined },
      { label: 'Flujo neto', values: flow.arsCols.map((c) => c.neto), highlight: true, dynamicSign: true, detailKey: undefined as FlowDetailKey | undefined },
      { label: 'Saldo final', values: flow.arsCols.map((c) => c.saldoFinal), highlight: true, dynamicSign: true, detailKey: undefined as FlowDetailKey | undefined },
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

  const detailSections = useMemo(() => {
    const filterRows = <T extends { label: string; sublabel?: string }>(rows: T[]) =>
      !q
        ? rows
        : rows.filter(
            (r) =>
              r.label.toLowerCase().includes(q) ||
              (r.sublabel || '').toLowerCase().includes(q)
          );

    const list: {
      key: FlowDetailKey;
      title: string;
      totalLabel: string;
      emptyMessage: string;
      positive: boolean;
      rows: typeof flow.flowDetails.cobros;
      totals: number[];
    }[] = [
      {
        key: 'cobros',
        title: 'Detalle de cobros previstos',
        totalLabel: 'Total cobros previstos',
        emptyMessage: 'No hay cobros recurrentes activos cargados.',
        positive: true,
        rows: filterRows(flow.flowDetails.cobros),
        totals: flow.arsCols.map((c) => c.cobros),
      },
      {
        key: 'pagosEfectivo',
        title: 'Detalle de pagos operativos (efectivo y transferencia)',
        totalLabel: 'Total pagos operativos',
        emptyMessage: 'No hay pagos operativos activos en efectivo/transferencia.',
        positive: false,
        rows: filterRows(flow.flowDetails.pagosEfectivo),
        totals: flow.arsCols.map((c) => -c.pagosEfectivo),
      },
      {
        key: 'cuotasTarjeta',
        title: 'Detalle de pagos de tarjeta de crédito (resumen y cuotas)',
        totalLabel: 'Total pagos de tarjeta',
        emptyMessage: 'No hay resúmenes ni cuotas de tarjeta programadas.',
        positive: false,
        rows: filterRows(flow.flowDetails.cuotasTarjeta),
        totals: flow.arsCols.map((c) => -c.cuotasTarjeta),
      },
      {
        key: 'deudasBancarias',
        title: 'Detalle de deudas bancarias y financieras',
        totalLabel: 'Total deudas bancarias y financieras',
        emptyMessage: 'No hay deudas bancarias ni financieras activas con cronograma cargado en Deudas.',
        positive: false,
        rows: filterRows(flow.flowDetails.deudasBancarias),
        totals: flow.arsCols.map((c) => -c.deudasBancarias),
      },
    ];

    if (flow.flowDetails.otrosPagos.length > 0) {
      list.push({
        key: 'otrosPagos',
        title: 'Detalle de otros pagos previstos',
        totalLabel: 'Total otros pagos previstos',
        emptyMessage: 'Sin facturas adicionales programadas.',
        positive: false,
        rows: filterRows(flow.flowDetails.otrosPagos),
        totals: flow.arsCols.map((c) => -c.otrosPagos),
      });
    }

    return list;
  }, [flow.flowDetails, flow.arsCols, q]);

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
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            {viewMode === 'real' ? 'Proyección 12 meses · Datos confirmados' : 'Presupuesto y deudas con financiaciones proyectadas'}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            {viewMode === 'real' ? 'Flujo de caja real' : 'Flujo de caja proyectado'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--panel)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('real')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'real'
                  ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Flujo de caja real
            </button>
            <button
              type="button"
              onClick={() => setViewMode('proyectado')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'proyectado'
                  ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Flujo de caja proyectado
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenCardsPlanner}
            className="rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
          >
            Planificar tarjetas y vencimientos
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

      {viewMode === 'proyectado' ? (
        <FlujoProyectadoPanel flow={flow} startYm={startYm} searchQuery={searchQuery} />
      ) : (
        <>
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
                    {row.detailKey ? (
                      <button
                        type="button"
                        onClick={() => handleSelectConcept(row.detailKey!)}
                        title="Hacer clic para abrir el detalle abajo"
                        className="text-left font-medium text-[var(--navy)] hover:underline"
                      >
                        {row.label}
                      </button>
                    ) : (
                      row.label
                    )}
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

      {detailSections.map((sec) => (
        <SiteDetailsAccordion
          key={sec.key}
          id={`flujo-detalle-${sec.key}`}
          title={sec.title}
          count={sec.rows.length}
          isOpen={openDetail[sec.key]}
          onToggle={(isOpen) => setOpenDetail((prev) => ({ ...prev, [sec.key]: isOpen }))}
        >
          {sec.rows.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">{sec.emptyMessage}</p>
          ) : (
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
                  {sec.rows.map((item) => (
                    <tr key={item.id} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                      <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                        <span className="font-medium">{item.label}</span>
                        {item.sublabel && (
                          <span className="text-[11px] text-[var(--muted)] ml-1.5">· {item.sublabel}</span>
                        )}
                      </td>
                      {item.values.map((v, i) => (
                        <td
                          key={flow.months[i]}
                          className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${
                            Math.abs(v) < 0.005
                              ? 'text-[var(--muted)]'
                              : v >= 0
                              ? 'text-[var(--green)]'
                              : 'text-[var(--red)]'
                          }`}
                        >
                          {formatArs(v)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-t border-[var(--line)] bg-[#1b2437]/40 font-semibold">
                    <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                      {sec.totalLabel}
                    </td>
                    {sec.totals.map((tot, i) => (
                      <td
                        key={flow.months[i]}
                        className={`px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap ${
                          sec.positive ? 'text-[var(--green)]' : 'text-[var(--red)]'
                        }`}
                      >
                        {formatArs(tot)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </SiteDetailsAccordion>
      ))}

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
        </>
      )}
    </div>
  );
};
