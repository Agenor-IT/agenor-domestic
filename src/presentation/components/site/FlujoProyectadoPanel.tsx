import React, { useMemo, useState } from 'react';
import type { DiarioBookId, selectFlowProjection } from '../../../application/site/SiteAnalyticsSelectors';
import { formatMonthLabel } from '../../../domain/shared/PeriodFilter';
import { SiteDetailsAccordion, formatArs } from './SitePrimitives';
import type { SourceBreakdownItem, SourceDrilldownRequest } from './SourceDrilldownDrawer';

interface FlujoProyectadoPanelProps {
  flow: ReturnType<typeof selectFlowProjection>;
  startYm: string;
  searchQuery: string;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
  onOpenInDiario?: (req: SourceDrilldownRequest) => void;
  onNavigateTab?: (tab: string) => void;
}

export const FlujoProyectadoPanel: React.FC<FlujoProyectadoPanelProps> = ({
  flow,
  startYm,
  searchQuery,
  onDrilldown,
  onOpenInDiario,
  onNavigateTab,
}) => {
  const [financingOpen, setFinancingOpen] = useState<boolean>(false);
  const [registeredDebtsOpen, setRegisteredDebtsOpen] = useState<boolean>(false);

  const registeredCreditors = useMemo(
    () => [...new Set(flow.bankDebtRows.map((r) => r.creditor).filter(Boolean))],
    [flow.bankDebtRows]
  );
  const projectedCreditors = useMemo(
    () => [...new Set(flow.projectedDebtRows.map((r) => r.label).filter(Boolean))],
    [flow.projectedDebtRows]
  );
  const allDebtCreditors = useMemo(
    () => [...new Set([...registeredCreditors, ...projectedCreditors])],
    [registeredCreditors, projectedCreditors]
  );

  const simulation = useMemo(() => {
    let running = flow.arsCols[0]?.saldoInicial ?? 0;

    const cols = flow.arsCols.map((col, idx) => {
      const simFinancing = Math.round(
        flow.projectedDebtRows.reduce((s, r) => s + Math.max(0, -(r.values[idx] ?? 0)), 0) * 100
      ) / 100;
      const neto =
        Math.round((col.neto - simFinancing) * 100) / 100;

      const saldoInicial = running;
      const saldoFinal = Math.round((saldoInicial + neto) * 100) / 100;
      running = saldoFinal;

      return {
        ...col,
        simFinancing,
        totalDebts: Math.round((col.deudasBancarias + simFinancing) * 100) / 100,
        saldoInicial,
        neto,
        saldoFinal,
      };
    });

    const nextSix = cols.slice(1, 7);
    const avgBase = nextSix.length > 0 ? nextSix : cols;
    const avgDebtsNext6 = avgBase.reduce((s, c) => s + c.totalDebts, 0) / Math.max(1, avgBase.length);
    const avgNetNext6 = avgBase.reduce((s, c) => s + c.neto, 0) / Math.max(1, avgBase.length);

    return {
      cols,
      avgDebtsNext6,
      avgNetNext6,
      currentMonthEnd: cols[0]?.saldoFinal ?? 0,
      horizonEnd: cols[cols.length - 1]?.saldoFinal ?? 0,
    };
  }, [flow.arsCols, flow.projectedDebtRows]);

  const q = searchQuery.trim().toLowerCase();

  const summaryRows = useMemo(() => {
    const list = [
      {
        key: 'saldoInicial',
        label: 'Saldo inicial',
        book: 'bancos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: simulation.cols.map((c) => c.saldoInicial),
        positive: false,
        negative: false,
        highlight: false,
        dynamicSign: false,
        onClick: undefined as (() => void) | undefined,
      },
      {
        key: 'cobros',
        label: 'Cobros proyectados',
        book: 'ingresos' as DiarioBookId,
        sourceTab: 'presupuesto-ingresos',
        sourceTabLabel: 'Ir a Estructura de Ingresos',
        values: simulation.cols.map((c) => c.cobros),
        positive: true,
        negative: false,
        highlight: false,
        dynamicSign: false,
        onClick: undefined as (() => void) | undefined,
      },
      {
        key: 'pagosEfectivo',
        label: 'Pagos operativos (efectivo y transferencia)',
        book: 'egresos' as DiarioBookId,
        sourceTab: 'presupuesto-egresos',
        sourceTabLabel: 'Ir a Estructura de Egresos',
        values: simulation.cols.map((c) => -c.pagosEfectivo),
        positive: false,
        negative: true,
        highlight: false,
        dynamicSign: false,
        onClick: undefined as (() => void) | undefined,
      },
      {
        key: 'cuotasTarjeta',
        label: 'Pagos de tarjeta de crédito (resumen y cuotas)',
        book: 'tarjetas' as DiarioBookId,
        sourceTab: 'planificador',
        sourceTabLabel: 'Ir a Planificador',
        values: simulation.cols.map((c) => -c.cuotasTarjeta),
        positive: false,
        negative: true,
        highlight: false,
        dynamicSign: false,
        onClick: undefined as (() => void) | undefined,
      },
      ...(simulation.cols.some((c) => Math.abs(c.tarjetaUsdArs) > 0.005)
        ? [
            {
              key: 'tarjetaUsdArs',
              label: `Pago tarjeta USD (en pesos · TC $ ${flow.usdRate})`,
              book: 'tarjetas-usd' as DiarioBookId,
              sourceTab: 'presupuesto-egresos' as string | undefined,
              sourceTabLabel: 'Ir a Estructura de Egresos' as string | undefined,
              values: simulation.cols.map((c) => -c.tarjetaUsdArs),
              positive: false,
              negative: true,
              highlight: false,
              dynamicSign: false,
              onClick: undefined as (() => void) | undefined,
            },
          ]
        : []),
      {
        key: 'deudasBancarias',
        label:
          registeredCreditors.length > 0
            ? `Deudas bancarias registradas (${registeredCreditors.join(' / ')})`
            : 'Deudas bancarias registradas',
        book: 'deudas' as DiarioBookId,
        sourceTab: 'deudas',
        sourceTabLabel: 'Ir a Deudas',
        values: simulation.cols.map((c) => -c.deudasBancarias),
        positive: false,
        negative: true,
        highlight: false,
        dynamicSign: false,
        onClick: () => {
          setRegisteredDebtsOpen(true);
          requestAnimationFrame(() => {
            document.getElementById('flujo-detalle-registradas')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        },
      },
      {
        key: 'simFinancing',
        label:
          projectedCreditors.length > 0
            ? `Financiaciones a negociar (${projectedCreditors.join(' / ')})`
            : 'Financiaciones a negociar',
        book: 'deudas' as DiarioBookId,
        sourceTab: 'deudas',
        sourceTabLabel: 'Ir a Deudas',
        values: simulation.cols.map((c) => -c.simFinancing),
        positive: false,
        negative: true,
        highlight: false,
        dynamicSign: false,
        onClick: () => {
          setFinancingOpen(true);
          requestAnimationFrame(() => {
            document.getElementById('flujo-detalle-financiaciones')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        },
      },
      ...(simulation.cols.some((c) => Math.abs(c.otrosPagos) > 0.005)
        ? [
            {
              key: 'otrosPagos',
              label: 'Otros pagos previstos en pesos',
              book: 'egresos' as DiarioBookId,
              sourceTab: 'planificador',
              sourceTabLabel: 'Ir a Planificador',
              values: simulation.cols.map((c) => -c.otrosPagos),
              positive: false,
              negative: true,
              highlight: false,
              dynamicSign: false,
              onClick: undefined as (() => void) | undefined,
            },
          ]
        : []),
      {
        key: 'neto',
        label: 'Flujo neto proyectado',
        book: 'bancos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: simulation.cols.map((c) => c.neto),
        positive: false,
        negative: false,
        highlight: true,
        dynamicSign: true,
        onClick: undefined as (() => void) | undefined,
      },
      {
        key: 'saldoFinal',
        label: 'Saldo final proyectado',
        book: 'bancos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: simulation.cols.map((c) => c.saldoFinal),
        positive: false,
        negative: false,
        highlight: true,
        dynamicSign: true,
        onClick: undefined as (() => void) | undefined,
      },
    ];
    return !q ? list : list.filter((r) => r.label.toLowerCase().includes(q));
  }, [simulation.cols, flow.usdRate, registeredCreditors, projectedCreditors, q]);

  const registeredDebtDetailRows = useMemo(
    () =>
      flow.bankDebtRows.map((r) => ({
        id: r.id,
        label: r.concept ? `${r.creditor} · ${r.concept}` : r.creditor,
        values: r.values,
      })),
    [flow.bankDebtRows]
  );

  const filteredRegisteredDebtRows = useMemo(
    () => (!q ? registeredDebtDetailRows : registeredDebtDetailRows.filter((r) => r.label.toLowerCase().includes(q))),
    [registeredDebtDetailRows, q]
  );

  const financingDetailRows = useMemo(
    () =>
      flow.projectedDebtRows.map((r) => ({
        id: r.id,
        label: r.sublabel ? `${r.label} · ${r.sublabel}` : r.label,
        values: r.values,
      })),
    [flow.projectedDebtRows]
  );

  const filteredFinancingRows = useMemo(
    () => (!q ? financingDetailRows : financingDetailRows.filter((r) => r.label.toLowerCase().includes(q))),
    [financingDetailRows, q]
  );

  const buildProjectedItems = (rowKey: string, idx: number): SourceBreakdownItem[] => {
    const col = simulation.cols[idx];
    if (!col) return [];
    const fromDetail = (rows: typeof flow.flowDetails.cobros): SourceBreakdownItem[] =>
      rows
        .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
        .map((r) => {
          const attachSub = r.subItems && r.subItems.length > 0 && (rowKey !== 'pagosEfectivo' || idx === 0);
          return {
            id: `${rowKey}-${r.id}-${idx}`,
            concept: r.label,
            detail: r.sublabel,
            amount: r.values[idx],
            currency: 'ARS' as const,
            ...(attachSub ? { subItems: r.subItems, subItemsTitle: r.subItemsTitle } : {}),
          };
        });

    switch (rowKey) {
      case 'saldoInicial':
        if (idx === 0) {
          return flow.liquidAccountsArs
            .filter((a) => Math.abs(a.balanceArs) >= 0.005)
            .map((a) => ({
              id: `proj-liq-${a.code}`,
              concept: a.name,
              detail: `Cuenta ${a.code} · Liquidez real al inicio`,
              amount: a.balanceArs,
              currency: 'ARS' as const,
            }));
        }
        return [
          {
            id: `proj-prev-end-${idx}`,
            concept: 'Saldo final proyectado del mes anterior',
            detail: formatMonthLabel(flow.months[idx - 1], 'long'),
            amount: col.saldoInicial,
            currency: 'ARS',
          },
        ];
      case 'cobros':
        return fromDetail(flow.flowDetails.cobros);
      case 'pagosEfectivo':
        return fromDetail(flow.flowDetails.pagosEfectivo);
      case 'cuotasTarjeta':
        return fromDetail(flow.flowDetails.cuotasTarjeta);
      case 'tarjetaUsdArs':
        return fromDetail(flow.flowDetails.tarjetaUsd);
      case 'deudasBancarias':
        return fromDetail(flow.flowDetails.deudasBancarias);
      case 'simFinancing':
        return financingDetailRows
          .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
          .map((r) => ({
            id: `proj-${r.id}-${idx}`,
            concept: r.label,
            detail: 'Deuda proyectada registrada en Deudas',
            amount: r.values[idx],
            currency: 'ARS' as const,
          }));
      case 'otrosPagos':
        return fromDetail(flow.flowDetails.otrosPagos);
      case 'neto':
      case 'saldoFinal': {
        const parts: SourceBreakdownItem[] = [];
        if (rowKey === 'saldoFinal') {
          parts.push({
            id: `proj-sf-si-${idx}`,
            concept: 'Saldo inicial del mes',
            amount: col.saldoInicial,
            currency: 'ARS',
          });
        }
        if (Math.abs(col.cobros) >= 0.005) parts.push({ id: `proj-n-c-${idx}`, concept: 'Cobros proyectados', amount: col.cobros, currency: 'ARS' });
        if (Math.abs(col.pagosEfectivo) >= 0.005) parts.push({ id: `proj-n-p-${idx}`, concept: 'Pagos operativos', amount: -col.pagosEfectivo, currency: 'ARS' });
        if (Math.abs(col.cuotasTarjeta) >= 0.005) parts.push({ id: `proj-n-t-${idx}`, concept: 'Tarjetas ARS', amount: -col.cuotasTarjeta, currency: 'ARS' });
        if (Math.abs(col.tarjetaUsdArs) >= 0.005) parts.push({ id: `proj-n-tusd-${idx}`, concept: 'Pago tarjeta USD (ARS)', amount: -col.tarjetaUsdArs, currency: 'ARS' });
        if (Math.abs(col.deudasBancarias) >= 0.005) parts.push({ id: `proj-n-d-${idx}`, concept: 'Deudas bancarias registradas', amount: -col.deudasBancarias, currency: 'ARS' });
        if (Math.abs(col.simFinancing) >= 0.005) parts.push({ id: `proj-n-s-${idx}`, concept: 'Financiaciones a negociar', amount: -col.simFinancing, currency: 'ARS' });
        if (Math.abs(col.otrosPagos) >= 0.005) parts.push({ id: `proj-n-o-${idx}`, concept: 'Otros pagos previstos', amount: -col.otrosPagos, currency: 'ARS' });
        if (Math.abs(col.compraUsdArs) >= 0.005) parts.push({ id: `proj-n-u-${idx}`, concept: 'Compra de dólares', amount: -col.compraUsdArs, currency: 'ARS' });
        if (Math.abs(col.reintegroImpuestos) >= 0.005) parts.push({ id: `proj-n-r-${idx}`, concept: 'Reintegro impuestos', amount: col.reintegroImpuestos, currency: 'ARS' });
        return parts;
      }
      default:
        return [];
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 KPIs de viabilidad */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="site-hero-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Cierre mes en curso</p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              simulation.currentMonthEnd >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
            }`}
          >
            {formatArs(simulation.currentMonthEnd)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">Saldo real estimado al fin de {startYm}</p>
        </div>

        <div className="site-warn-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Deudas totales prom. (6m)</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--warn,#f1c27b)]">
            {formatArs(simulation.avgDebtsNext6)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {allDebtCreditors.length > 0 ? allDebtCreditors.join(' + ') : 'Deudas confirmadas y proyectadas'}
          </p>
        </div>

        <div className="site-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Flujo neto prom. (6m)</p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              simulation.avgNetNext6 >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
            }`}
          >
            {formatArs(simulation.avgNetNext6)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
            {simulation.avgNetNext6 >= 0
              ? 'Capacidad positiva mensual'
              : `Falta generar ${formatArs(Math.abs(simulation.avgNetNext6))}/mes`}
          </p>
        </div>

        <div className="site-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Saldo cierre horizonte</p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              simulation.horizonEnd >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
            }`}
          >
            {formatArs(simulation.horizonEnd)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">Caja acumulada al mes 12</p>
        </div>
      </section>

      {/* Tabla principal proyectada */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[var(--text)]">
          Flujo proyectado en pesos (Presupuesto + Financiaciones)
        </h2>
        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Concepto proyectado
                </th>
                {flow.months.map((ym, idx) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {idx === 0 && ym === startYm ? `${formatMonthLabel(ym, 'short')} (rest.)` : formatMonthLabel(ym, 'short')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summaryRows.map((row) => (
                <tr
                  key={row.label}
                  className={`border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)] ${
                    row.highlight ? 'bg-[#1b2437]/40 font-semibold' : ''
                  }`}
                >
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                    <button
                      type="button"
                      onClick={() => {
                        if (row.onClick) {
                          row.onClick();
                        } else if (row.sourceTab) {
                          onNavigateTab?.(row.sourceTab);
                        } else {
                          onOpenInDiario?.({
                            title: `Proyectado · ${row.label}`,
                            book: row.book,
                          });
                        }
                      }}
                      title={
                        row.onClick
                          ? 'Hacer clic para abrir el detalle de financiaciones abajo'
                          : 'Ir a la fuente del cálculo'
                      }
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {row.label}
                    </button>
                  </td>
                  {row.values.map((val, idx) => {
                    const ym = flow.months[idx];
                    return (
                      <td
                        key={ym}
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
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `${row.label} · ${formatMonthLabel(ym, 'long')}`,
                              book: row.book,
                              month: ym,
                              sourceTab: row.sourceTab,
                              sourceTabLabel: row.sourceTabLabel,
                              sourceKindLabel: 'Simulación de flujo proyectado',
                              currency: 'ARS',
                              items: buildProjectedItems(row.key, idx),
                            })
                          }
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {formatArs(val)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Acordeón detalle de financiaciones */}
      <SiteDetailsAccordion
        id="flujo-detalle-registradas"
        title="Detalle de deudas registradas"
        count={filteredRegisteredDebtRows.length}
        isOpen={registeredDebtsOpen}
        onToggle={setRegisteredDebtsOpen}
      >
        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Acreedor / Préstamo
                </th>
                {flow.months.map((ym, idx) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {idx === 0 && ym === startYm ? `${formatMonthLabel(ym, 'short')} (rest.)` : formatMonthLabel(ym, 'short')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRegisteredDebtRows.map((item) => (
                <tr key={item.id} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap font-medium text-[var(--text)]">
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.('deudas')}
                      title="Ir a Deudas"
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </td>
                  {item.values.map((v, i) => {
                    const ym = flow.months[i];
                    return (
                      <td
                        key={ym}
                        className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${
                          Math.abs(v) < 0.005 ? 'text-[var(--muted)]' : 'text-[var(--red)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `${item.label} · ${formatMonthLabel(ym, 'long')}`,
                              book: 'deudas',
                              month: ym,
                              sourceTab: 'deudas',
                              sourceTabLabel: 'Ir a Deudas',
                              sourceKindLabel: 'Deuda registrada',
                              currency: 'ARS',
                              items:
                                Math.abs(v) >= 0.005
                                  ? [
                                      {
                                        id: `${item.id}-${ym}`,
                                        concept: item.label,
                                        detail: 'Cuota registrada en Deudas',
                                        amount: v,
                                        currency: 'ARS',
                                      },
                                    ]
                                  : [],
                            })
                          }
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {formatArs(v)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t border-[var(--line)] bg-[#1b2437]/40 font-semibold">
                <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                  Total deudas registradas
                </td>
                {simulation.cols.map((c) => (
                  <td key={c.ym} className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                    {formatArs(-c.deudasBancarias)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </SiteDetailsAccordion>

      <SiteDetailsAccordion
        id="flujo-detalle-financiaciones"
        title="Detalle de financiaciones proyectadas"
        count={filteredFinancingRows.length}
        isOpen={financingOpen}
        onToggle={setFinancingOpen}
      >
        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  Financiación / Préstamo
                </th>
                {flow.months.map((ym, idx) => (
                  <th key={ym} className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {idx === 0 && ym === startYm ? `${formatMonthLabel(ym, 'short')} (rest.)` : formatMonthLabel(ym, 'short')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredFinancingRows.map((item) => (
                <tr key={item.id} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                  <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap font-medium text-[var(--text)]">
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.('deudas')}
                      title="Ir a Deudas"
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </td>
                  {item.values.map((v, i) => {
                    const ym = flow.months[i];
                    return (
                      <td
                        key={ym}
                        className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${
                          Math.abs(v) < 0.005 ? 'text-[var(--muted)]' : 'text-[var(--red)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `${item.label} · ${formatMonthLabel(ym, 'long')}`,
                              book: 'deudas',
                              month: ym,
                              sourceTab: 'deudas',
                              sourceTabLabel: 'Ir a Deudas',
                              sourceKindLabel: 'Simulación de financiación',
                              currency: 'ARS',
                              items:
                                Math.abs(v) >= 0.005
                                  ? [
                                      {
                                        id: `${item.id}-${ym}`,
                                        concept: item.label,
                                        detail: 'Cuota simulada del escenario actual',
                                        amount: v,
                                        currency: 'ARS',
                                      },
                                    ]
                                  : [],
                            })
                          }
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {formatArs(v)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t border-[var(--line)] bg-[#1b2437]/40 font-semibold">
                <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 whitespace-nowrap text-[var(--text)]">
                  Total financiaciones a negociar
                </td>
                {simulation.cols.map((c) => (
                  <td key={c.ym} className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--red)]">
                    {formatArs(-c.simFinancing)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </SiteDetailsAccordion>
    </div>
  );
};
