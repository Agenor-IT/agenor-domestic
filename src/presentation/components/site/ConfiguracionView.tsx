import React, { useEffect, useState } from 'react';
import { Building2, CreditCard, DollarSign, Percent, Save, Wallet } from 'lucide-react';
import type { DomCardDTO } from '../../../application/site/SiteAnalyticsSelectors';
import { CustomPaymentMethod } from '../../../domain/shared/PaymentMethod';
import { FormattedNumberInput } from '../FormattedNumberInput';
import { formatArs } from './SitePrimitives';

interface ConfiguracionViewProps {
  paymentMethods: CustomPaymentMethod[];
  cards: DomCardDTO[];
  usdExchangeRate: number;
  ipcMonthlyRate: number;
  cardAvailableOverride?: number | null;
  onSaveUsdRate: (rate: number) => Promise<void>;
  onSaveIpcRate: (rate: number) => Promise<void>;
  onSaveCardAvailableOverride: (amount: number | null) => Promise<void>;
  onNavigate: (tab: string) => void;
}

export const ConfiguracionView: React.FC<ConfiguracionViewProps> = ({
  paymentMethods,
  cards,
  usdExchangeRate,
  ipcMonthlyRate,
  cardAvailableOverride,
  onSaveUsdRate,
  onSaveIpcRate,
  onSaveCardAvailableOverride,
  onNavigate,
}) => {
  const [ipcDraft, setIpcDraft] = useState(String(ipcMonthlyRate));
  const [savingIpc, setSavingIpc] = useState(false);
  const [ipcMsg, setIpcMsg] = useState<string | null>(null);

  const [rateDraft, setRateDraft] = useState<number>(usdExchangeRate);
  const [savingRate, setSavingRate] = useState(false);
  const [rateMsg, setRateMsg] = useState<string | null>(null);

  const [cardAvailDraft, setCardAvailDraft] = useState<number>(cardAvailableOverride ?? 0);
  const [savingCardAvail, setSavingCardAvail] = useState(false);
  const [cardAvailMsg, setCardAvailMsg] = useState<string | null>(null);

  useEffect(() => {
    setIpcDraft(String(ipcMonthlyRate));
  }, [ipcMonthlyRate]);

  useEffect(() => {
    setRateDraft(usdExchangeRate);
  }, [usdExchangeRate]);

  useEffect(() => {
    setCardAvailDraft(cardAvailableOverride ?? 0);
  }, [cardAvailableOverride]);

  const parsedIpc = Number(ipcDraft);
  const annualPreview =
    Number.isFinite(parsedIpc) && parsedIpc >= 0
      ? (Math.pow(1 + parsedIpc / 100, 12) - 1) * 100
      : 0;

  const handleSaveIpc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedIpc) || parsedIpc < 0 || parsedIpc > 50) return;
    setSavingIpc(true);
    setIpcMsg(null);
    try {
      await onSaveIpcRate(parsedIpc);
      setIpcMsg('IPC guardado y proyecciones recalculadas.');
    } catch (err) {
      setIpcMsg(err instanceof Error ? err.message : 'No se pudo guardar el IPC.');
    } finally {
      setSavingIpc(false);
    }
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(rateDraft) || rateDraft <= 0) return;
    setSavingRate(true);
    setRateMsg(null);
    try {
      await onSaveUsdRate(rateDraft);
      setRateMsg('Cotización USD actualizada.');
    } catch (err) {
      setRateMsg(err instanceof Error ? err.message : 'No se pudo guardar la cotización.');
    } finally {
      setSavingRate(false);
    }
  };

  const handleSaveCardAvail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCardAvail(true);
    setCardAvailMsg(null);
    try {
      await onSaveCardAvailableOverride(cardAvailDraft > 0 ? cardAvailDraft : null);
      setCardAvailMsg(
        cardAvailDraft > 0
          ? 'Disponible real guardado (override visual sin alterar contabilidad).'
          : 'Se restauró el cálculo teórico automático.'
      );
    } catch (err) {
      setCardAvailMsg(err instanceof Error ? err.message : 'No se pudo guardar el disponible.');
    } finally {
      setSavingCardAvail(false);
    }
  };

  const getMethodIcon = (type: 'cash' | 'bank' | 'card') => {
    switch (type) {
      case 'cash':
        return <Wallet className="h-4 w-4 text-emerald-400" />;
      case 'bank':
        return <Building2 className="h-4 w-4 text-blue-400" />;
      case 'card':
        return <CreditCard className="h-4 w-4 text-amber-400" />;
    }
  };

  const getMethodTypeName = (type: 'cash' | 'bank' | 'card') => {
    switch (type) {
      case 'cash':
        return 'Efectivo';
      case 'bank':
        return 'Caja de Ahorro / Banco';
      case 'card':
        return 'Tarjeta de Crédito';
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            Contabilidad doméstica
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            Configuración
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('presupuesto-ingresos')}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)]"
          >
            Estructura de Ingresos
          </button>
          <button
            type="button"
            onClick={() => onNavigate('presupuesto-egresos')}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)]"
          >
            Estructura de Egresos
          </button>
          <button
            type="button"
            onClick={() => onNavigate('creditos')}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)]"
          >
            Créditos y Líneas
          </button>
        </div>
      </header>

      {/* Parámetros globales: IPC y Tipo de Cambio */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300">
              <Percent className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">
                IPC mensual proyectado (%)
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Indexa automáticamente emprendimientos (mensual) y alquileres (cuatrimestral acumulado) en Presupuesto y Flujo de caja.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveIpc} className="flex flex-wrap items-end gap-3">
            <div className="w-36">
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Tasa mensual (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={ipcDraft}
                onChange={(e) => setIpcDraft(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingIpc || !Number.isFinite(parsedIpc) || parsedIpc < 0 || parsedIpc > 50}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0088FF] px-4 text-xs font-semibold text-white hover:bg-[#0077EE] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingIpc ? 'Guardando…' : 'Guardar y recalcular'}
            </button>
            <span className="text-xs text-[var(--muted)]">
              Equivalente anual:{' '}
              <strong className="text-[var(--text)]">
                {annualPreview.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%
              </strong>
            </span>
          </form>
          {ipcMsg && <p className="text-xs font-medium text-[var(--green)]">{ipcMsg}</p>}
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <DollarSign className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">
                Cotización USD de referencia
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Valúa consumos de tarjeta en dólares, disponible en moneda extranjera y proyecciones en pesos.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveRate} className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Tipo de cambio ($ ARS / USD)
              </label>
              <FormattedNumberInput
                value={rateDraft}
                onChange={setRateDraft}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingRate || rateDraft <= 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingRate ? 'Guardando…' : 'Guardar cotización'}
            </button>
          </form>
          {rateMsg && <p className="text-xs font-medium text-[var(--green)]">{rateMsg}</p>}
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 space-y-4 lg:col-span-2">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <CreditCard className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">
                Disponible real Tarjeta Naranja X (ARS)
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Override visual para el KPI &ldquo;Disponible Tarjeta&rdquo; del Resumen sin alterar asientos ni partida doble. Si lo dejás en 0, vuelve al cálculo teórico automático.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveCardAvail} className="flex flex-wrap items-end gap-3">
            <div className="w-52">
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Disponible informado ($ ARS)
              </label>
              <FormattedNumberInput
                value={cardAvailDraft}
                onChange={setCardAvailDraft}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingCardAvail || cardAvailDraft < 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingCardAvail ? 'Guardando…' : 'Guardar disponible'}
            </button>
          </form>
          {cardAvailMsg && <p className="text-xs font-medium text-[var(--green)]">{cardAvailMsg}</p>}
        </div>
      </section>

      {/* Medios de pago derivados del plan de cuentas */}
      <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)]">
        <div className="border-b border-[var(--line)] px-4 py-3.5">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Medios de pago y cuentas vinculadas
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Derivados del plan de cuentas contable (los saldos se actualizan únicamente por asientos).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="px-4 py-2.5 text-left">Medio</th>
                <th className="px-4 py-2.5 text-left">Tipo</th>
                <th className="px-4 py-2.5 text-left">Cuenta contable</th>
                <th className="px-4 py-2.5 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] text-xs">
              {paymentMethods.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[var(--muted)]">
                    Sin medios de pago configurados.
                  </td>
                </tr>
              ) : (
                paymentMethods.map((pm) => (
                  <tr key={pm.id} className="hover:bg-[var(--panel-hover)]/40">
                    <td className="px-4 py-2.5 font-semibold text-[var(--text)]">
                      <div className="flex items-center gap-2">
                        {getMethodIcon(pm.type)}
                        <span>{pm.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[var(--muted)]">{getMethodTypeName(pm.type)}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--navy)]">
                      {pm.accountCode ? `${pm.accountCode} · ${pm.accountName}` : 'Sin cuenta'}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          pm.active
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-gray-500/15 text-[var(--muted)]'
                        }`}
                      >
                        {pm.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tarjetas de crédito configuradas */}
      {cards.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)]">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3.5">
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">
                Tarjetas y vencimientos mensuales
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Días de cierre y vencimiento utilizados en Agenda y Flujo de caja.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('creditos')}
              className="text-xs font-medium text-[var(--navy)] hover:underline"
            >
              Administrar en Créditos →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                  <th className="px-4 py-2.5 text-left">Tarjeta</th>
                  <th className="px-4 py-2.5 text-center">Día cierre</th>
                  <th className="px-4 py-2.5 text-center">Día vencimiento</th>
                  <th className="px-4 py-2.5 text-right">Límite</th>
                  <th className="px-4 py-2.5 text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] text-xs">
                {cards.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--panel-hover)]/40">
                    <td className="px-4 py-2.5 font-semibold text-[var(--text)]">{c.name}</td>
                    <td className="px-4 py-2.5 text-center tabular-nums text-[var(--text)]">Día {c.closingDay}</td>
                    <td className="px-4 py-2.5 text-center tabular-nums text-[var(--text)]">Día {c.dueDay}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text)]">{formatArs(c.creditLimit)}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          c.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-gray-500/15 text-[var(--muted)]'
                        }`}
                      >
                        {c.status === 'active' ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
