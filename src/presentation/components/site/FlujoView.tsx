import React, { useMemo, useState } from 'react';
import {
  DiarioBookId,
  DomesticSiteDataset,
  getProjectionAmount,
  selectFlowProjection,
} from '../../../application/site/SiteAnalyticsSelectors';
import { PeriodFilterState, formatMonthLabel, resolveMatrixMonths } from '../../../domain/shared/PeriodFilter';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { PeriodFilterBar } from './PeriodFilterBar';
import { SiteDetailsAccordion, formatArs, formatUsd } from './SitePrimitives';
import { FlujoProyectadoPanel } from './FlujoProyectadoPanel';
import type { SourceBreakdownItem, SourceDrilldownRequest } from './SourceDrilldownDrawer';

type FlowDetailKey = 'cobros' | 'pagosEfectivo' | 'cuotasTarjeta' | 'tarjetaUsd' | 'deudasBancarias' | 'otrosPagos';

interface FlujoViewProps {
  dataset: DomesticSiteDataset;
  periodFilter: PeriodFilterState;
  onApplyPeriod: (next: PeriodFilterState) => void;
  onOpenCardsPlanner: () => void;
  onSaveIpcRate?: (rate: number) => Promise<void>;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
  onOpenInDiario?: (req: SourceDrilldownRequest) => void;
  onNavigateTab?: (tab: string) => void;
}

