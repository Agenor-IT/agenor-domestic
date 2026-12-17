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

const BNA_PRESETS = [
  { id: '120|14|UVA', label: '120c UVA · 14% TNA (BNA Regularización)', months: 120, tna: 14 },
  { id: '120|12|UVA', label: '120c UVA · 12% TNA (BNA con haberes)', months: 120, tna: 12 },
  { id: '96|29|ARS', label: '96c Pesos · 29% TNA (BNA Tarjetas Digital)', months: 96, tna: 29 },
  { id: '60|29|ARS', label: '60c Pesos · 29% TNA (Pesos mediano plazo)', months: 60, tna: 29 },
  { id: '48|35|ARS', label: '48c Pesos · 35% TNA (Escenario exigente)', months: 48, tna: 35 },
  { id: '36|35|ARS', label: '36c Pesos · 35% TNA (Escenario duro)', months: 36, tna: 35 },
  { id: '0|0|NONE', label: 'Sin incluir refinanciación BNA', months: 0, tna: 0 },
] as const;

function calcFrenchPmt(tnaPct: number, months: number, principal: number): number {
  if (months <= 0 || principal <= 0) return 0;
  const r = tnaPct / 100 / 12;
  if (r === 0) return principal / months;
  const buildProjectedItems = (rowKey: string, idx: number): SourceBreakdownItem[] => {
    const col = simulation.cols[idx];
    if (!col) return [];
    const fromDetail = (rows: typeof flow.flowDetails.cobros) =>
      rows
        .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
        .map((r) => ({
          id: `${rowKey}-${r.id}-${idx}`,
          concept: r.label,
          detail: r.sublabel,
          amount: r.values[idx],
          currency: 'ARS' as const,
        }));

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
      case 'cobros': {
        const items = fromDetail(flow.flowDetails.cobros);
        const isPartial = idx === 0 && col.ym === startYm;
        if (!isPartial && extraIncome > 0) {
          items.push({
            id: `proj-extra-inc-${idx}`,
            concept: 'Ingresos extra simulados',
            detail: 'Ajuste de simulación',
            amount: extraIncome,
            currency: 'ARS',
          });
        }
        return items;
      }
      case 'pagosEfectivo':
        return fromDetail(flow.flowDetails.pagosEfectivo);
      case 'cuotasTarjeta':
        return fromDetail(flow.flowDetails.cuotasTarjeta);
      case 'deudasBancarias':
        return fromDetail(flow.flowDetails.deudasBancarias);
      case 'simFinancing':
        return financingDetailRows
          .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
          .map((r) => ({
            id: `proj-${r.id}-${idx}`,
            concept: r.label,
            detail: 'Escenario de refinanciación seleccionado',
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
        if (Math.abs(col.cuotasTarjeta) >= 0.005) parts.push({ id: `proj-n-t-${idx}`, concept: 'Tarjetas', amount: -col.cuotasTarjeta, currency: 'ARS' });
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

  return (principal * (r * Math.pow(1 + r, months))) / (Math.pow(1 + r, months) - 1);
}

export const FlujoProyectadoPanel: React.FC<FlujoProyectadoPanelProps> = ({
  flow,
  startYm,
  searchQuery,
  onDrilldown,
  onOpenInDiario,
  onNavigateTab,
}) => {
  const [bnaPresetId, setBnaPresetId] = useState<string>('120|14|UVA');
  const [bnaDiscountPct, setBnaDiscountPct] = useState<number>(0);
  const [hipMonthly, setHipMonthly] = useState<number>(305000);
  const [sgrMonths, setSgrMonths] = useState<number>(6);
  const [includeSgrCurrent, setIncludeSgrCurrent] = useState<boolean>(true);
  const [extraIncome, setExtraIncome] = useState<number>(0);
  const [financingOpen, setFinancingOpen] = useState<boolean>(false);

  const selectedBna = useMemo(
    () => BNA_PRESETS.find((p) => p.id === bnaPresetId) ?? BNA_PRESETS[0],
    [bnaPresetId]
  );

  const simulation = useMemo(() => {
    const bnaPrincipal = 19655000 * (1 - bnaDiscountPct / 100);
    const bnaInstallment = calcFrenchPmt(selectedBna.tna, selectedBna.months, bnaPrincipal);
    const sgrInstallment = sgrMonths === 6 ? 157103.37 : sgrMonths === 12 ? 83934.92 : 0;

    let running = flow.arsCols[0]?.saldoInicial ?? 0;

    const cols = flow.arsCols.map((col, idx) => {
      const isPartial = idx === 0 && col.ym === startYm;
      const bnaDue = isPartial ? 0 : bnaInstallment;
      const hipDue = isPartial ? 0 : hipMonthly;
      const sgrDue = isPartial || sgrMonths === 0 || idx > sgrMonths ? 0 : sgrInstallment;
      const sgrCurrentDue = isPartial || !includeSgrCurrent ? 0 : 130000;
      const simFinancing = bnaDue + hipDue + sgrDue + sgrCurrentDue;
      const cobros = col.cobros + (isPartial ? 0 : extraIncome);

      const neto =
        cobros -
        col.pagosEfectivo -
        col.cuotasTarjeta -
        col.deudasBancarias -
        simFinancing -
        col.otrosPagos -
        col.compraUsdArs +
        col.reintegroImpuestos;

      const saldoInicial = running;
      const saldoFinal = saldoInicial + neto;
      running = saldoFinal;

      return {
        ...col,
        cobros,
        bnaDue,
        hipDue,
        sgrDue,
        sgrCurrentDue,
        simFinancing,
        totalDebts: col.deudasBancarias + simFinancing,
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
  }, [flow.arsCols, startYm, selectedBna, bnaDiscountPct, hipMonthly, sgrMonths, includeSgrCurrent, extraIncome]);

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
        label: 'Cobros proyectados (histórico + extra)',
        book: 'ingresos' as DiarioBookId,
        sourceTab: 'presupuesto-editor',
        sourceTabLabel: 'Editar ingresos',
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
        sourceTab: 'presupuesto-editor',
        sourceTabLabel: 'Editar presupuesto',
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
      {
        key: 'deudasBancarias',
        label: 'Deudas bancarias registradas (Supervielle / Procrear)',
        book: 'deudas' as DiarioBookId,
        sourceTab: 'deudas',
        sourceTabLabel: 'Ir a Deudas',
        values: simulation.cols.map((c) => -c.deudasBancarias),
        positive: false,
        negative: true,
        highlight: false,
        dynamicSign: false,
        onClick: undefined as (() => void) | undefined,
      },
      {
        key: 'simFinancing',
        label: 'Financiaciones a negociar (BNA / Hipotecario / SGR)',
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
  }, [simulation.cols, q]);

  const financingDetailRows = useMemo(
    () => [
      {
        id: 'sim-bna',
        label: `Banco Nación (${selectedBna.months > 0 ? `${selectedBna.months}c · quita ${bnaDiscountPct}%` : 'sin incluir'})`,
        values: simulation.cols.map((c) => -c.bnaDue),
      },
      {
        id: 'sim-hip',
        label: 'Banco Hipotecario / Procrear (cuota corriente)',
        values: simulation.cols.map((c) => -c.hipDue),
      },
      {
        id: 'sim-sgr',
        label: `Garantizar SGR (${sgrMonths > 0 ? `mora ${sgrMonths}c` : 'sin incluir'})`,
        values: simulation.cols.map((c) => -c.sgrDue),
      },
      {
        id: 'sim-sgr-cur',
        label: 'Préstamo BNA avalado (cuota corriente $ 130.000)',
        values: simulation.cols.map((c) => -c.sgrCurrentDue),
      },
    ],
    [simulation.cols, selectedBna, bnaDiscountPct, sgrMonths]
  );

  const filteredFinancingRows = useMemo(
    () => (!q ? financingDetailRows : financingDetailRows.filter((r) => r.label.toLowerCase().includes(q))),
    [financingDetailRows, q]
  );

  const baseNextIncome = flow.arsCols[1]?.cobros ?? flow.arsCols[0]?.cobros ?? 0;

  const buildProjectedItems = (rowKey: string, idx: number): SourceBreakdownItem[] => {
    const col = simulation.cols[idx];
    if (!col) return [];
    const fromDetail = (rows: typeof flow.flowDetails.cobros) =>
      rows
        .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
        .map((r) => ({
          id: `${rowKey}-${r.id}-${idx}`,
          concept: r.label,
          detail: r.sublabel,
          amount: r.values[idx],
          currency: 'ARS' as const,
        }));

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
      case 'cobros': {
        const items = fromDetail(flow.flowDetails.cobros);
        const isPartial = idx === 0 && col.ym === startYm;
        if (!isPartial && extraIncome > 0) {
          items.push({
            id: `proj-extra-inc-${idx}`,
            concept: 'Ingresos extra simulados',
            detail: 'Ajuste de simulación',
            amount: extraIncome,
            currency: 'ARS',
          });
        }
        return items;
      }
      case 'pagosEfectivo':
        return fromDetail(flow.flowDetails.pagosEfectivo);
      case 'cuotasTarjeta':
        return fromDetail(flow.flowDetails.cuotasTarjeta);
      case 'deudasBancarias':
        return fromDetail(flow.flowDetails.deudasBancarias);
      case 'simFinancing':
        return financingDetailRows
          .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
          .map((r) => ({
            id: `proj-${r.id}-${idx}`,
            concept: r.label,
            detail: 'Escenario de refinanciación seleccionado',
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
        if (Math.abs(col.cuotasTarjeta) >= 0.005) parts.push({ id: `proj-n-t-${idx}`, concept: 'Tarjetas', amount: -col.cuotasTarjeta, currency: 'ARS' });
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
      {/* Controles de simulación financiera */}
      <section className="site-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">
              Simulador de Presupuesto y Financiaciones de Deudas
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Combina tu presupuesto operativo y tarjetas con posibles refinanciaciones de BNA, Hipotecario y Garantizar SGR.
            </p>
          </div>
          <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]">
            Base BNA verificada: hasta 120c UVA / 96c tarjetas
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <label htmlFor="proj-bna-preset" className="block text-[11px] font-medium text-[var(--muted)]">
              Banco Nación ($ 19.655.000 BCRA)
            </label>
            <select
              id="proj-bna-preset"
              value={bnaPresetId}
              onChange={(e) => setBnaPresetId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            >
              {BNA_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">Quita de intereses BNA:</span>
                <span className="font-semibold tabular-nums text-[var(--text)]">{bnaDiscountPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={5}
                value={bnaDiscountPct}
                onChange={(e) => setBnaDiscountPct(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--navy)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="proj-hip" className="block text-[11px] font-medium text-[var(--muted)]">
              Hipotecario / Procrear (desde próx. mes)
            </label>
            <select
              id="proj-hip"
              value={hipMonthly}
              onChange={(e) => setHipMonthly(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            >
              <option value={305000}>Al día: 1 cuota corriente/mes (~$ 305.000)</option>
              <option value={610000}>Exigencia Gesinco: 2 cuotas/mes (~$ 610.000)</option>
              <option value={0}>Sin incluir en simulación</option>
            </select>
            <p className="text-[11px] text-[var(--muted)]">
              El mes en curso mantiene la cuota 3/3 ya cargada en Deudas ($ 126.000).
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="proj-sgr" className="block text-[11px] font-medium text-[var(--muted)]">
              Garantizar SGR ($ 865.345,07 mora)
            </label>
            <select
              id="proj-sgr"
              value={sgrMonths}
              onChange={(e) => setSgrMonths(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            >
              <option value={6}>6 cuotas ofrecidas ($ 157.103,37/mes)</option>
              <option value={12}>12 cuotas solicitadas ($ 83.934,92/mes)</option>
              <option value={0}>Sin incluir mora SGR</option>
            </select>
            <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-[11px] text-[var(--text)]">
              <input
                type="checkbox"
                checked={includeSgrCurrent}
                onChange={(e) => setIncludeSgrCurrent(e.target.checked)}
                className="mt-0.5 accent-[var(--navy)]"
              />
              <span>Sumar cuota corriente préstamo avalado (+ $ 130.000/mes)</span>
            </label>
          </div>

          <div className="space-y-2">
            <label htmlFor="proj-extra-inc" className="block text-[11px] font-medium text-[var(--muted)]">
              Ingresos extra mensuales (próx. meses)
            </label>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs tabular-nums text-[var(--text)]">
              {formatArs(baseNextIncome)} + <span className="font-semibold text-[var(--green)]">{formatArs(extraIncome)}</span>
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">Ajustar ingreso extra:</span>
                <span className="font-semibold tabular-nums text-[var(--green)]">{formatArs(extraIncome)}</span>
              </div>
              <input
                id="proj-extra-inc"
                type="range"
                min={0}
                max={1500000}
                step={50000}
                value={extraIncome}
                onChange={(e) => setExtraIncome(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--navy)]"
              />
            </div>
          </div>
        </div>
      </section>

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
          <p className="mt-1 text-xs text-[var(--muted)]">Supervielle + BNA + Hipotecario + SGR</p>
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
