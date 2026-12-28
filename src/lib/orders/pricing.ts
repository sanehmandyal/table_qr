export interface PricedAddon {
  id: string;
  name: string;
  pricePaise: number;
}

export interface PricedLineInput {
  itemId: string;
  itemName: string;
  basePricePaise: number;
  variantName: string | null;
  variantDeltaPaise: number;
  addons: PricedAddon[];
  quantity: number;
  notes: string | null;
}

export interface ComputedOrderLine {
  menu_item_id: string;
  item_name: string;
  variant_name: string | null;
  addons_json: Array<{ id: string; name: string; price_paise: number }>;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
  notes: string | null;
}

export interface ComputedOrderTotals {
  lines: ComputedOrderLine[];
  subtotalPaise: number;
  taxPaise: number;
  serviceChargePaise: number;
  totalPaise: number;
}

/**
 * Computes authoritative order totals in integer paise on the server.
 * Never trusts any price or total sent by the browser.
 */
export function calculateOrderTotals(
  inputs: PricedLineInput[],
  taxPercent: number,
  serviceChargePercent: number
): ComputedOrderTotals {
  let subtotalPaise = 0;

  const lines: ComputedOrderLine[] = inputs.map((input) => {
    const addonsTotal = input.addons.reduce((sum, a) => sum + Math.max(0, a.pricePaise), 0);
    const unitPricePaise = Math.max(0, input.basePricePaise + input.variantDeltaPaise + addonsTotal);
    const lineTotalPaise = unitPricePaise * input.quantity;
    subtotalPaise += lineTotalPaise;

    return {
      menu_item_id: input.itemId,
      item_name: input.itemName,
      variant_name: input.variantName,
      addons_json: input.addons.map((a) => ({
        id: a.id,
        name: a.name,
        price_paise: a.pricePaise,
      })),
      unit_price_paise: unitPricePaise,
      quantity: input.quantity,
      line_total_paise: lineTotalPaise,
      notes: input.notes,
    };
  });

  const taxPaise = Math.round((subtotalPaise * Math.max(0, taxPercent)) / 100);
  const serviceChargePaise = Math.round((subtotalPaise * Math.max(0, serviceChargePercent)) / 100);
  const totalPaise = subtotalPaise + taxPaise + serviceChargePaise;

  return {
    lines,
    subtotalPaise,
    taxPaise,
    serviceChargePaise,
    totalPaise,
  };
}
