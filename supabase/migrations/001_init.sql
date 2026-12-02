-- ============================================================================
-- Coffee Shop Orders — Initial Schema, RLS, Storage & Seed Data
-- File: supabase/migrations/001_init.sql
-- Safe to run multiple times (idempotent).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

-- Admins table: maps Supabase Auth users to admin privileges
CREATE TABLE IF NOT EXISTS public.admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Customers table
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text,
  email text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Menu items table
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Espresso',
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  image_url text,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Orders table
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number serial NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  total_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Order line items table (stores price & name snapshot at time of order)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Helper Functions & Triggers
-- ----------------------------------------------------------------------------

-- Returns true if the current authenticated user is listed in public.admins
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;

-- Automatically update orders.updated_at on row modification
CREATE OR REPLACE FUNCTION public.set_orders_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_menu_item_id ON public.order_items(menu_item_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_is_available ON public.menu_items(is_available);

-- ----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- admins: users can check their own membership; admins can read the list.
-- Inserts/updates/deletes are restricted to SQL Editor / service role.
DROP POLICY IF EXISTS "Admins can view own or admin records" ON public.admins;
CREATE POLICY "Admins can view own or admin records"
  ON public.admins
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- customers: full CRUD for verified admins only
DROP POLICY IF EXISTS "Admins can select customers" ON public.customers;
CREATE POLICY "Admins can select customers"
  ON public.customers FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert customers" ON public.customers;
CREATE POLICY "Admins can insert customers"
  ON public.customers FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update customers" ON public.customers;
CREATE POLICY "Admins can update customers"
  ON public.customers FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete customers" ON public.customers;
CREATE POLICY "Admins can delete customers"
  ON public.customers FOR DELETE TO authenticated
  USING (public.is_admin());

-- menu_items: full CRUD for verified admins only
DROP POLICY IF EXISTS "Admins can select menu_items" ON public.menu_items;
CREATE POLICY "Admins can select menu_items"
  ON public.menu_items FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert menu_items" ON public.menu_items;
CREATE POLICY "Admins can insert menu_items"
  ON public.menu_items FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update menu_items" ON public.menu_items;
CREATE POLICY "Admins can update menu_items"
  ON public.menu_items FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete menu_items" ON public.menu_items;
CREATE POLICY "Admins can delete menu_items"
  ON public.menu_items FOR DELETE TO authenticated
  USING (public.is_admin());

-- orders: full CRUD for verified admins only
DROP POLICY IF EXISTS "Admins can select orders" ON public.orders;
CREATE POLICY "Admins can select orders"
  ON public.orders FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert orders" ON public.orders;
CREATE POLICY "Admins can insert orders"
  ON public.orders FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update orders" ON public.orders;
CREATE POLICY "Admins can update orders"
  ON public.orders FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
CREATE POLICY "Admins can delete orders"
  ON public.orders FOR DELETE TO authenticated
  USING (public.is_admin());

-- order_items: full CRUD for verified admins only
DROP POLICY IF EXISTS "Admins can select order_items" ON public.order_items;
CREATE POLICY "Admins can select order_items"
  ON public.order_items FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert order_items" ON public.order_items;
CREATE POLICY "Admins can insert order_items"
  ON public.order_items FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update order_items" ON public.order_items;
CREATE POLICY "Admins can update order_items"
  ON public.order_items FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete order_items" ON public.order_items;
CREATE POLICY "Admins can delete order_items"
  ON public.order_items FOR DELETE TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. Storage Bucket & Policies (menu-photos)
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('menu-photos', 'menu-photos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can view menu photos" ON storage.objects;
CREATE POLICY "Public can view menu photos"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'menu-photos');

DROP POLICY IF EXISTS "Admins can upload menu photos" ON storage.objects;
CREATE POLICY "Admins can upload menu photos"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'menu-photos' AND public.is_admin());

DROP POLICY IF EXISTS "Admins can update menu photos" ON storage.objects;
CREATE POLICY "Admins can update menu photos"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'menu-photos' AND public.is_admin())
  WITH CHECK (bucket_id = 'menu-photos' AND public.is_admin());

DROP POLICY IF EXISTS "Admins can delete menu photos" ON storage.objects;
CREATE POLICY "Admins can delete menu photos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'menu-photos' AND public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. Sample Seed Data (guarded for idempotency)
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_cust_maya    uuid := '11111111-1111-4111-8111-111111111101';
  v_cust_jordan  uuid := '11111111-1111-4111-8111-111111111102';
  v_cust_priya   uuid := '11111111-1111-4111-8111-111111111103';
  v_cust_sam     uuid := '11111111-1111-4111-8111-111111111104';

  v_item_amer    uuid := '22222222-2222-4222-8222-222222222201';
  v_item_latte   uuid := '22222222-2222-4222-8222-222222222202';
  v_item_capp    uuid := '22222222-2222-4222-8222-222222222203';
  v_item_cold    uuid := '22222222-2222-4222-8222-222222222204';
  v_item_matcha  uuid := '22222222-2222-4222-8222-222222222205';
  v_item_chai    uuid := '22222222-2222-4222-8222-222222222206';
  v_item_croiss  uuid := '22222222-2222-4222-8222-222222222207';
  v_item_muffin  uuid := '22222222-2222-4222-8222-222222222208';

  v_ord_1        uuid := '33333333-3333-4333-8333-333333333301';
  v_ord_2        uuid := '33333333-3333-4333-8333-333333333302';
  v_ord_3        uuid := '33333333-3333-4333-8333-333333333303';
  v_ord_4        uuid := '33333333-3333-4333-8333-333333333304';
  v_ord_5        uuid := '33333333-3333-4333-8333-333333333305';
