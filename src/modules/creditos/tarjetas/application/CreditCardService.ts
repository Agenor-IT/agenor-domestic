import {
  parseAndValidateCardForm,
  type CardLineStatus,
  type DeleteOrDeactivateCardResult,
} from '../domain/CreditCardLine';
import type { ICreditCardRepository } from '../domain/ICreditCardRepository';

export interface CardActionNotice {
  tone: 'info' | 'success';
  message: string;
}

export class CreditCardService {
  constructor(private readonly repository: ICreditCardRepository) {}

  async saveFromForm(params: {
    personaPadreId: number;
    editingId?: string;
    name: string;
    creditLimitText: string;
    closingDayText: string;
    dueDayText: string;
    status: CardLineStatus;
  }): Promise<void> {
    const validated = parseAndValidateCardForm(params);
    await this.repository.saveCard(validated);
  }

  async removeOrDeactivate(
    personaPadreId: number,
    cardId: string,
    cardName: string,
  ): Promise<{ result: DeleteOrDeactivateCardResult; notice: CardActionNotice | null }> {
    const result = await this.repository.deleteOrDeactivateCard(personaPadreId, cardId);

    if (result.action === 'deactivated') {
      return {
        result,
        notice: {
          tone: 'info',
          message: `"${cardName}" tiene resúmenes o compras vinculadas, por lo que pasó a estado Inactiva para conservar el historial.`,
        },
      };
    }

    if (result.action === 'already_inactive') {
      return {
        result,
        notice: {
          tone: 'info',
          message: `"${cardName}" ya está Inactiva y conserva resúmenes o compras vinculadas; no se elimina para proteger el historial.`,
        },
      };
    }

    return {
      result,
      notice: {
        tone: 'success',
        message: `"${cardName}" se eliminó correctamente.`,
      },
    };
  }
}
