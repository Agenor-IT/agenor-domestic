-- 1. Abrir ejercicio fiscal 2027 para todos los tenants existentes
INSERT INTO public.dom_fiscal_years (persona_padre_id, year, start_date, end_date, status)
SELECT DISTINCT persona_padre_id, 2027, DATE '2027-01-01', DATE '2027-12-31', 'open'
FROM public.dom_fiscal_years
ON CONFLICT (persona_padre_id, year) DO NOTHING;

-- 2. Crear tabla public.dom_fixed_assets con multitenant y RLS estricto
CREATE TABLE IF NOT EXISTS public.dom_fixed_assets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  persona_padre_id integer NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  acquisition_date date NOT NULL,
  acquisition_cost numeric(18,2) NOT NULL DEFAULT 0,
  useful_life_years integer NOT NULL DEFAULT 5,
  residual_value numeric(18,2) NOT NULL DEFAULT 0,
  accumulated_depreciation numeric(18,2) NOT NULL DEFAULT 0,
  asset_account_id bigint,
  accumulated_depreciation_account_id bigint,
  depreciation_expense_account_id bigint,
  location text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dom_fixed_assets_tenant ON public.dom_fixed_assets (persona_padre_id);
ALTER TABLE public.dom_fixed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dom_fixed_assets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dom_fixed_assets_authenticated_owner ON public.dom_fixed_assets;
CREATE POLICY dom_fixed_assets_authenticated_owner
  ON public.dom_fixed_assets
  FOR ALL
  TO authenticated
  USING (persona_padre_id = (SELECT public.dom_current_persona_padre_id()))
  WITH CHECK (persona_padre_id = (SELECT public.dom_current_persona_padre_id()));

-- 3. Crear tabla public.dom_inventory_items con multitenant y RLS estricto
CREATE TABLE IF NOT EXISTS public.dom_inventory_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  persona_padre_id integer NOT NULL,
  sku text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  unit_measure text NOT NULL DEFAULT 'unidad',
  current_stock numeric(18,4) NOT NULL DEFAULT 0,
  minimum_stock numeric(18,4) NOT NULL DEFAULT 0,
  unit_cost numeric(18,2) NOT NULL DEFAULT 0,
  selling_price numeric(18,2) NOT NULL DEFAULT 0,
  inventory_account_id bigint,
  cogs_account_id bigint,
  sales_account_id bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dom_inventory_items_tenant ON public.dom_inventory_items (persona_padre_id);
ALTER TABLE public.dom_inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dom_inventory_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dom_inventory_items_authenticated_owner ON public.dom_inventory_items;
CREATE POLICY dom_inventory_items_authenticated_owner
  ON public.dom_inventory_items
  FOR ALL
  TO authenticated
  USING (persona_padre_id = (SELECT public.dom_current_persona_padre_id()))
  WITH CHECK (persona_padre_id = (SELECT public.dom_current_persona_padre_id()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.dom_fixed_assets, public.dom_inventory_items TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

NOTIFY pgrst, 'reload schema';
