import { cookies } from "next/headers";
import { getCollection } from "@/lib/db/mongo";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/jwt";
import type { StaffProfile, UserRole } from "@/lib/types";

export interface AuthContext {
  userId: string;
  email: string;
  staff: StaffProfile;
  aal: "aal1" | "aal2";
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/**
 * Loads the authenticated user from the signed HTTP-only cookie and verifies their active hotel_staff record.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session) return null;

  const staffCol = await getCollection<StaffProfile>("hotel_staff");
  const staff = await staffCol.findOne({ id: session.userId, is_active: true });
  if (!staff) return null;

  return {
    userId: staff.id,
    email: staff.email,
    staff,
    aal: session.aal,
  };
}

/**
 * Enforces authentication and role membership on the server.
 * For super_admin, requires 2FA (aal2) unless allowAal1ForSetup is true.
 */
export async function requireRole(
  allowedRoles: UserRole[],
  options?: { allowAal1ForSetup?: boolean }
): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new AuthError("Authentication required", 401);
  }

  if (!allowedRoles.includes(ctx.staff.role)) {
    throw new AuthError("Forbidden: insufficient role permissions", 403);
  }

  if (ctx.staff.role === "super_admin" && !options?.allowAal1ForSetup) {
    if (ctx.aal !== "aal2") {
      throw new AuthError("Super Admin requires 2FA verification (AAL2)", 403);
    }
  }

  return ctx;
}

/**
 * Verifies that a hotel is active and has an active/trialing subscription.
 * When expired, allows read-only access to reports/history, while blocking new writes/orders.
 */
export async function assertHotelOperational(
  hotelId: string,
  mode: "read" | "write" = "write"
): Promise<{ ok: true; subscriptionStatus: string; maxTables: number; maxStaff: number }> {
  const hotelsCol = await getCollection<{ id: string; status: string }>("hotels");
  const hotel = await hotelsCol.findOne({ id: hotelId });

  if (!hotel) {
    throw new AuthError("Hotel not found", 404);
  }
  if (hotel.status === "suspended") {
    throw new AuthError("Hotel account is suspended. Contact support.", 403);
  }
  if (hotel.status === "pending" && mode === "write") {
    throw new AuthError("Hotel account is pending approval.", 403);
  }

  const subsCol = await getCollection<{
    hotel_id: string;
    plan_id: string;
    status: string;
    trial_ends_at: string | null;
    current_period_end: string;
  }>("hotel_subscriptions");
  const sub = await subsCol.findOne({ hotel_id: hotelId });

  if (!sub) {
    if (mode === "read") {
      return { ok: true, subscriptionStatus: "expired", maxTables: 0, maxStaff: 0 };
    }
    throw new AuthError("No active subscription found.", 403);
  }

  const now = Date.now();
  const periodEnd = new Date(sub.current_period_end).getTime();
  const isExpired =
    sub.status === "expired" ||
    sub.status === "cancelled" ||
    (sub.status === "trialing" && sub.trial_ends_at && new Date(sub.trial_ends_at).getTime() < now) ||
    (sub.status === "active" && periodEnd < now);

  if (isExpired && mode === "write") {
    throw new AuthError("Subscription expired. Account is in read-only mode until renewed.", 402);
  }

  const plansCol = await getCollection<{ id: string; max_tables: number; max_staff: number }>(
    "subscription_plans"
  );
  const plan = await plansCol.findOne({ id: sub.plan_id });

  return {
    ok: true,
    subscriptionStatus: isExpired ? "expired" : sub.status,
    maxTables: plan?.max_tables ?? 15,
    maxStaff: plan?.max_staff ?? 5,
  };
}
