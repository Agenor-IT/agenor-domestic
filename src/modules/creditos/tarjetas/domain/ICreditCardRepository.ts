import type {
  DeleteOrDeactivateCardResult,
  SaveCreditCardInput,
} from '../domain/CreditCardLine';

export interface ICreditCardRepository {
  saveCard(input: SaveCreditCardInput): Promise<void>;
  deleteOrDeactivateCard(
    personaPadreId: number,
    cardId: string,
  ): Promise<DeleteOrDeactivateCardResult>;
}
