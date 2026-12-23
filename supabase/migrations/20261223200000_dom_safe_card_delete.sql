-- Migración segura y retrocompatible (DOM-000017)
-- Evita HTTP 409 (23503) al eliminar tarjetas que tienen planes mensuales o compras vinculadas,
-- resolviendo atómicamente en servidor: borra si está libre o desactiva conservando historial.

BEGIN;

CREATE OR REPLACE FUNCTION public.dom_delete_or_deactivate_card(
  p_persona_padre_id integer,
  p_card_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_card public.dom_cards%ROWTYPE;
  v_has_plans boolean;
  v_has_purchases boolean;
BEGIN
  PERFORM public.dom_assert_tenant_access(p_persona_padre_id);
  PERFORM pg_catalog.pg_advisory_xact_lock(32626, p_persona_padre_id);

  IF p_card_id IS NULL THEN
    RAISE EXCEPTION 'Tarjeta inválida.';
  END IF;

  SELECT *
    INTO v_card
  FROM public.dom_cards
  WHERE id = p_card_id
    AND persona_padre_id = p_persona_padre_id
  FOR UPDATE;

  IF v_card.id IS NULL THEN
    RAISE EXCEPTION 'La tarjeta o línea de crédito no existe o no pertenece al titular.';
  END IF;

  v_has_plans := EXISTS (
    SELECT 1
    FROM public.dom_card_cash_plans
    WHERE persona_padre_id = p_persona_padre_id
      AND card_id = p_card_id
  );

  v_has_purchases := EXISTS (
    SELECT 1
    FROM public.dom_card_purchases
    WHERE persona_padre_id = p_persona_padre_id
      AND card_id = p_card_id
  );

  IF v_has_plans OR v_has_purchases THEN
    IF v_card.status = 'active' THEN
      UPDATE public.dom_cards
      SET status = 'inactive'
      WHERE id = p_card_id
        AND persona_padre_id = p_persona_padre_id;

      RETURN jsonb_build_object(
        'action', 'deactivated',
        'cardId', p_card_id,
        'status', 'inactive',
        'hasPlans', v_has_plans,
        'hasPurchases', v_has_purchases
      );
    END IF;

    RETURN jsonb_build_object(
      'action', 'already_inactive',
      'cardId', p_card_id,
      'status', v_card.status,
      'hasPlans', v_has_plans,
      'hasPurchases', v_has_purchases
    );
  END IF;

  DELETE FROM public.dom_cards
  WHERE id = p_card_id
    AND persona_padre_id = p_persona_padre_id;

  RETURN jsonb_build_object(
    'action', 'deleted',
    'cardId', p_card_id,
    'status', 'deleted',
    'hasPlans', false,
    'hasPurchases', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dom_delete_or_deactivate_card(integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dom_delete_or_deactivate_card(integer, uuid) TO authenticated;

COMMIT;
