import { describe, it, expect, vi, beforeEach } from "vitest";

const HOTEL_A_ID = "11111111-1111-1111-1111-111111111111";
const HOTEL_B_ID = "22222222-2222-2222-2222-222222222222";
const HOTEL_B_ITEM_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

const recordedQueries: Array<Record<string, unknown>> = [];

vi.mock("@/lib/auth/session", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/session")>("@/lib/auth/session");
  return {
    ...actual,
    requireRole: vi.fn(async (allowed: string[]) => {
      if (allowed.includes("super_admin") && allowed.length === 1) {
        throw new actual.AuthError("Super Admin requires 2FA verification (AAL2)", 403);
      }
      return {
        userId: "user-hotel-a",
        email: "manager@hotela.com",
        aal: "aal1",
        staff: {
          id: "staff-a",
          user_id: "user-hotel-a",
          hotel_id: HOTEL_A_ID,
          role: "hotel_manager",
          full_name: "Manager A",
          email: "manager@hotela.com",
          is_active: true,
        },
      };
    }),
    assertHotelOperational: vi.fn(async () => ({
      ok: true,
      subscriptionStatus: "active",
      maxTables: 50,
      maxStaff: 15,
    })),
  };
});

vi.mock("@/lib/db/mongo", () => ({
  getCollection: vi.fn(async () => ({
    findOneAndUpdate: async (filter: Record<string, unknown>) => {
      recordedQueries.push(filter);
      return null; // Hotel B's item is never returned when scoped to hotel_id = HOTEL_A_ID
    },
  })),
}));

import { PATCH as patchMenuItem } from "@/app/api/manager/menu/items/[id]/route";
import { GET as getAdminHotels } from "@/app/api/admin/hotels/route";

describe("Multi-Tenant Isolation & Role Enforcement", () => {
  beforeEach(() => {
    recordedQueries.length = 0;
  });

  it("blocks Hotel A manager from updating Hotel B's menu item", async () => {
    const req = new Request(`http://localhost:3000/api/manager/menu/items/${HOTEL_B_ITEM_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ is_available: false }),
    });

    const res = await patchMenuItem(req, { params: Promise.resolve({ id: HOTEL_B_ITEM_ID }) });
    expect(res.status).toBe(404);
    expect(recordedQueries[0]).toEqual({ id: HOTEL_B_ITEM_ID, hotel_id: HOTEL_A_ID });
    expect(recordedQueries[0].hotel_id).not.toBe(HOTEL_B_ID);
  });

  it("blocks Super Admin endpoint without AAL2 2FA", async () => {
    const res = await getAdminHotels();
    expect(res.status).toBe(403);
  });
});
