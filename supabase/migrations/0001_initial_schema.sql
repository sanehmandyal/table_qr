-- 0001_initial_schema.sql
-- Multi-Tenant QR Table Ordering SaaS Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enums
CREATE TYPE user_role AS ENUM ('super_admin', 'hotel_manager', 'kitchen_staff');
CREATE TYPE hotel_status AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE subscription_status AS ENUM ('trialing', 'active', 'past_due', 'expired', 'cancelled');
CREATE TYPE order_status AS ENUM ('received', 'accepted', 'preparing', 'ready', 'served', 'rejected', 'cancelled');
CREATE TYPE payment_method AS ENUM ('counter', 'razorpay');
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded');
CREATE TYPE dietary_type AS ENUM ('veg', 'non_veg', 'vegan', 'egg');

-- 1. Subscription Plans (managed by Super Admin)
CREATE TABLE subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  description text,
  price_monthly_paise integer NOT NULL CHECK (price_monthly_paise >= 0),
  price_yearly_paise integer NOT NULL CHECK (price_yearly_paise >= 0),
  max_tables integer NOT NULL CHECK (max_tables > 0),
  max_staff integer NOT NULL CHECK (max_staff > 0),
  trial_days integer NOT NULL DEFAULT 14,
  razorpay_monthly_plan_id text,
  razorpay_yearly_plan_id text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Hotels (Tenants)
CREATE TABLE hotels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  status hotel_status NOT NULL DEFAULT 'pending',
  email text NOT NULL,
  phone text,
  address text,
  logo_url text,
  currency text NOT NULL DEFAULT 'INR',
  tax_percent numeric(5,2) NOT NULL DEFAULT 5.00 CHECK (tax_percent >= 0 AND tax_percent <= 100),
  service_charge_percent numeric(5,2) NOT NULL DEFAULT 0.00 CHECK (service_charge_percent >= 0 AND service_charge_percent <= 100),
  online_payment_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Staff & Role Mapping
CREATE TABLE hotel_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hotel_id uuid REFERENCES hotels(id) ON DELETE CASCADE,
  role user_role NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_hotel_check CHECK (
    (role = 'super_admin' AND hotel_id IS NULL) OR
    (role IN ('hotel_manager', 'kitchen_staff') AND hotel_id IS NOT NULL)
  )
);

-- 4. Hotel Subscriptions
CREATE TABLE hotel_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid UNIQUE NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES subscription_plans(id),
  status subscription_status NOT NULL DEFAULT 'trialing',
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  trial_ends_at timestamptz,
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL,
  razorpay_subscription_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Encrypted Hotel Payment Credentials (Customer -> Hotel Razorpay)
CREATE TABLE hotel_payment_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid UNIQUE NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  razorpay_key_id text NOT NULL,
  razorpay_key_secret_enc text NOT NULL,
  razorpay_webhook_secret_enc text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Restaurant Tables
CREATE TABLE dining_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  name text NOT NULL,
  qr_token text UNIQUE NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hotel_id, name)
);

-- 7. Table Sessions (blocks photographed-QR fake orders)
CREATE TABLE table_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES dining_tables(id) ON DELETE CASCADE,
  session_token text UNIQUE NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'bill_requested', 'closed')),
  opened_by uuid REFERENCES auth.users(id),
  closed_by uuid REFERENCES auth.users(id),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE UNIQUE INDEX idx_one_open_session_per_table
  ON table_sessions (table_id)
  WHERE status IN ('open', 'bill_requested');

-- 8. Menu Categories
CREATE TABLE menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Menu Items
CREATE TABLE menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  base_price_paise integer NOT NULL CHECK (base_price_paise >= 0),
  dietary dietary_type NOT NULL DEFAULT 'veg',
  image_url text,
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Item Variants
CREATE TABLE menu_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_delta_paise integer NOT NULL DEFAULT 0,
  is_available boolean NOT NULL DEFAULT true
);

-- 11. Item Add-ons
CREATE TABLE menu_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_paise integer NOT NULL CHECK (price_paise >= 0),
  is_available boolean NOT NULL DEFAULT true
);

