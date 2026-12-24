import React, { useMemo, useState } from 'react';
import { CreditCard, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { DomCardDTO } from '../../../../application/site/SiteAnalyticsSelectors';
import { confirmDomesticAction } from '../../../../presentation/components/DomesticConfirmation';
import {
  SiteColumn,
  SiteSortableTable,
  formatArs,
  formatUsd,
} from '../../../../presentation/components/site/SitePrimitives';
import { SiteSelect } from '../../../../presentation/components/site/SiteSelect';
import type { SourceDrilldownRequest } from '../../../../presentation/components/site/SourceDrilldownDrawer';
import {
  computeCardRowAvailable,
  computeCreditSummary,
  type CardLineStatus,
} from '../domain/CreditCardLine';
import { CreditCardService, type CardActionNotice } from '../application/CreditCardService';
import { SupabaseCreditCardRepository } from '../infrastructure/SupabaseCreditCardRepository';

interface CreditosViewProps {
  personaPadreId: number;
  cards: DomCardDTO[];
  cardDebtArs: number;
  cardDebtUsd: number;
  cardFutureUnaccrued: number;
  usdExchangeRate: number;
  onDataChanged: () => void;
  isRefreshing?: boolean;
  onDrilldown?: (req: SourceDrilldownRequest) => void;
}

const defaultCardService = new CreditCardService(new SupabaseCreditCardRepository());

export const CreditosView: React.FC<CreditosViewProps> = ({
  personaPadreId,
  cards,
  cardDebtArs,
  cardDebtUsd,
  cardFutureUnaccrued,
  usdExchangeRate,
  onDataChanged,
  isRefreshing = false,
  onDrilldown,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DomCardDTO | null>(null);
  const [name, setName] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [closingDay, setClosingDay] = useState('27');
  const [dueDay, setDueDay] = useState('10');
  const [status, setStatus] = useState<CardLineStatus>('active');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<CardActionNotice | null>(null);

  const summary = useMemo(
    () =>
      computeCreditSummary(
        cards,
        cardDebtArs,
        cardFutureUnaccrued,
        cardDebtUsd,
        usdExchangeRate,
      ),
    [cards, cardDebtArs, cardFutureUnaccrued, cardDebtUsd, usdExchangeRate],
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setCreditLimit('');
    setClosingDay('27');
    setDueDay('10');
    setStatus('active');
    setError(null);
    setNotice(null);
    setModalOpen(true);
  };

  const openEdit = (c: DomCardDTO) => {
    setEditing(c);
    setName(c.name);
    setCreditLimit(String(c.creditLimit || 0));
    setClosingDay(String(c.closingDay || 27));
    setDueDay(String(c.dueDay || 10));
    setStatus(c.status === 'active' ? 'active' : 'inactive');
    setError(null);
    setNotice(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await defaultCardService.saveFromForm({
        personaPadreId,
        editingId: editing?.id,
        name,
        creditLimitText: creditLimit,
        closingDayText: closingDay,
        dueDayText: dueDay,
        status,
      });
      setModalOpen(false);
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la línea de crédito.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (card: DomCardDTO) => {
    const ok = await confirmDomesticAction(`¿Eliminar la tarjeta o línea "${card.name}"?`);
    if (!ok) return;
    setError(null);
    setNotice(null);
    try {
      const outcome = await defaultCardService.removeOrDeactivate(
        personaPadreId,
        card.id,
        card.name,
      );
      setNotice(outcome.notice);
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la tarjeta o línea.');
    }
  };

  const columns: SiteColumn<DomCardDTO>[] = [
    {
      key: 'name',
      label: 'Tarjeta / Línea de Crédito',
      sortValue: (c) => c.name,
      render: (c) => (
        <button
          type="button"
          onClick={() =>
            onDrilldown?.({
              title: `Tarjeta · ${c.name}`,
              book: 'tarjetas',
              sourceTab: 'planificador',
              sourceTabLabel: 'Ir a Planificador',
            })
          }
          className="inline-flex items-center gap-2 text-left font-medium text-[var(--navy)] hover:underline cursor-pointer"
        >
          <CreditCard className="h-4 w-4 text-[var(--navy)] shrink-0" />
          {c.name}
        </button>
      ),
    },
    {
      key: 'closingDay',
      label: 'Cierre',
      align: 'right',
      sortValue: (c) => c.closingDay,
      render: (c) => `Día ${c.closingDay}`,
    },
    {
      key: 'dueDay',
      label: 'Vencimiento',
      align: 'right',
      sortValue: (c) => c.dueDay,
      render: (c) => `Día ${c.dueDay}`,
    },
    {
      key: 'creditLimit',
      label: 'Límite Total',
      align: 'right',
      sortValue: (c) => c.creditLimit,
      render: (c) => <span className="font-semibold tabular-nums">{formatArs(c.creditLimit)}</span>,
    },
    {
      key: 'available',
      label: 'Disponible Actual',
      align: 'right',
      sortValue: (c) =>
        computeCardRowAvailable(
          c,
          summary.activeCardsCount,
          summary.totalLimit,
          summary.totalUsed,
          summary.totalAvailable,
        ) ?? -1,
      render: (c) => {
        const avail = computeCardRowAvailable(
          c,
          summary.activeCardsCount,
          summary.totalLimit,
          summary.totalUsed,
          summary.totalAvailable,
        );
        if (avail === null) return <span className="text-[var(--muted)]">—</span>;
        return <span className="font-semibold tabular-nums text-[var(--green)]">{formatArs(avail)}</span>;
      },
    },
    {
      key: 'status',
      label: 'Estado',
      sortValue: (c) => c.status,
      render: (c) => (
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
            c.status === 'active'
              ? 'bg-emerald-500/15 text-[var(--green)]'
              : 'bg-[var(--bg)] text-[var(--muted)]'
          }`}
        >
          {c.status === 'active' ? 'Activa' : 'Inactiva'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Acciones',
      align: 'right',
      render: (c) => (
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => openEdit(c)}
            title="Editar tarjeta o límite"
            aria-label="Editar tarjeta"
            className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(c)}
            title="Eliminar o desactivar tarjeta"
            aria-label="Eliminar tarjeta"
            className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--red)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--navy)]">
            Líneas habilitadas · Tarjetas y Descubiertos
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
            Créditos y Líneas
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDataChanged}
            disabled={isRefreshing}
            title="Actualizar tarjetas y cupos desde Supabase sin recargar el navegador"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3b507a] bg-[#1b2437] px-3 py-1.5 text-xs font-medium text-[#a2baff] hover:bg-[#26334e]"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar tarjeta / línea
          </button>
        </div>
      </header>

      {error && !modalOpen && (
        <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </p>
      )}

      {notice && !modalOpen && (
        <p
          role="status"
          className={`rounded-xl border p-3 text-xs ${
            notice.tone === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          {notice.message}
        </p>
      )}

      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="site-hero-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Límite Total Activo</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--text)]">
            {formatArs(summary.totalLimit)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {summary.activeCardsCount} {summary.activeCardsCount === 1 ? 'línea activa' : 'líneas activas'}
          </p>
        </div>

        <div className="site-warn-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Cupo Utilizado</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--warn,#f1c27b)]">
            {formatArs(summary.totalUsed)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
            Resumen ({formatArs(cardDebtArs)}) + cuotas ({formatArs(cardFutureUnaccrued)}) + {formatUsd(cardDebtUsd)} (TC {formatArs(usdExchangeRate)})
          </p>
        </div>

        <div className="site-card p-4">
          <p className="text-xs font-medium text-[var(--muted)]">Crédito Disponible</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--green)]">
            {formatArs(summary.totalAvailable)}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">Margen libre estimado para compras</p>
        </div>
      </section>

      <SiteSortableTable
        rows={cards}
        columns={columns}
        getRowKey={(c) => c.id}
        initialSortKey="creditLimit"
        initialSortDir="desc"
        emptyMessage="Todavía no cargaste tarjetas ni líneas de crédito."
      />

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form onSubmit={handleSave} className="site-card w-full max-w-md space-y-4 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="text-base font-semibold text-[var(--text)]">
                {editing ? 'Editar tarjeta / línea' : 'Nueva tarjeta o línea de crédito'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && <p className="rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-300">{error}</p>}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Nombre (ej. Naranja X, Descubierto Banco)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">Límite total (ARS)</label>
                <input
                  type="number"
                  step="0.01"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] tabular-nums"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">Día cierre</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">Día vencimiento</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">Estado</label>
                <SiteSelect
                  ariaLabel="Estado"
                  value={status}
                  onChange={(val) => setStatus(val as CardLineStatus)}
                  options={[
                    { value: 'active', label: 'Activa' },
                    { value: 'inactive', label: 'Inactiva' },
                  ]}
                  className="w-full"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg border border-[#3b507a] bg-[#26334e] px-3.5 py-1.5 text-xs font-medium text-[#f3f4f7] hover:bg-[#314266] disabled:opacity-60"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
