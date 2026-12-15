import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import { DomAccountDTO } from '../../domain/repositories/IAccountingRepository';
import { argentinaDate } from '../../domain/shared/argentinaDate';
import { Money } from '../../domain/shared/Money';
import { FormattedNumberInput } from './FormattedNumberInput';

export interface QuickTransferData {
  fromAccountId: number;
  toAccountId: number;
  amount: number;
  occurredOn: string;
  note: string;
}

interface QuickTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: DomAccountDTO[];
  onSubmit: (data: QuickTransferData) => Promise<void>;
}

export const QuickTransferModal: React.FC<QuickTransferModalProps> = ({
  isOpen,
  onClose,
  accounts,
  onSubmit,
}) => {
  const liquidAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.isArchived &&
          (a.code.startsWith('1.1.01.') || a.code === '1.1.02.01' || a.code === '1.1.02.02')
      ),
    [accounts]
  );

  const [fromAccountId, setFromAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [amount, setAmount] = useState<number>(0);
  const [occurredOn, setOccurredOn] = useState<string>(argentinaDate());
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const first = liquidAccounts[0]?.id ? String(liquidAccounts[0].id) : '';
    const second = liquidAccounts[1]?.id ? String(liquidAccounts[1].id) : '';
    setFromAccountId(first);
    setToAccountId(second);
    setAmount(0);
    setOccurredOn(argentinaDate());
    setNote('');
    setErrorMsg(null);
  }, [isOpen, liquidAccounts]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
      setErrorMsg('Elegí una cuenta de origen y otra distinta de destino.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) {
      setErrorMsg('Ingresá un importe positivo con hasta dos decimales.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSubmit({
        fromAccountId: Number(fromAccountId),
        toAccountId: Number(toAccountId),
        amount,
        occurredOn,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar la transferencia.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white dark:bg-[#0F172A] border border-gray-200 dark:border-gray-800 rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50/80 dark:bg-[#1E293B]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#0088FF]/10 text-[#0088FF]">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Mover plata entre mis cuentas</h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Transferencia interna sin afectar gastos ni ingresos</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar transferencia" className="p-2 rounded-xl text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {errorMsg && <p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-rose-600 dark:text-rose-300">{errorMsg}</p>}

          <div>
            <label htmlFor="transfer-from" className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Sale de *</label>
            <select
              id="transfer-from"
              value={fromAccountId}
              onChange={(e) => setFromAccountId(e.target.value)}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-medium"
            >
              {liquidAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({Money.fromAmount(acc.currentBalance).toFormattedString()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="transfer-to" className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Entra en *</label>
            <select
              id="transfer-to"
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-medium"
            >
              {liquidAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({Money.fromAmount(acc.currentBalance).toFormattedString()})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Importe ($ ARS) *</label>
              <FormattedNumberInput
                value={amount}
                onChange={setAmount}
                placeholder="0,00"
                className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-bold"
              />
            </div>
            <div>
              <label htmlFor="transfer-date" className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Fecha *</label>
              <input
                id="transfer-date"
                type="date"
                max={argentinaDate()}
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="transfer-note" className="block font-bold text-gray-700 dark:text-gray-300 mb-1">Nota (opcional)</label>
            <input
              id="transfer-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Extracción cajero, fondeo billetera..."
              className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E293B] p-2.5 text-gray-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 font-semibold text-gray-700 dark:text-gray-300">
              Cancelar
            </button>
            <button type="submit" disabled={saving || liquidAccounts.length < 2} className="px-5 py-2.5 rounded-xl bg-[#0088FF] hover:bg-[#0077EE] text-white font-bold">
              {saving ? 'Transfiriendo…' : 'Confirmar transferencia'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
