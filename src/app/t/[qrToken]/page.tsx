"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { formatMoney, ORDER_STATUS_FLOW } from "@/lib/constants";
import type { MenuAddon, MenuCategory, MenuItem, MenuVariant } from "@/lib/types";
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";

interface CartEntry {
  key: string;
  item: MenuItem;
  variant: MenuVariant | null;
  addons: MenuAddon[];
  quantity: number;
  notes: string;
}

interface SessionOrder {
  id: string;
  order_number: number;
  status: string;
  rejection_reason: string | null;
  total_paise: number;
  payment_method: string;
  payment_status: string;
  created_at: string;
  items: Array<{
    id: string;
    item_name: string;
    variant_name: string | null;
    addons_json: Array<{ name: string; price_paise: number }>;
    quantity: number;
    line_total_paise: number;
    notes: string | null;
  }>;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function CustomerTablePage() {
  const { qrToken } = useParams<{ qrToken: string }>();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hotel, setHotel] = useState<{
    id: string;
    name: string;
    currency: string;
    tax_percent: number;
    service_charge_percent: number;
    online_payment_enabled: boolean;
  } | null>(null);
  const [table, setTable] = useState<{ id: string; name: string } | null>(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [session, setSession] = useState<{ id: string; token: string; status: string } | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<SessionOrder[]>([]);

  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [activeItemModal, setActiveItemModal] = useState<MenuItem | null>(null);
  const [modalVariant, setModalVariant] = useState<MenuVariant | null>(null);
  const [modalAddons, setModalAddons] = useState<MenuAddon[]>([]);
  const [modalNotes, setModalNotes] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [toast, setToast] = useState("");

  const loadMenu = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/menu/${qrToken}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load menu.");
        setLoading(false);
        return;
      }
      setHotel(data.hotel);
      setTable(data.table);
      setSessionOpen(data.sessionOpen);
      setSession(data.session);
      setCategories(data.categories || []);
      setItems(data.items || []);
      setOrders(data.orders || []);
      setError("");
    } catch {
      setError("Network error. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, [qrToken]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  // Live polling for customer's table session orders
  useEffect(() => {
    if (!session?.id) return;
    const poll = setInterval(loadMenu, 5000);
    return () => {
      clearInterval(poll);
    };
  }, [session?.id, loadMenu]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  function openItemSelector(item: MenuItem) {
    if (!item.is_available) return;
    const hasOptions = (item.variants?.length ?? 0) > 0 || (item.addons?.length ?? 0) > 0;
    if (!hasOptions) {
      addToCart(item, null, [], "");
      return;
    }
    setActiveItemModal(item);
    setModalVariant(item.variants?.[0] ?? null);
    setModalAddons([]);
    setModalNotes("");
  }

  function addToCart(
    item: MenuItem,
    variant: MenuVariant | null,
    addons: MenuAddon[],
    notes: string
  ) {
    const addonKey = addons
      .map((a) => a.id)
      .sort()
      .join(",");
    const key = `${item.id}:${variant?.id ?? "base"}:${addonKey}:${notes.trim()}`;

    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { key, item, variant, addons, quantity: 1, notes: notes.trim() }];
    });
    setActiveItemModal(null);
    showToast(`Added ${item.name} to cart`);
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }

  const cartSubtotal = cart.reduce((sum, c) => {
    const addonsSum = c.addons.reduce((s, a) => s + a.price_paise, 0);
    const unit = c.item.base_price_paise + (c.variant?.price_delta_paise ?? 0) + addonsSum;
    return sum + unit * c.quantity;
  }, 0);

  async function placeOrder(paymentMethod: "counter" | "razorpay") {
    if (!session || cart.length === 0) return;
    setPlacingOrder(true);
    try {
      const res = await fetch("/api/public/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken,
          sessionToken: session.token,
          paymentMethod,
          items: cart.map((c) => ({
            itemId: c.item.id,
            variantId: c.variant?.id ?? null,
            addonIds: c.addons.map((a) => a.id),
            quantity: c.quantity,
            notes: c.notes || undefined,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not place order.");
        setPlacingOrder(false);
        return;
      }

      if (paymentMethod === "razorpay" && data.order?.id) {
        await startRazorpayPayment(data.order.id);
      }

      setCart([]);
      setCartOpen(false);
      await loadMenu();
      showToast(`Order #${data.order.order_number} placed!`);
    } catch {
      showToast("Network error placing order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  async function startRazorpayPayment(orderId: string) {
    if (!session) return;
    const res = await fetch("/api/public/payments/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qrToken, sessionToken: session.token, orderId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not start online payment.");
      return;
    }

    if (!window.Razorpay) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve();
        script.onerror = () => reject();
        document.body.appendChild(script);
      });
    }

    const rzp = new window.Razorpay!({
      key: data.keyId,
      amount: data.amountPaise,
      currency: data.currency,
      name: hotel?.name || "Restaurant",
      description: "Table Food Order",
      order_id: data.razorpayOrderId,
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        await fetch("/api/public/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qrToken,
            orderId,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          }),
        });
        await loadMenu();
        showToast("Payment successful!");
      },
    });
    rzp.open();
  }

  async function callStaff(callType: "waiter" | "bill") {
    if (!session) return;
    const res = await fetch("/api/public/waiter-call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qrToken, sessionToken: session.token, callType }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not send request.");
      return;
    }
    showToast(callType === "waiter" ? "Waiter has been notified!" : "Bill requested!");
    loadMenu();
  }

  const filteredItems = items.filter((item) => {
    if (selectedCat !== "all" && item.category_id !== selectedCat) return false;
    if (vegOnly && item.dietary !== "veg" && item.dietary !== "vegan") return false;
    if (search && !item.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-500">
        Loading menu...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm rounded-2xl bg-white p-6 text-center border border-slate-200 shadow-sm">
          <UtensilsCrossed className="h-10 w-10 text-slate-400 mx-auto mb-3" />
          <h1 className="font-semibold text-lg text-slate-900">Menu Unavailable</h1>
          <p className="text-sm text-slate-600 mt-1">{error}</p>
        </div>
      </div>
    );
  }

  if (!sessionOpen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm rounded-2xl bg-white p-6 text-center border border-slate-200 shadow-sm">
          <UtensilsCrossed className="h-10 w-10 text-emerald-600 mx-auto mb-3" />
          <h1 className="font-semibold text-lg text-slate-900">
            {hotel?.name} — {table?.name}
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            This table is not open yet. Please ask your waiter to open your table session so you
            can place an order.
          </p>
          <button
            onClick={loadMenu}
            className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Refresh
          </button>
        </div>
      </div>
    );
  }

  const currency = hotel?.currency || "INR";

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="font-bold text-slate-900 text-base leading-tight">{hotel?.name}</h1>
            <p className="text-xs font-medium text-emerald-700">{table?.name} • Live Table</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => callStaff("waiter")}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-3.5 w-3.5 text-amber-600" />
              Waiter
            </button>
            <button
              onClick={() => callStaff("bill")}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Receipt className="h-3.5 w-3.5 text-emerald-600" />
              Bill
            </button>
          </div>
        </div>

        {/* Search & Veg Filter */}
        <div className="max-w-2xl mx-auto mt-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
              vegOnly
                ? "bg-emerald-50 border-emerald-500 text-emerald-700"
                : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            Veg Only
          </button>
        </div>

        {/* Category Pills */}
        <div className="max-w-2xl mx-auto mt-3 flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCat("all")}
            className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold ${
              selectedCat === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCat(cat.id)}
              className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold ${
                selectedCat === cat.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-6">
        {/* Active Orders Tracker */}
        {orders.length > 0 && (
          <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Your Table Orders</h2>
            {orders.map((ord) => (
              <div key={ord.id} className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Order #{ord.order_number}</span>
                  <span className="uppercase text-emerald-700">{ord.status}</span>
                </div>
                {ord.rejection_reason && (
                  <p className="text-xs text-rose-600 mt-1">Rejected: {ord.rejection_reason}</p>
                )}
                <div className="mt-2 flex items-center gap-1">
                  {ORDER_STATUS_FLOW.map((step, idx) => {
                    const currentIdx = ORDER_STATUS_FLOW.indexOf(ord.status as never);
                    const done = currentIdx >= idx;
                    return (
                      <div
                        key={step}
                        className={`h-1.5 flex-1 rounded-full ${
                          done ? "bg-emerald-600" : "bg-slate-200"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    {ord.items?.map((i) => `${i.quantity}x ${i.item_name}`).join(", ")}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatMoney(ord.total_paise, currency)}
                  </span>
                </div>
                {ord.payment_status !== "paid" &&
                  hotel?.online_payment_enabled &&
                  ord.status !== "rejected" && (
                    <button
                      onClick={() => startRazorpayPayment(ord.id)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Pay Now
                    </button>
                  )}
                {ord.payment_status === "paid" && (
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                  </span>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Menu Items */}
        <section className="space-y-3">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="flex gap-3 rounded-2xl bg-white p-3.5 border border-slate-200 shadow-xs"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block h-3 w-3 rounded-sm border ${
                      item.dietary === "veg" || item.dietary === "vegan"
                        ? "border-emerald-600 bg-emerald-600"
                        : "border-rose-600 bg-rose-600"
                    }`}
                  />
                  <h3 className="font-semibold text-slate-900 text-sm truncate">{item.name}</h3>
                </div>
                {item.description && (
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.description}</p>
                )}
                <p className="text-sm font-bold text-slate-900 mt-2">
                  {formatMoney(item.base_price_paise, currency)}
                </p>
              </div>

              <div className="flex flex-col items-end justify-between shrink-0">
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    loading="lazy"
                    className="h-20 w-20 rounded-xl object-cover bg-slate-100"
                  />
                )}
                <button
                  disabled={!item.is_available}
                  onClick={() => openItemSelector(item)}
                  className={`mt-2 rounded-xl px-4 py-1.5 text-xs font-semibold transition ${
                    item.is_available
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-slate-200 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  {item.is_available ? "Add +" : "Out of Stock"}
                </button>
              </div>
            </div>
          ))}
        </section>
      </main>

      {/* Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-30 max-w-2xl mx-auto">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full flex items-center justify-between rounded-2xl bg-slate-900 px-5 py-3.5 text-white shadow-lg"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-emerald-400" />
              {cart.reduce((s, c) => s + c.quantity, 0)} item(s)
            </span>
            <span className="text-sm font-bold">
              {formatMoney(cartSubtotal, currency)} • View Cart
            </span>
          </button>
        </div>
      )}

      {/* Variants & Add-ons Modal */}
      {activeItemModal && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">{activeItemModal.name}</h3>
              <button onClick={() => setActiveItemModal(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            {activeItemModal.variants && activeItemModal.variants.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-2">Choose Size / Variant</p>
                <div className="space-y-1.5">
                  {activeItemModal.variants.map((v) => (
                    <label
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="variant"
                          checked={modalVariant?.id === v.id}
                          onChange={() => setModalVariant(v)}
                        />
                        {v.name}
                      </span>
                      <span className="text-slate-600">
                        +{formatMoney(v.price_delta_paise, currency)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeItemModal.addons && activeItemModal.addons.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-2">Add-ons</p>
                <div className="space-y-1.5">
                  {activeItemModal.addons.map((a) => {
                    const checked = modalAddons.some((x) => x.id === a.id);
                    return (
                      <label
                        key={a.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setModalAddons((prev) =>
                                checked ? prev.filter((x) => x.id !== a.id) : [...prev, a]
                              )
                            }
                          />
                          {a.name}
                        </span>
                        <span className="text-slate-600">
                          +{formatMoney(a.price_paise, currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kitchen Notes (optional)
              </label>
              <input
                type="text"
                value={modalNotes}
                onChange={(e) => setModalNotes(e.target.value)}
                placeholder="e.g. Less spicy, no onions"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <button
              onClick={() => addToCart(activeItemModal, modalVariant, modalAddons, modalNotes)}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white"
            >
              Add to Cart
            </button>
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Your Cart ({table?.name})</h3>
              <button onClick={() => setCartOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              {cart.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{c.item.name}</p>
                    {c.variant && <p className="text-xs text-slate-500">{c.variant.name}</p>}
                    {c.addons.length > 0 && (
                      <p className="text-xs text-slate-500">
                        + {c.addons.map((a) => a.name).join(", ")}
                      </p>
                    )}
                    {c.notes && <p className="text-xs text-amber-700">Note: {c.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateQty(c.key, -1)}
                      className="rounded-lg border border-slate-200 p-1"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-sm font-semibold w-5 text-center">{c.quantity}</span>
                    <button
                      onClick={() => updateQty(c.key, 1)}
                      className="rounded-lg border border-slate-200 p-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-semibold">{formatMoney(cartSubtotal, currency)}</span>
              </div>
              <p className="text-xs text-slate-500">
                Taxes ({hotel?.tax_percent}%) & service charge calculated on placement.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                disabled={placingOrder}
                onClick={() => placeOrder("counter")}
                className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {placingOrder ? "Placing Order..." : "Place Order (Pay at Counter)"}
              </button>
              {hotel?.online_payment_enabled && (
                <button
                  disabled={placingOrder}
                  onClick={() => placeOrder("razorpay")}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Place & Pay Online
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full bg-slate-900 text-white px-4 py-2 text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