-- 12. Orders
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES dining_tables(id),
  session_id uuid NOT NULL REFERENCES table_sessions(id),
  order_number integer NOT NULL DEFAULT 0,
  status order_status NOT NULL DEFAULT 'received',
  rejection_reason text,
  subtotal_paise integer NOT NULL CHECK (subtotal_paise >= 0),
  tax_paise integer NOT NULL CHECK (tax_paise >= 0),
  service_charge_paise integer NOT NULL DEFAULT 0,
  total_paise integer NOT NULL CHECK (total_paise >= 0),
  payment_method payment_method NOT NULL DEFAULT 'counter',
  payment_status payment_status NOT NULL DEFAULT 'pending',
  customer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hotel_id, order_number)
);

-- 13. Order Items
CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES menu_items(id),
  item_name text NOT NULL,
  variant_name text,
  addons_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  unit_price_paise integer NOT NULL CHECK (unit_price_paise >= 0),
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  line_total_paise integer NOT NULL CHECK (line_total_paise >= 0),
  notes text
);

-- 14. Waiter / Bill Requests
CREATE TABLE waiter_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES dining_tables(id),
  session_id uuid NOT NULL REFERENCES table_sessions(id),
  call_type text NOT NULL CHECK (call_type IN ('waiter', 'bill')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 15. Payments Ledger
CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  payment_kind text NOT NULL CHECK (payment_kind IN ('food_order', 'subscription')),
  razorpay_order_id text,
  razorpay_payment_id text UNIQUE,
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status payment_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 16. Webhook Idempotency Table
CREATE TABLE webhook_events (
  id text PRIMARY KEY,
  source text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- 17. Immutable Audit Log
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id uuid REFERENCES hotels(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 18. Landing Page Contact / Demo Inquiries
CREATE TABLE contact_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  hotel_name text,
  phone text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Performance Indexes
CREATE INDEX idx_hotel_staff_hotel ON hotel_staff(hotel_id);
CREATE INDEX idx_dining_tables_hotel ON dining_tables(hotel_id);
CREATE INDEX idx_table_sessions_hotel ON table_sessions(hotel_id, status);
CREATE INDEX idx_menu_categories_hotel ON menu_categories(hotel_id, sort_order);
CREATE INDEX idx_menu_items_hotel_cat ON menu_items(hotel_id, category_id, sort_order);
CREATE INDEX idx_orders_hotel_status_created ON orders(hotel_id, status, created_at DESC);
CREATE INDEX idx_orders_session ON orders(session_id, created_at ASC);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_waiter_calls_hotel_status ON waiter_calls(hotel_id, status, created_at DESC);
CREATE INDEX idx_payments_hotel_kind ON payments(hotel_id, payment_kind, created_at DESC);
CREATE INDEX idx_audit_logs_hotel_created ON audit_logs(hotel_id, created_at DESC);

-- Sequential Order Number per Hotel Trigger
CREATE OR REPLACE FUNCTION public.assign_hotel_order_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  next_num integer;
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = 0 THEN
    -- Advisory lock scoped to hotel_id to prevent race conditions
    PERFORM pg_advisory_xact_lock(hashtext(NEW.hotel_id::text));
    SELECT COALESCE(MAX(order_number), 0) + 1 INTO next_num
    FROM orders
    WHERE hotel_id = NEW.hotel_id;
    NEW.order_number := next_num;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_assign_order_number
  BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION public.assign_hotel_order_number();

-- Updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_hotels_updated_at BEFORE UPDATE ON hotels FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_subs_updated_at BEFORE UPDATE ON hotel_subscriptions FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_menu_items_updated_at BEFORE UPDATE ON menu_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Enable Realtime for orders and waiter_calls
ALTER PUBLICATION supabase_realtime ADD TABLE orders;
ALTER PUBLICATION supabase_realtime ADD TABLE waiter_calls;
ALTER PUBLICATION supabase_realtime ADD TABLE table_sessions;

-- Seed Default Subscription Plans
INSERT INTO subscription_plans (name, slug, description, price_monthly_paise, price_yearly_paise, max_tables, max_staff, trial_days)
VALUES
  ('Starter', 'starter', 'For cafes and small eateries getting started with QR ordering.', 99900, 999000, 15, 5, 14),
  ('Growth', 'growth', 'For busy restaurants with multiple dining areas and kitchen displays.', 249900, 2499000, 50, 15, 14),
  ('Enterprise', 'enterprise', 'For large hotels and multi-floor dining venues.', 599900, 5999000, 200, 50, 14)
ON CONFLICT (slug) DO NOTHING;