BEGIN
  -- Seed menu items if none exist yet
  IF NOT EXISTS (SELECT 1 FROM public.menu_items LIMIT 1) THEN
    INSERT INTO public.menu_items (id, name, category, price, image_url, is_available) VALUES
      (v_item_amer,   'Americano',          'Espresso',     3.75, NULL, true),
      (v_item_latte,  'Caffe Latte',        'Espresso',     5.25, NULL, true),
      (v_item_capp,   'Cappuccino',         'Espresso',     4.75, NULL, true),
      (v_item_cold,   'House Cold Brew',    'Cold Drinks',  4.95, NULL, true),
      (v_item_matcha, 'Iced Matcha Latte',  'Tea & Matcha', 5.75, NULL, true),
      (v_item_chai,   'Spiced Chai Latte',  'Tea & Matcha', 5.00, NULL, true),
      (v_item_croiss, 'Butter Croissant',   'Pastry',       4.25, NULL, true),
      (v_item_muffin, 'Chocolate Muffin',   'Pastry',       3.95, NULL, true)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  -- Seed customers if none exist yet
  IF NOT EXISTS (SELECT 1 FROM public.customers LIMIT 1) THEN
    INSERT INTO public.customers (id, full_name, phone, email, notes) VALUES
      (v_cust_maya,   'Maya Lin',     '555-0142', 'maya.lin@example.com',   'Prefers oat milk, extra hot'),
      (v_cust_jordan, 'Jordan Vance', '555-0198', 'jordan.v@example.com',   'Regular morning cold brew'),
      (v_cust_priya,  'Priya Nair',   '555-0211', 'priya.nair@example.com', 'Less ice on matcha drinks'),
      (v_cust_sam,    'Sam Rivera',   '555-0274', 'sam.r@example.com',      'Usually grabs a pastry to go')
    ON CONFLICT (id) DO NOTHING;
  END IF;

  -- Seed sample orders & order items if no orders exist yet
  IF NOT EXISTS (SELECT 1 FROM public.orders LIMIT 1) THEN
    -- Done order earlier today
    INSERT INTO public.orders (id, customer_id, status, total_amount, notes, created_at, updated_at)
    VALUES (
      v_ord_1, v_cust_maya, 'done', 9.50, 'Oat milk for the latte',
      now() - interval '2 hours', now() - interval '1 hour 50 minutes'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.order_items (order_id, menu_item_id, item_name, quantity, unit_price)
    VALUES
      (v_ord_1, v_item_latte,  'Caffe Latte',      1, 5.25),
      (v_ord_1, v_item_croiss, 'Butter Croissant', 1, 4.25);

    -- Done walk-in order today
    INSERT INTO public.orders (id, customer_id, status, total_amount, notes, created_at, updated_at)
    VALUES (
      v_ord_2, NULL, 'done', 7.50, 'For here',
      now() - interval '1 hour', now() - interval '50 minutes'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.order_items (order_id, menu_item_id, item_name, quantity, unit_price)
    VALUES
      (v_ord_2, v_item_amer, 'Americano', 2, 3.75);

    -- Pending order right now
    INSERT INTO public.orders (id, customer_id, status, total_amount, notes, created_at, updated_at)
    VALUES (
      v_ord_3, v_cust_priya, 'pending', 9.70, 'Less ice on matcha',
      now() - interval '12 minutes', now() - interval '12 minutes'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.order_items (order_id, menu_item_id, item_name, quantity, unit_price)
    VALUES
      (v_ord_3, v_item_matcha, 'Iced Matcha Latte', 1, 5.75),
      (v_ord_3, v_item_muffin, 'Chocolate Muffin',  1, 3.95);

    -- Second pending order right now
    INSERT INTO public.orders (id, customer_id, status, total_amount, notes, created_at, updated_at)
    VALUES (
      v_ord_4, v_cust_jordan, 'pending', 9.70, NULL,
      now() - interval '4 minutes', now() - interval '4 minutes'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.order_items (order_id, menu_item_id, item_name, quantity, unit_price)
    VALUES
      (v_ord_4, v_item_cold, 'House Cold Brew', 1, 4.95),
      (v_ord_4, v_item_capp, 'Cappuccino',      1, 4.75);

    -- Completed order from 2 days ago (populates 7-day sales report)
    INSERT INTO public.orders (id, customer_id, status, total_amount, notes, created_at, updated_at)
    VALUES (
      v_ord_5, v_cust_sam, 'done', 14.25, 'Warm up croissant',
      now() - interval '2 days', now() - interval '2 days'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.order_items (order_id, menu_item_id, item_name, quantity, unit_price)
    VALUES
      (v_ord_5, v_item_chai,   'Spiced Chai Latte', 2, 5.00),
      (v_ord_5, v_item_croiss, 'Butter Croissant',  1, 4.25);
  END IF;
END $$;
