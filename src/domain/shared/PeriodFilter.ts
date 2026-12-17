import { argentinaDate } from './argentinaDate';

export type PeriodFilterMode =
  | 'todos'
  | 'dia'
  | 'semana'
  | 'mes'
  | 'trimestre'
  | 'cuatrimestre'
  | 'anio'
  | 'periodo';

export interface PeriodFilterState {
  mode: PeriodFilterMode;
  fecha: string;
  semana: string;
  mesFiltro: string;
  anio: number;
  trimestre: '1' | '2' | '3' | '4';
  cuatrimestre: '1' | '2' | '3';
  desde: string;
  hasta: string;
}

export interface ResolvedPeriodRange {
  start: string | null;
  end: string | null;
  label: string;
  isFiltered: boolean;
}

const MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const SHORT_MONTHS = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
];

export function createDefaultPeriodFilter(
  now?: Date,
  mode: PeriodFilterMode = 'mes'
): PeriodFilterState {
  const today = now
    ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    : argentinaDate();
  const [yearStr, month] = today.split('-');
  const year = Number(yearStr);
  return {
    mode,
    fecha: today,
    semana: `${year}-W01`,
    mesFiltro: `${yearStr}-${month}`,
    anio: year,
    trimestre: '1',
    cuatrimestre: '1',
    desde: `${yearStr}-${month}-01`,
    hasta: today,
  };
}

function lastDayOfMonth(year: number, monthIndex1: number): string {
  const d = new Date(year, monthIndex1, 0);
  const mm = String(monthIndex1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function isoWeekRange(weekStr: string): { start: string; end: string } | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekStr);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - dayOfWeek + 1 + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

export function formatMonthLabel(ym: string, style: 'short' | 'numeric' | 'long' = 'short'): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const year = match[1];
  const idx = Number(match[2]) - 1;
  if (idx < 0 || idx > 11) return ym;
  if (style === 'numeric') return `${match[2]}-${year}`;
  if (style === 'long') return `${MONTH_NAMES[idx]} ${year}`;
  return `${SHORT_MONTHS[idx]} ${year}`;
}

export function formatDateShort(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return iso;
  return `${Number(d)} ${SHORT_MONTHS[idx]} ${y}`;
}

export function resolvePeriodRange(filter: PeriodFilterState): ResolvedPeriodRange {
  switch (filter.mode) {
    case 'todos':
      return { start: null, end: null, label: 'Todos los períodos', isFiltered: false };
    case 'dia':
      return {
        start: filter.fecha || null,
        end: filter.fecha || null,
        label: filter.fecha ? formatDateShort(filter.fecha) : 'Día',
        isFiltered: true,
      };
    case 'semana': {
      const range = isoWeekRange(filter.semana);
      return {
        start: range?.start ?? null,
        end: range?.end ?? null,
        label: range ? `${formatDateShort(range.start)} al ${formatDateShort(range.end)}` : filter.semana,
        isFiltered: true,
      };
    }
    case 'mes': {
      const match = /^(\d{4})-(\d{2})$/.exec(filter.mesFiltro);
      if (!match) return { start: null, end: null, label: 'Mes', isFiltered: true };
      const y = Number(match[1]);
      const m = Number(match[2]);
      return {
        start: `${filter.mesFiltro}-01`,
        end: lastDayOfMonth(y, m),
        label: formatMonthLabel(filter.mesFiltro, 'long'),
        isFiltered: true,
      };
    }
    case 'trimestre': {
      const q = Number(filter.trimestre);
      const startMonth = (q - 1) * 3 + 1;
      const endMonth = q * 3;
      const labels = ['Ene–mar', 'Abr–jun', 'Jul–sep', 'Oct–dic'];
      return {
        start: `${filter.anio}-${String(startMonth).padStart(2, '0')}-01`,
        end: lastDayOfMonth(filter.anio, endMonth),
        label: `${labels[q - 1] ?? ''} ${filter.anio}`,
        isFiltered: true,
      };
    }
    case 'cuatrimestre': {
      const c = Number(filter.cuatrimestre);
      const startMonth = (c - 1) * 4 + 1;
      const endMonth = c * 4;
      const labels = ['Ene–abr', 'May–ago', 'Sep–dic'];
      return {
        start: `${filter.anio}-${String(startMonth).padStart(2, '0')}-01`,
        end: lastDayOfMonth(filter.anio, endMonth),
        label: `${labels[c - 1] ?? ''} ${filter.anio}`,
        isFiltered: true,
      };
    }
    case 'anio':
      return {
        start: `${filter.anio}-01-01`,
        end: `${filter.anio}-12-31`,
        label: `Año ${filter.anio}`,
        isFiltered: true,
      };
    case 'periodo':
      return {
        start: filter.desde || null,
        end: filter.hasta || null,
        label:
          filter.desde && filter.hasta
            ? `${formatDateShort(filter.desde)} al ${formatDateShort(filter.hasta)}`
            : 'Período personalizado',
        isFiltered: true,
      };
  }
}

export function isDateInPeriod(isoDate: string | undefined | null, filter: PeriodFilterState): boolean {
  if (!isoDate) return filter.mode === 'todos';
  const day = isoDate.slice(0, 10);
  const { start, end } = resolvePeriodRange(filter);
  if (start && day < start) return false;
  if (end && day > end) return false;
  return true;
}

export function generateMonthSequence(startYm: string, count: number): string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(startYm);
  if (!match) return [];
  let year = Number(match[1]);
  let month = Number(match[2]);
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}

export function resolveMatrixMonths(
  filter: PeriodFilterState,
  defaultStartYm: string,
  defaultCount: number
): string[] {
  if (filter.mode === 'todos') {
    return generateMonthSequence(defaultStartYm, defaultCount);
  }
  const { start, end } = resolvePeriodRange(filter);
  if (!start || !end) {
    return generateMonthSequence(defaultStartYm, defaultCount);
  }
  const startYm = start.slice(0, 7);
  const endYm = end.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(startYm) || !/^\d{4}-\d{2}$/.test(endYm) || startYm > endYm) {
    return generateMonthSequence(defaultStartYm, defaultCount);
  }
  let [year, month] = startYm.split('-').map(Number);
  const [endYear, endMonth] = endYm.split('-').map(Number);
  const result: string[] = [];
  while ((year < endYear || (year === endYear && month <= endMonth)) && result.length < 24) {
    result.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result.length > 0 ? result : generateMonthSequence(defaultStartYm, defaultCount);
}
