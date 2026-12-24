import React, { useState, useEffect } from 'react';
import { SlidersHorizontal, RefreshCw, Search, X } from 'lucide-react';
import {
  PeriodFilterMode,
  PeriodFilterState,
  createDefaultPeriodFilter,
} from '../../../domain/shared/PeriodFilter';
import { SiteSelect } from './SiteSelect';

interface PeriodFilterBarProps {
  filter: PeriodFilterState;
  onApply: (next: PeriodFilterState) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  hideSearch?: boolean;
  rightSlot?: React.ReactNode;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  defaultMode?: PeriodFilterMode;
}

const MODE_OPTIONS: { value: PeriodFilterMode; label: string }[] = [
  { value: 'todos', label: 'Todos los períodos' },
  { value: 'dia', label: 'Día' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'trimestre', label: 'Trimestre' },
  { value: 'cuatrimestre', label: 'Cuatrimestre' },
  { value: 'anio', label: 'Año' },
  { value: 'periodo', label: 'Período personalizado' },
];

const TRIMESTRE_OPTIONS = [
  { value: '1', label: 'Ene–mar' },
  { value: '2', label: 'Abr–jun' },
  { value: '3', label: 'Jul–sep' },
  { value: '4', label: 'Oct–dic' },
];

const CUATRIMESTRE_OPTIONS = [
  { value: '1', label: 'Ene–abr' },
  { value: '2', label: 'May–ago' },
  { value: '3', label: 'Sep–dic' },
];

const inputClass =
  'h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)] focus:border-[var(--navy)] focus:outline-none';

