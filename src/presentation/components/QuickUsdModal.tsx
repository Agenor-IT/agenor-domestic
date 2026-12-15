import React, { useEffect, useMemo, useState } from 'react';
import { DollarSign, X } from 'lucide-react';
import { DomAccountDTO } from '../../domain/repositories/IAccountingRepository';
import { argentinaDate } from '../../domain/shared/argentinaDate';
import { Money } from '../../domain/shared/Money';
import { FormattedNumberInput } from './FormattedNumberInput';

export interface QuickUsdData {
  action: 'buy' | 'sell';
  arsAccountId: number;
  usdAmount: number;
  exchangeRate: number;
  occurredOn: string;
}

interface QuickUsdModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: DomAccountDTO[];
  defaultRate: number;
  onSubmit: (data: QuickUsdData) => Promise<void>;
}

export const QuickUsdModal: React.FC<QuickUsdModalProps> = ({
  isOpen,
  onClose,
  accounts,
  defaultRate,
  onSubmit,
}) => {
  const arsAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.isArchived &&
          (a.code.startsWith('1.1.01.') || a.code === '1.1.02.01' || a.code === '1.1.02.02')
      ),
    [accounts]
  );

  const [action, setAction] = useState<'buy' | 'sell'>('buy');
  const [arsAccountId, setArsAccountId] = useState<string>('');
  const [usdAmount, setUsdAmount] = useState<number>(0);
  const [exchangeRate, setExchangeRate] = useState<number>(defaultRate || 1550);
  const [occurredOn, setOccurredOn] = useState<string>(argentinaDate());
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAction('buy');
    setArsAccountId(arsAccounts[0]?.id ? String(arsAccounts[0].id) : '');
    setUsdAmount(0);
    setExchangeRate(defaultRate > 0 ? defaultRate : 1550);
    setOccurredOn(argentinaDate());
    setErrorMsg(null);
  }, [isOpen, arsAccounts, defaultRate]);

  if (!isOpen) return null;

  const arsTotal = Math.round(usdAmount * exchangeRate * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arsAccountId) {
      setErrorMsg('Elegí una cuenta en pesos.');
      return;
    }
    if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
      setErrorMsg('Ingresá una cantidad válida de dólares.');
      return;
    }
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      setErrorMsg('Ingresá un tipo de cambio válido.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSubmit({
        action,
        arsAccountId: Number(arsAccountId),
        usdAmount,
        exchangeRate,
        occurredOn,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar la operación en USD.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white dark:bg-[#0F172A] border border-gray-200 dark:border-gray-800 rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50/80 dark:bg-[#1E293B]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Compra / Venta de Dólares</h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Canje entre pesos y USD con asiento automático</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar cambio de dólares" className="p-2 rounded-xl text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {errorMsg && <p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-rose-600 dark:text-rose-300">{errorMsg}</p>}

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-gray-100 dark:bg-[#1E293B]">
            <button
              type="button"
              onClick={() => setAction('buy')}
              className={`py-2 rounded-lg font-bold transition-colors ${action === 'buy' ? 'bg-emerald-600 text-white' : 'text-gray-600 dark:text-gray-300'}`}
            >
              Comprar USD
            </button>
            <button
              type="button"
              onClick={() => setAction('sell')}
              className={`py-2 rounded-lg font-bold transition-colors ${action === 'sell' ? 'bg-[#0088FF] text-white' : 'text-gray-600 dark:text-gray-300'}`}
            >
              Vender USD
            </button>
          </div>

          <div>
            <label htmlFor="usd-ars-account" className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
              {action === 'buy' ? 'Cuenta en pesos con la que pagás *' : 'Cuenta en pesos donde ingresan *'}
            </label>
            <select
              id="usd-ars-account"
              value={arsAccountId}
              onChange={(e) => setArsAccountId(e.target.value)}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-medium"
            >
              {arsAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({Money.fromAmount(acc.currentBalance).toFormattedString()})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Cantidad USD *</label>
              <FormattedNumberInput
                value={usdAmount}
                onChange={setUsdAmount}
                placeholder="0,00"
                className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Cotización ARS/USD *</label>
              <FormattedNumberInput
                value={exchangeRate}
                onChange={setExchangeRate}
                placeholder="1550,00"
                className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label htmlFor="usd-date" className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Fecha *</label>
              <input
                id="usd-date"
                type="date"
                max={argentinaDate()}
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-mono"
              />
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#1E293B] p-2.5 text-right">
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Total equivalente</p>
              <p className="text-sm font-black text-gray-900 dark:text-white">
                {Money.fromAmount(arsTotal).toFormattedString()}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 font-semibold text-gray-700 dark:text-gray-300">
              Cancelar
            </button>
            <button type="submit" disabled={saving || arsTotal <= 0} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
              {saving ? 'Registrando…' : action === 'buy' ? 'Confirmar compra USD' : 'Confirmar venta USD'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
