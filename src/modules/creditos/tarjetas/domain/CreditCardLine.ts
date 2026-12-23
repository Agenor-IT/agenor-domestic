import type { DomCardDTO } from '../../../../application/site/SiteAnalyticsSelectors';

export type CardLineStatus = 'active' | 'inactive';

export interface SaveCreditCardInput {
  id?: string;
  personaPadreId: number;
  name: string;
  creditLimit: number;
  closingDay: number;
  dueDay: number;
  status: CardLineStatus;
}

export type CardDeleteAction = 'deleted' | 'deactivated' | 'already_inactive';

export interface DeleteOrDeactivateCardResult {
  action: CardDeleteAction;
  cardId: string;
  status: string;
  hasPlans: boolean;
  hasPurchases: boolean;
}

export interface CreditSummaryMetrics {
  activeCardsCount: number;
  totalLimit: number;
  totalUsed: number;
  totalAvailable: number;
}

export function clampBillingDay(rawDay: number, fallback: number): number {
  const numeric = Number(rawDay);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(28, Math.max(1, Math.round(numeric)));
}

export function parseAndValidateCardForm(params: {
  personaPadreId: number;
  editingId?: string;
  name: string;
  creditLimitText: string;
  closingDayText: string;
  dueDayText: string;
  status: CardLineStatus;
}): SaveCreditCardInput {
  const trimmedName = params.name.trim();
  if (!trimmedName) {
    throw new Error('Ingresá el nombre de la tarjeta o línea de crédito.');
  }
  const parsedLimit = Number(params.creditLimitText.replace(',', '.'));
  if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
    throw new Error('El límite debe ser un monto válido.');
  }

  return {
    id: params.editingId,
    personaPadreId: params.personaPadreId,
    name: trimmedName,
    creditLimit: parsedLimit,
    closingDay: clampBillingDay(Number(params.closingDayText) || 27, 27),
    dueDay: clampBillingDay(Number(params.dueDayText) || 10, 10),
    status: params.status,
  };
}

export function computeCreditSummary(
  cards: DomCardDTO[],
  cardDebtArs: number,
  cardFutureUnaccrued: number,
  cardDebtUsd: number,
  usdExchangeRate: number,
): CreditSummaryMetrics {
  const activeCards = cards.filter((c) => c.status === 'active');
  const totalLimit = activeCards.reduce((sum, c) => sum + (c.creditLimit || 0), 0);
  const totalUsed = cardDebtArs + cardFutureUnaccrued + cardDebtUsd * usdExchangeRate;
  const totalAvailable = totalLimit > 0 ? Math.max(0, totalLimit - totalUsed) : 0;

  return {
    activeCardsCount: activeCards.length,
    totalLimit,
    totalUsed,
    totalAvailable,
  };
}

export function computeCardRowAvailable(
  card: DomCardDTO,
  activeCardsCount: number,
  totalLimit: number,
  totalUsed: number,
  totalAvailable: number,
): number | null {
  if (card.status !== 'active') return null;
  if (activeCardsCount === 1) return totalAvailable;
  return totalLimit > 0
    ? Math.max(0, card.creditLimit - totalUsed * (card.creditLimit / totalLimit))
    : 0;
}
