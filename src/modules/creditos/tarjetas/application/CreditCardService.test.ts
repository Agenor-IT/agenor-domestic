import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreditCardService } from './CreditCardService';
import type { ICreditCardRepository } from '../domain/ICreditCardRepository';
import { SupabaseCreditCardRepository } from '../infrastructure/SupabaseCreditCardRepository';

const { rpcMock, fromMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('../../../../infrastructure/supabaseClient', () => ({
  supabase: {
    rpc: rpcMock,
    from: fromMock,
  },
}));

describe('CreditCardService + SupabaseCreditCardRepository (DOM-000017)', () => {
  let repo: ICreditCardRepository;
  let service: CreditCardService;

  beforeEach(() => {
    rpcMock.mockReset();
    fromMock.mockReset();
    repo = new SupabaseCreditCardRepository();
    service = new CreditCardService(repo);
  });

  it('usa el RPC seguro dom_delete_or_deactivate_card y nunca llama DELETE directo sobre dom_cards', async () => {
    rpcMock.mockResolvedValue({
      data: {
        action: 'deactivated',
        cardId: 'card-1',
        status: 'inactive',
        hasPlans: true,
        hasPurchases: false,
      },
      error: null,
    });

    const outcome = await service.removeOrDeactivate(910014001, 'card-1', 'Visa Demo');

    expect(fromMock).not.toHaveBeenCalled();
    expect(rpcMock).toHaveBeenCalledWith('dom_delete_or_deactivate_card', {
      p_persona_padre_id: 910014001,
      p_card_id: 'card-1',
    });
    expect(outcome.result.action).toBe('deactivated');
    expect(outcome.notice?.tone).toBe('info');
    expect(outcome.notice?.message).toContain('Inactiva');
  });

  it('informa correctamente cuando la tarjeta ya estaba inactiva con historial vinculado', async () => {
    rpcMock.mockResolvedValue({
      data: {
        action: 'already_inactive',
        cardId: 'card-2',
        status: 'inactive',
        hasPlans: true,
        hasPurchases: false,
      },
      error: null,
    });

    const outcome = await service.removeOrDeactivate(1, 'card-2', 'QA Card');

    expect(outcome.result.action).toBe('already_inactive');
    expect(outcome.notice?.tone).toBe('info');
    expect(outcome.notice?.message).toContain('ya está Inactiva');
  });

  it('elimina definitivamente cuando la tarjeta no tiene resúmenes ni compras', async () => {
    rpcMock.mockResolvedValue({
      data: {
        action: 'deleted',
        cardId: 'card-3',
        status: 'deleted',
        hasPlans: false,
        hasPurchases: false,
      },
      error: null,
    });

    const outcome = await service.removeOrDeactivate(910014001, 'card-3', 'Tarjeta Nueva');

    expect(outcome.result.action).toBe('deleted');
    expect(outcome.notice?.tone).toBe('success');
    expect(outcome.notice?.message).toContain('eliminó');
  });

  it('valida nombre y límite antes de guardar', async () => {
    await expect(
      service.saveFromForm({
        personaPadreId: 910014001,
        name: '   ',
        creditLimitText: '1000',
        closingDayText: '25',
        dueDayText: '10',
        status: 'active',
      }),
    ).rejects.toThrow('nombre');

    await expect(
      service.saveFromForm({
        personaPadreId: 910014001,
        name: 'Visa',
        creditLimitText: '-50',
        closingDayText: '25',
        dueDayText: '10',
        status: 'active',
      }),
    ).rejects.toThrow('límite');
  });
});
