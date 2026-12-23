-- Rollback de 20261223200000_dom_safe_card_delete.sql (DOM-000017)
BEGIN;
DROP FUNCTION IF EXISTS public.dom_delete_or_deactivate_card(integer, uuid);
COMMIT;
