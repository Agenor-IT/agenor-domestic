import { supabase } from '../../../../infrastructure/supabaseClient';
import type {
  DeleteOrDeactivateCardResult,
  SaveCreditCardInput,
} from '../domain/CreditCardLine';
import type { ICreditCardRepository } from '../domain/ICreditCardRepository';

export class SupabaseCreditCardRepository implements ICreditCardRepository {
  async saveCard(input: SaveCreditCardInput): Promise<void> {
    const payload = {
      persona_padre_id: input.personaPadreId,
      name: input.name,
      credit_limit: input.creditLimit,
      closing_day: input.closingDay,
      due_day: input.dueDay,
      status: input.status,
    };

    if (input.id) {
      const { error } = await supabase
        .from('dom_cards')
        .update(payload)
        .eq('id', input.id)
        .eq('persona_padre_id', input.personaPadreId);
      if (error) throw new Error(error.message || 'No se pudo actualizar la línea de crédito.');
      return;
    }

    const { error } = await supabase.from('dom_cards').insert(payload);
    if (error) throw new Error(error.message || 'No se pudo crear la línea de crédito.');
  }

  async deleteOrDeactivateCard(
    personaPadreId: number,
    cardId: string,
  ): Promise<DeleteOrDeactivateCardResult> {
    const { data, error } = await supabase.rpc('dom_delete_or_deactivate_card', {
      p_persona_padre_id: personaPadreId,
      p_card_id: cardId,
    });
    if (error) {
      throw new Error(error.message || 'No se pudo eliminar o desactivar la tarjeta.');
    }
    const result = data as Partial<DeleteOrDeactivateCardResult> | null;
    if (!result || !result.action) {
      throw new Error('Respuesta inválida al procesar la baja de la tarjeta.');
    }
    return {
      action: result.action,
      cardId: String(result.cardId || cardId),
      status: String(result.status || ''),
      hasPlans: Boolean(result.hasPlans),
      hasPurchases: Boolean(result.hasPurchases),
    };
  }
}