export const FlujoView: React.FC<FlujoViewProps> = ({
  dataset,
  periodFilter,
  onApplyPeriod,
  onOpenCardsPlanner,
  onSaveIpcRate,
  onRefresh,
  isRefreshing = false,
  onDrilldown,
  onOpenInDiario,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [notesQuery, setNotesQuery] = useState('');
  const [viewMode, setViewMode] = useState<'real' | 'proyectado'>('real');
  const [editingIpc, setEditingIpc] = useState(false);
  const [ipcDraft, setIpcDraft] = useState(String(dataset.ipcMonthlyRate ?? 0));
  const [savingIpc, setSavingIpc] = useState(false);
  const [openDetail, setOpenDetail] = useState<Record<FlowDetailKey, boolean>>({
    cobros: false,
    pagosEfectivo: false,
    cuotasTarjeta: false,
    tarjetaUsd: false,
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
      {
        key: 'saldoInicial',
        label: 'Saldo inicial',
        book: 'bancos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: flow.arsCols.map((c) => c.saldoInicial),
        highlight: false,
        dynamicSign: false,
        detailKey: undefined as FlowDetailKey | undefined,
      },
      {
        key: 'cobros',
        label: 'Cobros previstos',
        book: 'ingresos' as DiarioBookId,
        sourceTab: 'presupuesto-ingresos',
        sourceTabLabel: 'Ir a Estructura de Ingresos',
        values: flow.arsCols.map((c) => c.cobros),
        positive: true,
        dynamicSign: false,
        detailKey: 'cobros' as FlowDetailKey,
      },
      {
        key: 'pagosEfectivo',
        label: 'Pagos operativos (efectivo y transferencia)',
        book: 'egresos' as DiarioBookId,
        sourceTab: 'presupuesto-egresos',
        sourceTabLabel: 'Ir a Estructura de Egresos',
        values: flow.arsCols.map((c) => -c.pagosEfectivo),
        negative: true,
        dynamicSign: false,
        detailKey: 'pagosEfectivo' as FlowDetailKey,
      },
      {
        key: 'cuotasTarjeta',
        label: 'Pagos de tarjeta de crédito (resumen y cuotas)',
        book: 'tarjetas' as DiarioBookId,
        sourceTab: 'planificador',
        sourceTabLabel: 'Ir a Planificador',
        values: flow.arsCols.map((c) => -c.cuotasTarjeta),
        negative: true,
        dynamicSign: false,
        detailKey: 'cuotasTarjeta' as FlowDetailKey,
      },
      {
        key: 'tarjetaUsdArs',
        label: `Pago tarjeta USD (en pesos · TC $ ${flow.usdRate})`,
        book: 'tarjetas-usd' as DiarioBookId,
        sourceTab: 'presupuesto-egresos',
        sourceTabLabel: 'Ir a Estructura de Egresos',
        values: flow.arsCols.map((c) => -c.tarjetaUsdArs),
        negative: true,
        dynamicSign: false,
        detailKey: 'tarjetaUsd' as FlowDetailKey,
      },
      {
        key: 'deudasBancarias',
        label: 'Deudas bancarias y financieras',
        book: 'deudas' as DiarioBookId,
        sourceTab: 'deudas',
        sourceTabLabel: 'Ir a Deudas',
        values: flow.arsCols.map((c) => -c.deudasBancarias),
        negative: true,
        dynamicSign: false,
        detailKey: 'deudasBancarias' as FlowDetailKey,
      },
      {
        key: 'otrosPagos',
        label: 'Otros pagos previstos en pesos',
        book: 'egresos' as DiarioBookId,
        sourceTab: 'planificador',
        sourceTabLabel: 'Ir a Planificador',
        values: flow.arsCols.map((c) => -c.otrosPagos),
        negative: true,
        dynamicSign: false,
        detailKey: 'otrosPagos' as FlowDetailKey,
      },
      {
        key: 'compraUsdArs',
        label: 'Compra de dólares · costo en pesos',
        book: 'bancos-usd' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: flow.arsCols.map((c) => -c.compraUsdArs),
        dynamicSign: false,
        detailKey: undefined as FlowDetailKey | undefined,
      },
      {
        key: 'reintegroImpuestos',
        label: 'Reintegro estimado de impuestos · ARS',
        book: 'ingresos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: flow.arsCols.map((c) => c.reintegroImpuestos),
        positive: true,
        dynamicSign: false,
        detailKey: undefined as FlowDetailKey | undefined,
      },
      {
        key: 'neto',
        label: 'Flujo neto',
        book: 'bancos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: flow.arsCols.map((c) => c.neto),
        highlight: true,
        dynamicSign: true,
        detailKey: undefined as FlowDetailKey | undefined,
      },
      {
        key: 'saldoFinal',
        label: 'Saldo final',
        book: 'bancos' as DiarioBookId,
        sourceTab: undefined as string | undefined,
        sourceTabLabel: undefined as string | undefined,
        values: flow.arsCols.map((c) => c.saldoFinal),
        highlight: true,
        dynamicSign: true,
        detailKey: undefined as FlowDetailKey | undefined,
      },
    ].filter((r) => !q || r.label.toLowerCase().includes(q)),
    [flow.arsCols, q]
  );

  const usdRows = useMemo(
    () => [
      { key: 'saldoInicial', label: 'Saldo inicial', book: 'bancos-usd' as DiarioBookId, values: flow.usdCols.map((c) => c.saldoInicial), isRate: false },
      { key: 'ingresosUsd', label: 'Ingresos previstos', book: 'bancos-usd' as DiarioBookId, values: flow.usdCols.map((c) => c.ingresosUsd), isRate: false },
      { key: 'egresosUsd', label: 'Egresos previstos', book: 'tarjetas-usd' as DiarioBookId, values: flow.usdCols.map((c) => -c.egresosUsd), isRate: false },
      { key: 'compraUsd', label: 'Compra prevista de USD', book: 'bancos-usd' as DiarioBookId, values: flow.usdCols.map((c) => c.compraUsd), isRate: false },
      { key: 'neto', label: 'Flujo neto', book: 'bancos-usd' as DiarioBookId, values: flow.usdCols.map((c) => c.neto), isRate: false },
      { key: 'saldoFinal', label: 'Saldo final', book: 'bancos-usd' as DiarioBookId, values: flow.usdCols.map((c) => c.saldoFinal), isRate: false },
      { key: 'rate', label: 'Tipo de cambio · ARS/USD', book: 'bancos-usd' as DiarioBookId, values: flow.usdCols.map((c) => c.rate), isRate: true },
    ].filter((r) => !q || r.label.toLowerCase().includes(q)),
    [flow.usdCols, q]
  );

  const buildArsCellItems = (rowKey: string, idx: number): SourceBreakdownItem[] => {
    const col = flow.arsCols[idx];
    if (!col) return [];
    const fromDetail = (rows: typeof flow.flowDetails.cobros): SourceBreakdownItem[] =>
      rows
        .filter((r) => Math.abs(r.values[idx] ?? 0) >= 0.005)
        .map((r) => {
          const attachSub = r.subItems && r.subItems.length > 0 && (rowKey !== 'pagosEfectivo' || idx === 0);
          return {
            id: `real-${rowKey}-${r.id}-${idx}`,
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
              id: `real-liq-${a.code}`,
              concept: a.name,
              detail: `Cuenta ${a.code} · Liquidez real al inicio`,
              amount: a.balanceArs,
              currency: 'ARS' as const,
            }));
        }
        return [
          {
            id: `real-prev-end-${idx}`,
            concept: 'Saldo final del mes anterior',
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
      case 'otrosPagos':
        return fromDetail(flow.flowDetails.otrosPagos);
      case 'compraUsdArs':
        return Math.abs(col.compraUsdArs) >= 0.005
          ? [
              {
                id: `real-compra-usd-${idx}`,
                concept: 'Compra de dólares (costo en ARS)',
                detail: 'Movimientos registrados en cuenta USD (1.1.02.03)',
                amount: -col.compraUsdArs,
                currency: 'ARS',
              },
            ]
          : [];
      case 'reintegroImpuestos':
        return Math.abs(col.reintegroImpuestos) >= 0.005
          ? [
              {
                id: `real-reintegro-imp-${idx}`,
                concept: 'Reintegro estimado de impuestos',
                detail: 'Percepciones y devoluciones registradas',
                amount: col.reintegroImpuestos,
                currency: 'ARS',
              },
            ]
          : [];
      case 'neto':
      case 'saldoFinal': {
        const parts: SourceBreakdownItem[] = [];
        if (rowKey === 'saldoFinal') {
          parts.push({
            id: `real-sf-si-${idx}`,
            concept: 'Saldo inicial del mes',
            amount: col.saldoInicial,
            currency: 'ARS',
          });
        }
        if (Math.abs(col.cobros) >= 0.005) parts.push({ id: `real-n-c-${idx}`, concept: 'Cobros previstos', amount: col.cobros, currency: 'ARS' });
        if (Math.abs(col.pagosEfectivo) >= 0.005) parts.push({ id: `real-n-p-${idx}`, concept: 'Pagos operativos', amount: -col.pagosEfectivo, currency: 'ARS' });
        if (Math.abs(col.cuotasTarjeta) >= 0.005) parts.push({ id: `real-n-t-${idx}`, concept: 'Pagos de tarjeta de crédito', amount: -col.cuotasTarjeta, currency: 'ARS' });
        if (Math.abs(col.tarjetaUsdArs) >= 0.005) parts.push({ id: `real-n-tusd-${idx}`, concept: 'Pago tarjeta USD (ARS)', amount: -col.tarjetaUsdArs, currency: 'ARS' });
        if (Math.abs(col.deudasBancarias) >= 0.005) parts.push({ id: `real-n-d-${idx}`, concept: 'Deudas bancarias y financieras', amount: -col.deudasBancarias, currency: 'ARS' });
        if (Math.abs(col.otrosPagos) >= 0.005) parts.push({ id: `real-n-o-${idx}`, concept: 'Otros pagos previstos', amount: -col.otrosPagos, currency: 'ARS' });
        if (Math.abs(col.compraUsdArs) >= 0.005) parts.push({ id: `real-n-u-${idx}`, concept: 'Compra de dólares', amount: -col.compraUsdArs, currency: 'ARS' });
        if (Math.abs(col.reintegroImpuestos) >= 0.005) parts.push({ id: `real-n-r-${idx}`, concept: 'Reintegro de impuestos', amount: col.reintegroImpuestos, currency: 'ARS' });
        return parts;
      }
      default:
        return [];
    }
  };

  const buildUsdCellItems = (rowKey: string, idx: number): SourceBreakdownItem[] => {
    const col = flow.usdCols[idx];
    if (!col) return [];
    switch (rowKey) {
      case 'saldoInicial':
        return Math.abs(col.saldoInicial) >= 0.005
          ? [
              {
                id: `real-usd-si-${idx}`,
                concept: idx === 0 ? 'Saldo inicial en dólares' : 'Saldo final USD del mes anterior',
                detail: idx > 0 ? formatMonthLabel(flow.months[idx - 1], 'long') : undefined,
                amount: col.saldoInicial,
                currency: 'USD',
              },
            ]
          : [];
      case 'ingresosUsd':
        return Math.abs(col.ingresosUsd) >= 0.005
          ? [{ id: `real-usd-inc-${idx}`, concept: 'Ingresos previstos USD', amount: col.ingresosUsd, currency: 'USD' }]
          : [];
      case 'egresosUsd': {
        const items: SourceBreakdownItem[] = [];
        if (col.cardDebtUsdDue > 0.005) {
          if (idx === 1 && flow.months[0] === startYm) {
            items.push({
              id: `real-usd-card-${idx}`,
              concept: 'Deuda en tarjeta de crédito USD (resumen a vencer)',
              detail: 'Cuenta 2.1.01.05 · Vencimiento enero',
              amount: -col.cardDebtUsdDue,
              currency: 'USD',
            });
          } else {
            const [yStr, mStr] = col.ym.split('-');
            const yNum = Number(yStr);
            const mNum = Number(mStr);
            const prevYm = mNum === 1 ? `${yNum - 1}-12` : `${yNum}-${String(mNum - 1).padStart(2, '0')}`;
            for (const e of dataset.expenses) {
              if (e.status !== 'activo' || (e.currency ?? 'ARS') !== 'USD') continue;
              const amt = getProjectionAmount(e.monthlyProjections, e.baseMonthlyAmount, prevYm);
              if (amt > 0.005) {
                items.push({
                  id: `real-usd-exp-rec-${e.id}-${idx}`,
                  concept: e.supplierName,
                  detail: `${e.concept} (pago al vto. mes sig.)`,
                  amount: -amt,
                  currency: 'USD',
                });
              }
            }
          }
        }
        const otherUsd = Math.round((col.egresosUsd - col.cardDebtUsdDue) * 100) / 100;
        if (otherUsd > 0.005) {
          items.push({
            id: `real-usd-exp-${idx}`,
            concept: 'Egresos en USD registrados',
            detail: 'Movimientos en cuenta Dólares (1.1.02.03)',
            amount: -otherUsd,
            currency: 'USD',
          });
        }
        return items;
      }
      case 'compraUsd':
        return Math.abs(col.compraUsd) >= 0.005
          ? [{ id: `real-usd-buy-${idx}`, concept: 'Compra prevista de USD', amount: col.compraUsd, currency: 'USD' }]
          : [];
      case 'neto':
      case 'saldoFinal': {
        const parts: SourceBreakdownItem[] = [];
        if (rowKey === 'saldoFinal' && Math.abs(col.saldoInicial) >= 0.005) {
          parts.push({ id: `real-usd-sf-si-${idx}`, concept: 'Saldo inicial USD', amount: col.saldoInicial, currency: 'USD' });
        }
        if (Math.abs(col.ingresosUsd) >= 0.005) parts.push({ id: `real-usd-n-i-${idx}`, concept: 'Ingresos USD', amount: col.ingresosUsd, currency: 'USD' });
        if (Math.abs(col.egresosUsd) >= 0.005) parts.push({ id: `real-usd-n-e-${idx}`, concept: 'Egresos y tarjeta USD', amount: -col.egresosUsd, currency: 'USD' });
        if (Math.abs(col.compraUsd) >= 0.005) parts.push({ id: `real-usd-n-c-${idx}`, concept: 'Compra de USD', amount: col.compraUsd, currency: 'USD' });
        return parts;
      }
      case 'rate':
        return [
          {
            id: `real-usd-rate-${idx}`,
            concept: 'Tipo de cambio de referencia ARS/USD',
            detail: formatMonthLabel(col.ym, 'long'),
            amount: col.rate,
            currency: 'ARS',
          },
        ];
      default:
        return [];
    }
  };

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
      book: DiarioBookId;
      sourceTab?: string;
      sourceTabLabel?: string;
      title: string;
      totalLabel: string;
      emptyMessage: string;
      positive: boolean;
      rows: typeof flow.flowDetails.cobros;
      totals: number[];
    }[] = [
      {
        key: 'cobros',
        book: 'ingresos',
        sourceTab: 'presupuesto-ingresos',
        sourceTabLabel: 'Ir a Estructura de Ingresos',
        title: 'Detalle de cobros previstos',
        totalLabel: 'Total cobros previstos',
        emptyMessage: 'No hay cobros recurrentes activos cargados.',
        positive: true,
        rows: filterRows(flow.flowDetails.cobros),
        totals: flow.arsCols.map((c) => c.cobros),
      },
      {
        key: 'pagosEfectivo',
        book: 'egresos',
        sourceTab: 'presupuesto-egresos',
        sourceTabLabel: 'Ir a Estructura de Egresos',
        title: 'Detalle de pagos operativos (efectivo y transferencia)',
        totalLabel: 'Total pagos operativos',
        emptyMessage: 'No hay pagos operativos activos en efectivo/transferencia.',
        positive: false,
        rows: filterRows(flow.flowDetails.pagosEfectivo),
        totals: flow.arsCols.map((c) => -c.pagosEfectivo),
      },
      {
        key: 'cuotasTarjeta',
        book: 'tarjetas',
        sourceTab: 'planificador',
        sourceTabLabel: 'Ir a Planificador',
        title: 'Detalle de pagos de tarjeta de crédito (resumen y cuotas)',
        totalLabel: 'Total pagos de tarjeta',
        emptyMessage: 'No hay resúmenes ni cuotas de tarjeta programadas.',
        positive: false,
        rows: filterRows(flow.flowDetails.cuotasTarjeta),
        totals: flow.arsCols.map((c) => -c.cuotasTarjeta),
      },
      {
        key: 'tarjetaUsd',
        book: 'tarjetas-usd',
        sourceTab: 'presupuesto-egresos',
        sourceTabLabel: 'Ir a Estructura de Egresos',
        title: 'Detalle de pagos de tarjeta USD (en pesos)',
        totalLabel: 'Total pagos tarjeta USD (ARS)',
        emptyMessage: 'No hay egresos recurrentes ni saldo USD en tarjeta.',
        positive: false,
        rows: filterRows(flow.flowDetails.tarjetaUsd),
        totals: flow.arsCols.map((c) => -c.tarjetaUsdArs),
      },
      {
        key: 'deudasBancarias',
        book: 'deudas',
        sourceTab: 'deudas',
        sourceTabLabel: 'Ir a Deudas',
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
        book: 'egresos',
        sourceTab: 'planificador',
        sourceTabLabel: 'Ir a Planificador',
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
      flow.ipcMonthlyRate > 0
        ? `Ingresos recurrentes arrastran el último cobro real e indexan por IPC (${flow.ipcMonthlyRate.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%/mes en emprendimientos y cuatrimestral acumulado en alquileres).`
        : 'Ingresos recurrentes (alquileres y clientes) arrastran automáticamente el último cobro real confirmado del histórico.',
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
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[var(--muted)]">
              IPC ingresos · {flow.ipcMonthlyRate.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%/mes (
              {((Math.pow(1 + flow.ipcMonthlyRate / 100, 12) - 1) * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })}% anual)
            </span>
            {onSaveIpcRate && !editingIpc && (
              <button
                type="button"
                onClick={() => {
                  setIpcDraft(String(flow.ipcMonthlyRate));
                  setEditingIpc(true);
                }}
                className="text-[11px] font-medium text-[var(--muted)] underline hover:text-[var(--text)]"
              >
                Cambiar
              </button>
            )}
          </div>
          {onSaveIpcRate && editingIpc && (
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={ipcDraft}
                onChange={(e) => setIpcDraft(e.target.value)}
                className="h-7 w-24 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-xs font-semibold text-[var(--text)]"
              />
              <span className="text-[11px] text-[var(--muted)]">%/mes</span>
              <button
                type="button"
                disabled={savingIpc || Number(ipcDraft) < 0 || Number(ipcDraft) > 50 || !Number.isFinite(Number(ipcDraft))}
                onClick={async () => {
                  const parsed = Number(ipcDraft);
                  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50) return;
                  setSavingIpc(true);
                  try {
                    await onSaveIpcRate(parsed);
                    setEditingIpc(false);
                  } finally {
                    setSavingIpc(false);
                  }
                }}
                className="rounded-md bg-[#283b55] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#314663]"
              >
                {savingIpc ? '…' : 'Guardar'}
              </button>
              <button
                type="button"
                onClick={() => setEditingIpc(false)}
                className="text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
              >
                Cancelar
              </button>
            </div>
          )}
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
        defaultMode="todos"
      />

      {viewMode === 'proyectado' ? (
        <FlujoProyectadoPanel
          flow={flow}
          startYm={startYm}
          searchQuery={searchQuery}
          onDrilldown={onDrilldown}
          onOpenInDiario={onOpenInDiario}
          onNavigateTab={onNavigateTab}
        />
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
                    <button
                      type="button"
                      onClick={() => {
                        if (row.detailKey) {
                          handleSelectConcept(row.detailKey);
                        } else {
                          onOpenInDiario?.({
                            title: `Flujo · ${row.label}`,
                            book: row.book,
                          });
                        }
                      }}
                      title={
                        row.detailKey
                          ? 'Hacer clic para abrir el detalle abajo'
                          : 'Ir al Diario fuente'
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
                              sourceKindLabel: 'Flujo de caja real',
                              currency: 'ARS',
                              items: buildArsCellItems(row.key, idx),
                            })
                          }
                          title={`Ver movimientos de ${row.label} en ${formatMonthLabel(ym, 'long')}`}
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
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInDiario?.({
                          title: `Flujo USD · ${row.label}`,
                          book: row.book,
                        })
                      }
                      title="Ir al Diario en dólares"
                      className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                    >
                      {row.label}
                    </button>
                  </td>
                  {row.values.map((val, idx) => {
                    const ym = flow.months[idx];
                    return (
                      <td key={ym} className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-[var(--text)]">
                        <button
                          type="button"
                          onClick={() =>
                            onDrilldown?.({
                              title: `Flujo USD · ${row.label}`,
                              subtitle: formatMonthLabel(ym, 'long'),
                              book: row.book,
                              month: ym,
                              sourceKindLabel: 'Flujo de caja en dólares',
                              currency: row.isRate ? 'ARS' : 'USD',
                              items: buildUsdCellItems(row.key, idx),
                            })
                          }
                          className="w-full text-right hover:underline hover:opacity-85 cursor-pointer"
                        >
                          {row.isRate ? formatArs(val) : formatUsd(val)}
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
                  {sec.rows.map((item) => {
                    const isGenericSynthetic =
                      item.id === 'fc-tc-planned' || item.id === 'fc-tc-current';
                    const isRental = (item.sublabel || '').toLowerCase().includes('alquiler');
                    const searchTerm = isGenericSynthetic || isRental ? undefined : item.label;
                    const categoryTerm = isRental ? 'Alquileres' : undefined;
                    return (
                    <tr key={item.id} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]">
                      <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2 whitespace-nowrap text-[var(--text)]">
                        <button
                          type="button"
                          onClick={() => {
                            if (sec.sourceTab) {
                              onNavigateTab?.(sec.sourceTab);
                            } else {
                              onOpenInDiario?.({
                                title: item.label,
                                subtitle: item.sublabel,
                                book: sec.book,
                                category: categoryTerm,
                                search: searchTerm,
                              });
                            }
                          }}
                          title="Ir al módulo o Diario fuente"
                          className="text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
                        >
                          {item.label}
                        </button>
                        {item.sublabel && (
                          <span className="text-[11px] text-[var(--muted)] ml-1.5">· {item.sublabel}</span>
                        )}
                      </td>
                      {item.values.map((v, i) => {
                        const ym = flow.months[i];
                        return (
                          <td
                            key={ym}
                            className={`px-3.5 py-2 text-right tabular-nums whitespace-nowrap ${
                              Math.abs(v) < 0.005
                                ? 'text-[var(--muted)]'
                                : v >= 0
                                ? 'text-[var(--green)]'
                                : 'text-[var(--red)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onDrilldown?.({
                                  title: `${item.label} · ${formatMonthLabel(ym, 'long')}`,
                                  subtitle: item.sublabel,
                                  book: sec.book,
                                  month: ym,
                                  category: categoryTerm,
                                  search: searchTerm,
                                  sourceTab: sec.sourceTab,
                                  sourceTabLabel: sec.sourceTabLabel,
                                  sourceKindLabel: sec.title,
                                  currency: 'ARS',
                                  items:
                                    Math.abs(v) >= 0.005 ||
                                    (item.subItems && item.subItems.length > 0 && (sec.key !== 'pagosEfectivo' || i === 0))
                                      ? [
                                          {
                                            id: `${item.id}-${ym}`,
                                            concept: item.label,
                                            detail: item.sublabel,
                                            amount: v,
                                            currency: 'ARS',
                                            ...(item.subItems && item.subItems.length > 0 && (sec.key !== 'pagosEfectivo' || i === 0)
                                              ? { subItems: item.subItems, subItemsTitle: item.subItemsTitle }
                                              : {}),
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
                    );
                  })}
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