export const PeriodFilterBar: React.FC<PeriodFilterBarProps> = ({
  filter,
  onApply,
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Ej. combustible',
  hideSearch = false,
  rightSlot,
  onRefresh,
  isRefreshing = false,
  defaultMode = 'mes',
}) => {
  const [draft, setDraft] = useState<PeriodFilterState>(filter);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  useEffect(() => {
    setDraft(filter);
  }, [filter]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onApply(draft);
  };

  const defaultFilter = createDefaultPeriodFilter(undefined, defaultMode);
  const isNonDefault =
    filter.mode !== defaultFilter.mode ||
    (defaultMode === 'mes' && filter.mesFiltro !== defaultFilter.mesFiltro);

  const handleClear = () => {
    const reset = createDefaultPeriodFilter(undefined, defaultMode);
    setDraft(reset);
    onApply(reset);
  };

  return (
    <div className="site-card p-2.5 sm:p-4">
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          className="inline-flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--navy)]" />
          <span className="truncate">
            {MODE_OPTIONS.find((o) => o.value === filter.mode)?.label ?? 'Período'}
            {filter.mode === 'mes' && filter.mesFiltro ? ` · ${filter.mesFiltro}` : ''}
            {searchQuery ? ` · "${searchQuery}"` : ''}
          </span>
        </button>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Actualizar"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
      <div className={`${mobileExpanded ? 'mt-2.5 flex' : 'hidden'} flex-col gap-3 sm:mt-0 sm:flex lg:flex-row lg:items-end lg:justify-between`}>
        <form
          aria-label="Filtrar por período"
          onSubmit={handleSubmit}
          className="flex flex-wrap items-end gap-2.5"
        >
          <div className="flex w-full flex-col gap-1 sm:w-auto">
            <label htmlFor="period-mode" className="text-[11px] font-medium text-[var(--muted)]">
              Filtrar por
            </label>
            <SiteSelect
              id="period-mode"
              name="filtro"
              ariaLabel="Filtrar por"
              value={draft.mode}
              onChange={(val) => setDraft((prev) => ({ ...prev, mode: val as PeriodFilterMode }))}
              options={MODE_OPTIONS}
              className="w-full sm:w-auto sm:min-w-[11.5rem]"
            />
          </div>

          {draft.mode === 'dia' && (
            <div className="flex flex-col gap-1">
              <label htmlFor="period-fecha" className="text-[11px] font-medium text-[var(--muted)]">
                Fecha
              </label>
              <input
                id="period-fecha"
                type="date"
                value={draft.fecha}
                onChange={(e) => setDraft((prev) => ({ ...prev, fecha: e.target.value }))}
                className={inputClass}
              />
            </div>
          )}

          {draft.mode === 'semana' && (
            <div className="flex flex-col gap-1">
              <label htmlFor="period-semana" className="text-[11px] font-medium text-[var(--muted)]">
                Semana
              </label>
              <input
                id="period-semana"
                type="week"
                placeholder="AAAA-W01"
                value={draft.semana}
                onChange={(e) => setDraft((prev) => ({ ...prev, semana: e.target.value }))}
                className={inputClass}
              />
            </div>
          )}

          {draft.mode === 'mes' && (
            <div className="flex flex-col gap-1">
              <label htmlFor="period-mesFiltro" className="text-[11px] font-medium text-[var(--muted)]">
                Mes
              </label>
              <input
                id="period-mesFiltro"
                type="month"
                placeholder="AAAA-MM"
                value={draft.mesFiltro}
                onChange={(e) => setDraft((prev) => ({ ...prev, mesFiltro: e.target.value }))}
                className={inputClass}
              />
            </div>
          )}

          {(draft.mode === 'trimestre' || draft.mode === 'cuatrimestre' || draft.mode === 'anio') && (
            <div className="flex flex-col gap-1">
              <label htmlFor="period-anio" className="text-[11px] font-medium text-[var(--muted)]">
                Año
              </label>
              <input
                id="period-anio"
                type="number"
                min={2000}
                max={2100}
                value={draft.anio}
                onChange={(e) => setDraft((prev) => ({ ...prev, anio: Number(e.target.value) || new Date().getFullYear() }))}
                className={`${inputClass} w-24 tabular-nums`}
              />
            </div>
          )}

          {draft.mode === 'trimestre' && (
            <div className="flex w-full flex-col gap-1 sm:w-auto">
              <label htmlFor="period-trimestre" className="text-[11px] font-medium text-[var(--muted)]">
                Trimestre
              </label>
              <SiteSelect
                id="period-trimestre"
                ariaLabel="Trimestre"
                value={draft.trimestre}
                onChange={(val) => setDraft((prev) => ({ ...prev, trimestre: val as '1' | '2' | '3' | '4' }))}
                options={TRIMESTRE_OPTIONS}
                className="w-full sm:w-auto sm:min-w-[7.5rem]"
              />
            </div>
          )}

          {draft.mode === 'cuatrimestre' && (
            <div className="flex w-full flex-col gap-1 sm:w-auto">
              <label htmlFor="period-cuatrimestre" className="text-[11px] font-medium text-[var(--muted)]">
                Cuatrimestre
              </label>
              <SiteSelect
                id="period-cuatrimestre"
                ariaLabel="Cuatrimestre"
                value={draft.cuatrimestre}
                onChange={(val) => setDraft((prev) => ({ ...prev, cuatrimestre: val as '1' | '2' | '3' }))}
                options={CUATRIMESTRE_OPTIONS}
                className="w-full sm:w-auto sm:min-w-[7.5rem]"
              />
            </div>
          )}

          {draft.mode === 'periodo' && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="period-desde" className="text-[11px] font-medium text-[var(--muted)]">
                  Desde
                </label>
                <input
                  id="period-desde"
                  type="date"
                  value={draft.desde}
                  onChange={(e) => setDraft((prev) => ({ ...prev, desde: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="period-hasta" className="text-[11px] font-medium text-[var(--muted)]">
                  Hasta
                </label>
                <input
                  id="period-hasta"
                  type="date"
                  value={draft.hasta}
                  onChange={(e) => setDraft((prev) => ({ ...prev, hasta: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </>
          )}

          <button
            type="submit"
            className="h-9 rounded-lg border border-[#3b507a] bg-[#26334e] px-3.5 text-sm font-medium text-[#f3f4f7] hover:bg-[#314266]"
          >
            Aplicar
          </button>

          {isNonDefault && (
            <button
              type="button"
              onClick={handleClear}
              className="h-9 rounded-lg px-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--text)]"
            >
              Limpiar
            </button>
          )}

          {onRefresh && (rightSlot || hideSearch) && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Actualizar datos desde Supabase sin recargar el navegador"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          )}
        </form>

        {rightSlot ? (
          <div className="flex flex-wrap items-stretch gap-2">{rightSlot}</div>
        ) : !hideSearch ? (
          <div className="flex flex-col gap-1 lg:min-w-[22rem]">
            <label htmlFor="site-global-search" className="text-[11px] font-medium text-[var(--muted)]">
              Buscar en esta pantalla
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  id="site-global-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className={`${inputClass} w-full pl-8 pr-8`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => onSearchChange('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  title="Actualizar datos desde Supabase sin recargar el navegador"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--panel-hover,#20252f)] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
