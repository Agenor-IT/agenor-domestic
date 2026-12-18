import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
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
  onRegisterPayment?: (item: AgendaItem) => void;
  onAddReminder: (reminder: Omit<AgendaReminder, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onNavigate: (tab: string) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

type AgendaRange = 'dia' | 'semana' | 'mes' | 'trimestre' | 'semestre' | 'anio';
type StatusFilter = 'pendientes' | 'todos';
type KindFilter = 'todos' | AgendaItemKind;

const RANGE_OPTIONS: { id: AgendaRange; label: string }[] = [
  { id: 'dia', label: 'Día' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
  { id: 'trimestre', label: 'Trimestre' },
  { id: 'semestre', label: 'Semestre' },
  { id: 'anio', label: 'Año' },
];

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

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  dataset,
  receipts,
  customReminders,
  completedIds,
  onToggleComplete,
  onRegisterPayment,
  onAddReminder,
  onDeleteReminder,
  onNavigate,
  onRefresh,
  isRefreshing = false,
}) => {
  const today = argentinaDate();
  const [range, setRange] = useState<AgendaRange>('dia');
  const [dayOffset, setDayOffset] = useState(0);
  const [showOverdue, setShowOverdue] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pendientes');
  const [kindFilter, setKindFilter] = useState<KindFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');

  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newDueDate, setNewDueDate] = useState(today);
  const [savingReminder, setSavingReminder] = useState(false);

  const selectedDate = useMemo(() => addDays(today, dayOffset), [today, dayOffset]);

  const horizonDays =
    range === 'anio'
      ? 365
      : range === 'semestre'
      ? 185
      : range === 'trimestre'
      ? 95
      : 40;

  const allItems = useMemo(
    () =>
      buildAgendaItems({
        today,
        horizonDays,
        expenses: dataset.expenses,
        receipts,
        bills: dataset.cashSnapshot?.bills ?? [],
        debts: dataset.debts,
        cards: dataset.cards ?? [],
        cardPlans: dataset.cashSnapshot?.plans ?? [],
        transactions: dataset.transactions ?? [],
        ipcMonthlyRate: dataset.ipcMonthlyRate ?? 0,
        customReminders,
        completedIds,
      }),
    [today, horizonDays, dataset, receipts, customReminders, completedIds]
  );

  const overdueCount = useMemo(
    () => allItems.filter((i) => !i.completed && i.dueDate < today).length,
    [allItems, today]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const weekEnd = addDays(selectedDate, 6);
    const quarterEnd = addDays(selectedDate, 90);
    const semesterEnd = addDays(selectedDate, 180);
    const yearEnd = addDays(selectedDate, 365);
    const selectedYm = selectedDate.slice(0, 7);

    return allItems.filter((item) => {
      if (statusFilter === 'pendientes' && item.completed) return false;
      if (kindFilter !== 'todos' && item.kind !== kindFilter) return false;

      let inRange = false;
      switch (range) {
        case 'dia':
          inRange =
            item.dueDate === selectedDate ||
            (showOverdue && !item.completed && item.dueDate < today);
          break;
        case 'semana':
          inRange = item.dueDate >= selectedDate && item.dueDate <= weekEnd;
          break;
        case 'mes':
          inRange = item.dueDate.slice(0, 7) === selectedYm;
          break;
        case 'trimestre':
          inRange = item.dueDate >= selectedDate && item.dueDate <= quarterEnd;
          break;
        case 'semestre':
          inRange = item.dueDate >= selectedDate && item.dueDate <= semesterEnd;
          break;
        case 'anio':
          inRange = item.dueDate >= selectedDate && item.dueDate <= yearEnd;
          break;
      }
      if (!inRange) return false;

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        KIND_LABELS[item.kind].toLowerCase().includes(q)
      );
    });
  }, [allItems, statusFilter, kindFilter, range, selectedDate, showOverdue, today, searchQuery]);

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
      setNewDueDate(selectedDate);
      setShowNewForm(false);
    } finally {
      setSavingReminder(false);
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

  const dayLabel =
    dayOffset === 0
      ? `Hoy · ${formatDateShort(selectedDate)}`
      : dayOffset === 1
      ? `Mañana · ${formatDateShort(selectedDate)}`
      : dayOffset === -1
      ? `Ayer · ${formatDateShort(selectedDate)}`
      : formatDateShort(selectedDate);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            Vencimientos, cuotas y tareas
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            Agenda y Recordatorios
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewDueDate(selectedDate);
              setShowNewForm((prev) => !prev);
            }}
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

      {/* Barra de horizonte temporal */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                range === opt.id
                  ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {range === 'dia' && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                onClick={() => setDayOffset((d) => d - 1)}
                aria-label="Día anterior"
                className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-24 px-2 text-center text-xs font-semibold text-[var(--text)]">
                {dayLabel}
              </span>
              <button
                type="button"
                onClick={() => setDayOffset((d) => d + 1)}
                aria-label="Día siguiente"
                className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {dayOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setDayOffset(0)}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--navy)] hover:underline"
                >
                  Hoy
                </button>
              )}
            </div>
          )}

          {range === 'dia' && overdueCount > 0 && (
            <button
              type="button"
              onClick={() => setShowOverdue((prev) => !prev)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showOverdue
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-[var(--line)] bg-[var(--bg)] text-rose-400 hover:border-rose-500/40'
              }`}
            >
              {showOverdue
                ? `Ocultando vencidos (${overdueCount})`
                : `${overdueCount} vencido${overdueCount === 1 ? '' : 's'} anterior${overdueCount === 1 ? '' : 'es'}`}
            </button>
          )}
        </div>
      </div>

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

      {/* Card principal: buscador + filtros + tabla */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--panel)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] p-4">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar vencimiento, deuda o tarea..."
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

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as KindFilter)}
              aria-label="Filtrar por tipo"
              className="h-8 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text)] focus:border-[var(--navy)] focus:outline-none"
            >
              <option value="todos">Tipo: Todos</option>
              <option value="deuda">Deudas</option>
              <option value="tarjeta">Tarjetas</option>
              <option value="egreso">Vencimientos</option>
              <option value="ipc">IPC</option>
              <option value="recordatorio">Manuales</option>
            </select>

            <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {(
                [
                  ['pendientes', 'Pendientes'],
                  ['todos', 'Todos'],
                ] as [StatusFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === key
                      ? 'border border-[#3b507a] bg-[#26334e] text-[#a2baff]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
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
                    {range === 'dia'
                      ? `Sin vencimientos ni recordatorios para ${dayOffset === 0 ? 'hoy' : formatDateShort(selectedDate)}.`
                      : 'Sin vencimientos o recordatorios para este período.'}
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
                          onClick={() => {
                            if (!item.completed && item.paymentPreset && onRegisterPayment) {
                              onRegisterPayment(item);
                            } else {
                              void onToggleComplete(item.id);
                            }
                          }}
                          aria-pressed={item.completed}
                          title={
                            !item.completed && item.paymentPreset && onRegisterPayment
                              ? 'Registrar pago y asiento contable'
                              : item.completed
                              ? 'Marcar pendiente'
                              : 'Marcar listo'
                          }
                          aria-label={`${
                            !item.completed && item.paymentPreset && onRegisterPayment
                              ? 'Registrar pago y asiento'
                              : item.completed
                              ? 'Marcar pendiente'
                              : 'Marcar listo'
                          }: ${item.title}`}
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
