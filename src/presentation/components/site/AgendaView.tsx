import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CreditCard,
  Landmark,
  ListTodo,
  Percent,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AgendaItem,
  AgendaItemKind,
  AgendaReminder,
  buildAgendaItems,
} from '../../../application/home/HomeDueTasks';
import type { DomesticSiteDataset } from '../../../application/site/SiteAnalyticsSelectors';
import { DomExpenseReceipt } from '../../../domain/expenses/DomExpenseReceipt';
import { argentinaDate } from '../../../domain/shared/argentinaDate';
import { formatDateShort } from '../../../domain/shared/PeriodFilter';
import { confirmDomesticAction } from '../DomesticConfirmation';

interface AgendaViewProps {
  dataset: DomesticSiteDataset;
  receipts: DomExpenseReceipt[];
  customReminders: AgendaReminder[];
  completedIds: Set<string>;
  onToggleComplete: (id: string) => Promise<void> | void;
  onAddReminder: (reminder: Omit<AgendaReminder, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onSaveIpcRate?: (rate: number) => Promise<void>;
  onNavigate: (tab: string) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

type AgendaFilterTab = 'pendientes' | 'todos' | AgendaItemKind;

const KIND_LABELS: Record<AgendaItemKind, string> = {
  deuda: 'Deuda',
  tarjeta: 'Tarjeta',
  egreso: 'Vencimiento',
  ipc: 'IPC',
  recordatorio: 'Recordatorio',
};

const KIND_BADGE_CLASSES: Record<AgendaItemKind, string> = {
  deuda: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  tarjeta: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  egreso: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  ipc: 'bg-purple-500/10 text-purple-300 border-purple-500/25',
  recordatorio: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
};

export const AgendaView: React.FC<AgendaViewProps> = ({
  dataset,
  receipts,
  customReminders,
  completedIds,
  onToggleComplete,
  onAddReminder,
  onDeleteReminder,
  onSaveIpcRate,
  onNavigate,
  onRefresh,
  isRefreshing = false,
}) => {
  const today = argentinaDate();
  const [filterTab, setFilterTab] = useState<AgendaFilterTab>('pendientes');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newDueDate, setNewDueDate] = useState(today);
  const [savingReminder, setSavingReminder] = useState(false);

  const [ipcDraft, setIpcDraft] = useState(String(dataset.ipcMonthlyRate ?? 0));
  const [savingIpc, setSavingIpc] = useState(false);
  const [ipcSavedMsg, setIpcSavedMsg] = useState<string | null>(null);

  const allItems = useMemo(
    () =>
      buildAgendaItems({
        today,
        horizonDays: 90,
        expenses: dataset.expenses,
        receipts,
        bills: dataset.cashSnapshot?.bills ?? [],
        debts: dataset.debts,
        cards: dataset.cards ?? [],
        cardPlans: dataset.cashSnapshot?.plans ?? [],
        ipcMonthlyRate: dataset.ipcMonthlyRate ?? 0,
        customReminders,
        completedIds,
      }),
    [today, dataset, receipts, customReminders, completedIds]
  );

  const counts = useMemo(() => {
    const pending = allItems.filter((i) => !i.completed).length;
    const overdue = allItems.filter((i) => !i.completed && i.dueDate < today).length;
    const next7 = allItems.filter((i) => {
      if (i.completed || i.dueDate < today) return false;
      const diff =
        (new Date(`${i.dueDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) /
        86_400_000;
      return diff <= 7;
    }).length;
    return { total: allItems.length, pending, overdue, next7 };
  }, [allItems, today]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filterTab === 'pendientes' && item.completed) return false;
      if (
        filterTab !== 'pendientes' &&
        filterTab !== 'todos' &&
        item.kind !== filterTab
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        KIND_LABELS[item.kind].toLowerCase().includes(q)
      );
    });
  }, [allItems, filterTab, searchQuery]);

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDueDate) return;
    setSavingReminder(true);
    try {
      await onAddReminder({
        title: newTitle.trim(),
        detail: newDetail.trim(),
        dueDate: newDueDate,
      });
      setNewTitle('');
      setNewDetail('');
      setNewDueDate(today);
      setShowNewForm(false);
    } finally {
      setSavingReminder(false);
    }
  };

  const handleRecalculateIpc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveIpcRate) return;
    const parsed = Number(ipcDraft);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50) return;
    setSavingIpc(true);
    setIpcSavedMsg(null);
    try {
      await onSaveIpcRate(parsed);
      setIpcSavedMsg('IPC actualizado y proyecciones recalculadas.');
    } finally {
      setSavingIpc(false);
    }
  };

  const handleRemoveReminder = async (item: AgendaItem) => {
    if (!item.isManual) return;
    if (!(await confirmDomesticAction(`¿Eliminar el recordatorio "${item.title}"?`))) return;
    await onDeleteReminder(item.id);
  };

  const getKindIcon = (kind: AgendaItemKind) => {
    switch (kind) {
      case 'deuda':
        return <Landmark className="h-3.5 w-3.5" />;
      case 'tarjeta':
        return <CreditCard className="h-3.5 w-3.5" />;
      case 'egreso':
        return <Receipt className="h-3.5 w-3.5" />;
      case 'ipc':
        return <Percent className="h-3.5 w-3.5" />;
      case 'recordatorio':
        return <ListTodo className="h-3.5 w-3.5" />;
    }
  };

  const currentIpc = dataset.ipcMonthlyRate ?? 0;
  const annualIpc = (Math.pow(1 + currentIpc / 100, 12) - 1) * 100;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            Vencimientos, cuotas, IPC y tareas
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            Agenda y Recordatorios
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0088FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0077EE]"
          >
            <Plus className="h-4 w-4" />
            Nuevo recordatorio
          </button>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          )}
        </div>
      </header>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
            Pendientes (90 días)
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--text)]">
            {counts.pending}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
            Vencidos sin marcar
          </p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${counts.overdue > 0 ? 'text-[var(--red)]' : 'text-[var(--green)]'}`}>
            {counts.overdue}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
            Próximos 7 días
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--amber)]">
            {counts.next7}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
            IPC ingresos vigente
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--navy)]">
            {currentIpc.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%/mes
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            ~{annualIpc.toLocaleString('es-AR', { maximumFractionDigits: 1 })}% anual compuesto
          </p>
        </div>
      </section>

      {/* Acción rápida de IPC para recalcular todas las proyecciones */}
      {onSaveIpcRate && (
        <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <form onSubmit={handleRecalculateIpc} className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300">
                <Percent className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text)]">
                  Actualización mensual de IPC y recálculo de proyecciones
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Al guardar, se actualizan Presupuesto, Flujo de caja y Estructura de Ingresos.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={ipcDraft}
                onChange={(e) => setIpcDraft(e.target.value)}
                aria-label="IPC mensual (%)"
                className="h-8 w-24 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs font-semibold text-[var(--text)]"
              />
              <span className="text-xs text-[var(--muted)]">%/mes</span>
              <button
                type="submit"
                disabled={savingIpc}
                className="rounded-lg bg-[#283b55] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#314663] disabled:opacity-50"
              >
                {savingIpc ? 'Recalculando…' : 'Aplicar IPC y recalcular'}
              </button>
              {ipcSavedMsg && (
                <span className="text-xs font-medium text-[var(--green)]">{ipcSavedMsg}</span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Formulario nuevo recordatorio */}
      {showNewForm && (
        <section className="rounded-xl border border-[#3b507a] bg-[var(--panel)] p-4">
          <form onSubmit={handleCreateReminder} className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Título del recordatorio *
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ej: Cargar IPC INDEC / Pagar acuerdo SGR"
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Detalle / Nota
              </label>
              <input
                type="text"
                value={newDetail}
                onChange={(e) => setNewDetail(e.target.value)}
                placeholder="Ej: Revisar resumen o enviar comprobante"
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Fecha *
              </label>
              <input
                type="date"
                required
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
              />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={savingReminder || !newTitle.trim()}
                className="flex-1 rounded-lg bg-[#0088FF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0077EE] disabled:opacity-50"
              >
                {savingReminder ? '…' : 'Guardar'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="rounded-lg border border-[var(--line)] px-2.5 py-2 text-xs text-[var(--muted)] hover:text-[var(--text)]"
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Card principal: filtros + buscador + tabla */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] p-4">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar vencimiento, deuda, tarjeta o tarea..."
              className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-7 text-xs text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
            {(
              [
                ['pendientes', 'Pendientes'],
                ['todos', 'Todos'],
                ['deuda', 'Deudas'],
                ['tarjeta', 'Tarjetas'],
                ['egreso', 'Vencimientos'],
                ['ipc', 'IPC'],
                ['recordatorio', 'Manuales'],
              ] as [AgendaFilterTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterTab(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filterTab === key
                    ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--table-head,#202633)] text-xs font-medium text-[var(--muted)]">
                <th className="w-12 px-3.5 py-2.5 text-center">Listo</th>
                <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Fecha</th>
                <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Tipo</th>
                <th className="px-3.5 py-2.5 text-left">Vencimiento / Tarea</th>
                <th className="px-3.5 py-2.5 text-left">Detalle</th>
                <th className="px-3.5 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--muted)]">
                    No hay vencimientos o recordatorios para este filtro.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isOverdue = !item.completed && item.dueDate < today;
                  const isToday = !item.completed && item.dueDate === today;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-[var(--panel-hover,#314663)]/40 ${
                        item.completed ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-3.5 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => void onToggleComplete(item.id)}
                          aria-pressed={item.completed}
                          aria-label={`${item.completed ? 'Marcar pendiente' : 'Marcar listo'}: ${item.title}`}
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                            item.completed
                              ? 'border-[var(--green)] bg-[var(--green)] text-white'
                              : 'border-[var(--muted)] text-transparent hover:border-[var(--navy)]'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums text-xs">
                        <span
                          className={
                            isOverdue
                              ? 'font-semibold text-[var(--red)]'
                              : isToday
                              ? 'font-semibold text-[var(--amber)]'
                              : 'text-[var(--text)]'
                          }
                        >
                          {formatDateShort(item.dueDate)}
                        </span>
                        {isOverdue && (
                          <span className="ml-1.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400">
                            Vencido
                          </span>
                        )}
                        {isToday && (
                          <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                            Hoy
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${KIND_BADGE_CLASSES[item.kind]}`}
                        >
                          {getKindIcon(item.kind)}
                          {KIND_LABELS[item.kind]}
                        </span>
                      </td>
                      <td
                        className={`px-3.5 py-2.5 font-medium text-[var(--text)] ${
                          item.completed ? 'line-through text-[var(--muted)]' : ''
                        }`}
                      >
                        {item.title}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-[var(--muted)]">
                        {item.detail}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {item.actionTab && (
                            <button
                              type="button"
                              onClick={() => onNavigate(item.actionTab!)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--navy)] hover:underline"
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              Abrir
                            </button>
                          )}
                          {item.isManual && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveReminder(item)}
                              aria-label={`Eliminar ${item.title}`}
                              className="rounded p-1 text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
