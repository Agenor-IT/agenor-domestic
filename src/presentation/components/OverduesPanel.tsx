import React, { useMemo, useState } from 'react';
import { CheckCircle, Clock3, Search, X } from 'lucide-react';
import { Money } from '../../domain/shared/Money';
import { TransactionItem } from './TransactionsPanel';
import { SiteDetailsAccordion } from './site/SitePrimitives';

export const OverduesPanel: React.FC<{ transactions: TransactionItem[] }> = ({
  transactions,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'pending' | 'receivables'>('pending');

  const openOperations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transactions
      .filter((item) => item.paymentCondition === 'cta_cte' && item.journalEntryId != null)
      .map((item) => {
        const settled = transactions
          .filter((payment) => payment.settlesTransactionId === item.id)
          .reduce((sum, payment) => sum + payment.amount, 0);
        return {
          direction: item.direction,
          label: `${item.counterparty || item.description} · ${item.opNumber || item.occurredOn}`,
          amount: Math.round((item.amount - settled) * 100) / 100,
          note: 'Sin vencimiento registrado',
        };
      })
      .filter((item) => item.amount > 0 && (!q || item.label.toLowerCase().includes(q)));
  }, [transactions, searchTerm]);

  const pendingList = useMemo(
    () => openOperations.filter((item) => item.direction === 'expense'),
    [openOperations]
  );
  const receivablesList = useMemo(
    () => openOperations.filter((item) => item.direction === 'income'),
    [openOperations]
  );

  const activeRows = activeTab === 'pending' ? pendingList : receivablesList;

  return (
    <SiteDetailsAccordion
      title="Cuentas corrientes abiertas (por pagar y por cobrar)"
      subtitle="Saldos pendientes descontando cobros y pagos"
      count={pendingList.length + receivablesList.length}
      defaultOpen={pendingList.length + receivablesList.length > 0}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar compromiso o cobro..."
              className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'pending'
                  ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Por pagar ({pendingList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('receivables')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'receivables'
                  ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Por cobrar ({receivablesList.length})
            </button>
          </div>
        </div>

        <div className="site-table-wrap">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="sticky left-0 z-10 bg-[var(--table-head,#202633)] px-3.5 py-2.5 text-left whitespace-nowrap">
                  {activeTab === 'pending' ? 'Compromiso' : 'Cliente / Deudor'}
                </th>
                <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Estado / Vencimiento</th>
                <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                  {activeTab === 'pending' ? 'Monto pendiente' : 'Monto a cobrar'}
                </th>
              </tr>
            </thead>
            <tbody>
              {activeRows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-xs text-[var(--muted)]">
                    {activeTab === 'pending'
                      ? 'No hay obligaciones en cuenta corriente pendientes.'
                      : 'No hay cobros en cuenta corriente pendientes.'}
                  </td>
                </tr>
              ) : (
                activeRows.map((item, idx) => (
                  <tr
                    key={`${activeTab}-${idx}`}
                    className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--panel-hover,#20252f)]"
                  >
                    <td className="sticky left-0 z-10 bg-[var(--panel)] px-3.5 py-2.5 font-medium text-[var(--text)] whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        {activeTab === 'pending' ? (
                          <Clock3 className="h-3.5 w-3.5 shrink-0 text-[#a2baff]" />
                        ) : (
                          <CheckCircle className="h-3.5 w-3.5 shrink-0 text-[var(--green)]" />
                        )}
                        {item.label}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-[var(--muted)] whitespace-nowrap">
                      {activeTab === 'pending' ? item.note : 'Pendiente de cobro'}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                        activeTab === 'pending' ? 'text-[var(--red)]' : 'text-[var(--green)]'
                      }`}
                    >
                      {Money.fromAmount(item.amount).toFormattedString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </SiteDetailsAccordion>
  );
};
