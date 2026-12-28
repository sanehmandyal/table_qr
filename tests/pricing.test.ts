import { describe, it, expect } from "vitest";
import { calculateOrderTotals } from "@/lib/orders/pricing";

describe("Server-Side Order Pricing Integrity", () => {
  it("computes subtotal, tax, service charge, and total accurately in paise", () => {
    const result = calculateOrderTotals(
      [
        {
          itemId: "item-1",
          itemName: "Paneer Tikka",
          basePricePaise: 25000, // ₹250
          variantName: "Full",
          variantDeltaPaise: 5000, // +₹50
          addons: [{ id: "a1", name: "Extra Mint Chutney", pricePaise: 2000 }], // +₹20
          quantity: 2,
          notes: "Less spicy",
        },
      ],
      5, // 5% GST
      10 // 10% service charge
    );

    // Unit price = 25000 + 5000 + 2000 = 32000; x2 = 64000
    expect(result.subtotalPaise).toBe(64000);
    expect(result.taxPaise).toBe(3200);
    expect(result.serviceChargePaise).toBe(6400);
    expect(result.totalPaise).toBe(73600);
  });
});
