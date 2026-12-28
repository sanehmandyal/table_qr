-- 0002_rls_policies.sql
-- Strict Multi-Tenant Row Level Security Policies

-- Helper Functions (SECURITY DEFINER with fixed search_path)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM hotel_staff WHERE user_id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_hotel_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT hotel_id FROM hotel_staff WHERE user_id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM hotel_staff
    WHERE user_id = auth.uid()
      AND role = 'super_admin'
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin_aal2()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_super_admin() AND (auth.jwt() ->> 'aal') = 'aal2';
$$;

-- Enable RLS on ALL tables
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotels ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel_payment_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE dining_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE table_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE waiter_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_inquiries ENABLE ROW LEVEL SECURITY;

-- 1. subscription_plans: readable by everyone (pricing page), writable only by super_admin_aal2
CREATE POLICY "plans_select_all" ON subscription_plans FOR SELECT USING (is_active = true OR public.is_super_admin_aal2());
CREATE POLICY "plans_admin_all" ON subscription_plans FOR ALL USING (public.is_super_admin_aal2()) WITH CHECK (public.is_super_admin_aal2());

-- 2. hotels
CREATE POLICY "hotels_select_own_or_admin" ON hotels FOR SELECT
  USING (id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "hotels_update_manager" ON hotels FOR UPDATE
  USING (id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');
CREATE POLICY "hotels_admin_all" ON hotels FOR ALL
  USING (public.is_super_admin_aal2()) WITH CHECK (public.is_super_admin_aal2());

-- 3. hotel_staff
CREATE POLICY "staff_select_own_or_hotel" ON hotel_staff FOR SELECT
  USING (user_id = auth.uid() OR hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "staff_insert_manager" ON hotel_staff FOR INSERT
  WITH CHECK (
    (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager' AND role IN ('hotel_manager', 'kitchen_staff'))
    OR public.is_super_admin_aal2()
  );
CREATE POLICY "staff_update_manager" ON hotel_staff FOR UPDATE
  USING (
    (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager' AND role IN ('hotel_manager', 'kitchen_staff'))
    OR public.is_super_admin_aal2()
  )
  WITH CHECK (
    (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager' AND role IN ('hotel_manager', 'kitchen_staff'))
    OR public.is_super_admin_aal2()
  );
CREATE POLICY "staff_delete_manager" ON hotel_staff FOR DELETE
  USING (
    (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager' AND user_id <> auth.uid())
    OR public.is_super_admin_aal2()
  );

-- 4. hotel_subscriptions
CREATE POLICY "subs_select_own_or_admin" ON hotel_subscriptions FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "subs_admin_all" ON hotel_subscriptions FOR ALL
  USING (public.is_super_admin_aal2()) WITH CHECK (public.is_super_admin_aal2());

-- 5. hotel_payment_configs (Only service_role on server touches encrypted secrets)
-- No direct client SELECT/INSERT/UPDATE/DELETE policies so encrypted secrets never leave the server.
CREATE POLICY "payment_configs_admin_none" ON hotel_payment_configs FOR ALL USING (false) WITH CHECK (false);

-- 6. dining_tables
CREATE POLICY "tables_select_own" ON dining_tables FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "tables_write_manager" ON dining_tables FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');

-- 7. table_sessions
CREATE POLICY "sessions_select_own" ON table_sessions FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "sessions_write_staff" ON table_sessions FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() IN ('hotel_manager', 'kitchen_staff'))
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() IN ('hotel_manager', 'kitchen_staff'));

-- 8. menu_categories
CREATE POLICY "categories_select_own" ON menu_categories FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "categories_write_manager" ON menu_categories FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');

-- 9. menu_items
CREATE POLICY "items_select_own" ON menu_items FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "items_write_manager" ON menu_items FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');

-- 10. menu_variants
CREATE POLICY "variants_select_own" ON menu_variants FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "variants_write_manager" ON menu_variants FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');

-- 11. menu_addons
CREATE POLICY "addons_select_own" ON menu_addons FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "addons_write_manager" ON menu_addons FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');

-- 12. orders
CREATE POLICY "orders_select_own" ON orders FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "orders_update_staff" ON orders FOR UPDATE
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() IN ('hotel_manager', 'kitchen_staff'))
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() IN ('hotel_manager', 'kitchen_staff'));

-- 13. order_items
CREATE POLICY "order_items_select_own" ON order_items FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "order_items_write_manager" ON order_items FOR ALL
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager');

-- 14. waiter_calls
CREATE POLICY "waiter_calls_select_own" ON waiter_calls FOR SELECT
  USING (hotel_id = public.current_user_hotel_id() OR public.is_super_admin_aal2());
CREATE POLICY "waiter_calls_update_staff" ON waiter_calls FOR UPDATE
  USING (hotel_id = public.current_user_hotel_id() AND public.current_user_role() IN ('hotel_manager', 'kitchen_staff'))
  WITH CHECK (hotel_id = public.current_user_hotel_id() AND public.current_user_role() IN ('hotel_manager', 'kitchen_staff'));

-- 15. payments
CREATE POLICY "payments_select_own_or_admin" ON payments FOR SELECT
  USING (
    (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
    OR public.is_super_admin_aal2()
  );

-- 16. webhook_events (server-only)
CREATE POLICY "webhook_events_none" ON webhook_events FOR ALL USING (false) WITH CHECK (false);

-- 17. audit_logs (immutable: read own hotel for manager, all for super_admin_aal2; no client update/delete)
CREATE POLICY "audit_select_own_or_admin" ON audit_logs FOR SELECT
  USING (
    (hotel_id = public.current_user_hotel_id() AND public.current_user_role() = 'hotel_manager')
    OR public.is_super_admin_aal2()
  );

-- 18. contact_inquiries (super_admin_aal2 read; inserts via server API with rate limiting)
CREATE POLICY "inquiries_admin_select" ON contact_inquiries FOR SELECT
  USING (public.is_super_admin_aal2());
