export type UserRole = "super_admin" | "hotel_manager" | "kitchen_staff";
export type HotelStatus = "pending" | "active" | "suspended";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "expired" | "cancelled";
export type OrderStatus =
  | "received"
  | "accepted"
  | "preparing"
  | "ready"
  | "served"
  | "rejected"
  | "cancelled";
export type PaymentMethod = "counter" | "razorpay";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type DietaryType = "veg" | "non_veg" | "vegan" | "egg";

export interface StaffProfile {
  id: string;
  user_id: string;
  hotel_id: string | null;
  role: UserRole;
  full_name: string;
  email: string;
  is_active: boolean;
}

export interface Hotel {
  id: string;
  name: string;
  slug: string;
  status: HotelStatus;
  email: string;
  phone: string | null;
  address: string | null;
  logo_url: string | null;
  currency: string;
  tax_percent: number;
  service_charge_percent: number;
  online_payment_enabled: boolean;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price_monthly_paise: number;
  price_yearly_paise: number;
  max_tables: number;
  max_staff: number;
  trial_days: number;
  is_active: boolean;
}

export interface HotelSubscription {
  id: string;
  hotel_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  billing_cycle: "monthly" | "yearly";
  trial_ends_at: string | null;
  current_period_start: string;
  current_period_end: string;
  plan?: SubscriptionPlan;
}

export interface DiningTable {
  id: string;
  hotel_id: string;
  name: string;
  qr_token: string;
  is_active: boolean;
  created_at: string;
}

export interface TableSession {
  id: string;
  hotel_id: string;
  table_id: string;
  session_token: string;
  status: "open" | "bill_requested" | "closed";
  opened_at: string;
  closed_at: string | null;
}

export interface MenuCategory {
  id: string;
  hotel_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface MenuVariant {
  id: string;
  hotel_id: string;
  item_id: string;
  name: string;
  price_delta_paise: number;
  is_available: boolean;
}

export interface MenuAddon {
  id: string;
  hotel_id: string;
  item_id: string;
  name: string;
  price_paise: number;
  is_available: boolean;
}

export interface MenuItem {
  id: string;
  hotel_id: string;
  category_id: string;
  name: string;
  description: string | null;
  base_price_paise: number;
  dietary: DietaryType;
  image_url: string | null;
  is_available: boolean;
  sort_order: number;
  variants?: MenuVariant[];
  addons?: MenuAddon[];
}

export interface OrderItem {
  id: string;
  hotel_id: string;
  order_id: string;
  menu_item_id: string;
  item_name: string;
  variant_name: string | null;
  addons_json: Array<{ id: string; name: string; price_paise: number }>;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
  notes: string | null;
}

export interface Order {
  id: string;
  hotel_id: string;
  table_id: string;
  session_id: string;
  order_number: number;
  status: OrderStatus;
  rejection_reason: string | null;
  subtotal_paise: number;
  tax_paise: number;
  service_charge_paise: number;
  total_paise: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  customer_notes: string | null;
  created_at: string;
  updated_at: string;
  table?: { name: string };
  items?: OrderItem[];
}
