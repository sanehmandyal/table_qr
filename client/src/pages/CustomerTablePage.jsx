import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { apiFetch, formatMoney, ORDER_STATUS_FLOW } from "../lib/api";
import { createCustomerSocket } from "../lib/socket";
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

export function CustomerTablePage() {
  const { qrToken } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hotel, setHotel] = useState(null);
  const [table, setTable] = useState(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [session, setSession] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);

  const [selectedCat, setSelectedCat] = useState("all");
  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [activeItemModal, setActiveItemModal] = useState(null);
  const [modalVariant, setModalVariant] = useState(null);
  const [modalAddons, setModalAddons] = useState([]);
  const [modalNotes, setModalNotes] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [toast, setToast] = useState("");

  const loadMenu = useCallback(async () => {
    const { ok, data } = await apiFetch(`/api/public/menu/${qrToken}`);
    if (!ok) {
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
    setLoading(false);
  }, [qrToken]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    if (!session?.token) return;
    const socket = createCustomerSocket(qrToken, session.token);
    socket.on("order:updated", loadMenu);
    socket.on("session:closed", loadMenu);
    return () => socket.disconnect();
  }, [qrToken, session?.token, loadMenu]);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  function openItemSelector(item) {
    if (!item.isAvailable) return;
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

  function addToCart(item, variant, addons, notes) {
    const addonKey = addons.map((a) => a.id).sort().join(",");
    const key = `${item.id}:${variant?.id ?? "base"}:${addonKey}:${notes.trim()}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { key, item, variant, addons, quantity: 1, notes: notes.trim() }];
    });
    setActiveItemModal(null);
    showToast(`Added ${item.name} to cart`);
  }

  function updateQty(key, delta) {
    setCart((prev) =>
      prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c)).filter((c) => c.quantity > 0)
    );
  }

  const cartSubtotal = cart.reduce((sum, c) => {
    const addonsSum = c.addons.reduce((s, a) => s + a.pricePaise, 0);
    const unit = c.item.basePricePaise + (c.variant?.priceDeltaPaise ?? 0) + addonsSum;
    return sum + unit * c.quantity;
  }, 0);

  async function placeOrder(paymentMethod) {
    if (!session || cart.length === 0) return;
    setPlacingOrder(true);
    const { ok, data } = await apiFetch("/api/public/orders", {
      method: "POST",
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

    if (!ok) {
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
    showToast(`Order #${data.order.orderNumber} placed!`);
    setPlacingOrder(false);
  }

  async function startRazorpayPayment(orderId) {
    if (!session) return;
    const { ok, data } = await apiFetch("/api/public/payments/create-order", {
      method: "POST",
      body: JSON.stringify({ qrToken, sessionToken: session.token, orderId }),
    });
    if (!ok) {
      showToast(data.error || "Could not start online payment.");
      return;
    }

    if (!window.Razorpay) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://checkout.razorpay.com/v1/checkout.js";
        s.onload = resolve;
        s.onerror = reject;
        document.body.appendChild(s);
      });
    }

    const rzp = new window.Razorpay({
      key: data.keyId,
      amount: data.amountPaise,
      currency: data.currency,
      name: hotel?.name || "Restaurant",
      description: "Table Food Order",
      order_id: data.razorpayOrderId,
      handler: async (response) => {
        await apiFetch("/api/public/payments/verify", {
          method: "POST",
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

  async function callStaff(callType) {
    if (!session) return;
    const { ok, data } = await apiFetch("/api/public/waiter-call", {
      method: "POST",
      body: JSON.stringify({ qrToken, sessionToken: session.token, callType }),
    });
    if (!ok) {
      showToast(data.error || "Could not send request.");
      return;
    }
    showToast(callType === "waiter" ? "Waiter has been notified!" : "Bill requested!");
    loadMenu();
  }

  const filteredItems = items.filter((item) => {
    if (selectedCat !== "all" && String(item.categoryId) !== selectedCat) return false;
    if (vegOnly && item.dietary !== "veg" && item.dietary !== "vegan") return false;
    if (search && !item.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center p-6">Loading menu...</div>;
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-sm rounded-2xl bg-white p-6 text-center border border-[#171412]/15">
          <UtensilsCrossed className="h-10 w-10 text-[#B08D57] mx-auto mb-3" />
          <h1 className="font-semibold text-lg">Menu Unavailable</h1>
          <p className="text-sm text-[#171412]/70 mt-1">{error}</p>
        </div>
      </div>
    );
  }

  if (!sessionOpen) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-sm rounded-2xl bg-white p-6 text-center border border-[#171412]/15">
          <UtensilsCrossed className="h-10 w-10 text-[#C8432B] mx-auto mb-3" />
          <h1 className="font-semibold text-lg">
            {hotel?.name} — {table?.name}
          </h1>
          <p className="text-sm text-[#171412]/70 mt-2">
            This table is not open yet. Ask your waiter to open your table session so you can order.
          </p>
          <button
            onClick={loadMenu}
            className="mt-4 rounded-lg bg-[#C8432B] px-4 py-2 text-sm font-semibold text-white"
          >
            Refresh
          </button>
        </div>
      </div>
    );
  }

  const currency = hotel?.currency || "INR";

  return (
    <div className="min-h-screen bg-[#F6F1E7] pb-28">
      <header className="sticky top-0 z-20 bg-white border-b border-[#171412]/15 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="font-editorial font-bold text-lg leading-tight">{hotel?.name}</h1>
            <p className="text-xs font-medium text-[#C8432B]">{table?.name} • Live Table</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => callStaff("waiter")}
              className="inline-flex items-center gap-1 rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs font-medium"
            >
              <Bell className="h-3.5 w-3.5 text-[#B08D57]" /> Waiter
            </button>
            <button
              onClick={() => callStaff("bill")}
              className="inline-flex items-center gap-1 rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs font-medium"
            >
              <Receipt className="h-3.5 w-3.5 text-[#C8432B]" /> Bill
            </button>
          </div>
        </div>

        <div className="max-w-2xl mx-auto mt-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#171412]/40 absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              className="w-full rounded-lg border border-[#171412]/20 bg-[#F6F1E7]/50 pl-9 pr-3 py-1.5 text-sm"
            />
          </div>
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
              vegOnly ? "bg-emerald-50 border-emerald-600 text-emerald-700" : "border-[#171412]/20"
            }`}
          >
            Veg Only
          </button>
        </div>

        <div className="max-w-2xl mx-auto mt-3 flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCat("all")}
            className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold ${
              selectedCat === "all" ? "bg-[#171412] text-[#F6F1E7]" : "bg-[#EFE8DA]"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCat(cat.id)}
              className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold ${
                selectedCat === cat.id ? "bg-[#171412] text-[#F6F1E7]" : "bg-[#EFE8DA]"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-6">
        {orders.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#171412]/15 p-4 space-y-3">
            <h2 className="text-sm font-bold">Your Table Orders</h2>
            {orders.map((ord) => (
              <div key={ord.id} className="rounded-xl bg-[#F6F1E7] p-3 border border-[#171412]/10">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="font-mono-num">Order #{ord.orderNumber}</span>
                  <span className="uppercase text-[#C8432B]">{ord.status}</span>
                </div>
                {ord.rejectionReason && (
                  <p className="text-xs text-[#C8432B] mt-1">Rejected: {ord.rejectionReason}</p>
                )}
                <div className="mt-2 flex items-center gap-1">
                  {ORDER_STATUS_FLOW.map((step, idx) => {
                    const currentIdx = ORDER_STATUS_FLOW.indexOf(ord.status);
                    return (
                      <div
                        key={step}
                        className={`h-1.5 flex-1 rounded-full ${
                          currentIdx >= idx ? "bg-[#C8432B]" : "bg-[#171412]/15"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-[#171412]/70">
                  <span>{ord.items?.map((i) => `${i.quantity}x ${i.itemName}`).join(", ")}</span>
                  <span className="font-mono-num font-semibold text-[#171412]">
                    {formatMoney(ord.totalPaise, currency)}
                  </span>
                </div>
                {ord.paymentStatus !== "paid" && hotel?.onlinePaymentEnabled && ord.status !== "rejected" && (
                  <button
                    onClick={() => startRazorpayPayment(ord.id)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#C8432B] px-3 py-1 text-xs font-semibold text-white"
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Pay Now
                  </button>
                )}
                {ord.paymentStatus === "paid" && (
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                  </span>
                )}
              </div>
            ))}
          </section>
        )}

        <section className="space-y-3">
          {filteredItems.map((item) => (
            <div key={item.id} className="flex gap-3 rounded-2xl bg-white p-3.5 border border-[#171412]/15">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block h-3 w-3 rounded-sm border ${
                      item.dietary === "veg" || item.dietary === "vegan"
                        ? "border-emerald-600 bg-emerald-600"
                        : "border-[#C8432B] bg-[#C8432B]"
                    }`}
                  />
                  <h3 className="font-semibold text-sm truncate">{item.name}</h3>
                </div>
                {item.description && (
                  <p className="text-xs text-[#171412]/65 mt-1 line-clamp-2">{item.description}</p>
                )}
                <p className="font-mono-num text-sm font-bold mt-2">
                  {formatMoney(item.basePricePaise, currency)}
                </p>
              </div>
              <div className="flex flex-col items-end justify-between shrink-0">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    loading="lazy"
                    className="h-20 w-20 rounded-xl object-cover bg-[#EFE8DA]"
                  />
                )}
                <button
                  disabled={!item.isAvailable}
                  onClick={() => openItemSelector(item)}
                  className={`mt-2 rounded-lg px-4 py-1.5 text-xs font-semibold ${
                    item.isAvailable
                      ? "bg-[#C8432B] text-white"
                      : "bg-[#EFE8DA] text-[#171412]/40 cursor-not-allowed"
                  }`}
                >
                  {item.isAvailable ? "Add +" : "Out of Stock"}
                </button>
              </div>
            </div>
          ))}
        </section>
      </main>

      {cart.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-30 max-w-2xl mx-auto">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full flex items-center justify-between rounded-xl bg-[#171412] px-5 py-3.5 text-[#F6F1E7] shadow-lg"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-[#B08D57]" />
              {cart.reduce((s, c) => s + c.quantity, 0)} item(s)
            </span>
            <span className="font-mono-num text-sm font-bold">
              {formatMoney(cartSubtotal, currency)} • View Cart
            </span>
          </button>
        </div>
      )}

      {activeItemModal && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{activeItemModal.name}</h3>
              <button onClick={() => setActiveItemModal(null)}><X className="h-5 w-5" /></button>
            </div>
            {activeItemModal.variants?.length > 0 && (
              <div>
                <p className="text-xs font-semibold mb-2">Choose Size / Variant</p>
                <div className="space-y-1.5">
                  {activeItemModal.variants.map((v) => (
                    <label key={v.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="variant"
                          checked={modalVariant?.id === v.id}
                          onChange={() => setModalVariant(v)}
                        />
                        {v.name}
                      </span>
                      <span>+{formatMoney(v.priceDeltaPaise, currency)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {activeItemModal.addons?.length > 0 && (
              <div>
                <p className="text-xs font-semibold mb-2">Add-ons</p>
                <div className="space-y-1.5">
                  {activeItemModal.addons.map((a) => {
                    const checked = modalAddons.some((x) => x.id === a.id);
                    return (
                      <label key={a.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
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
                        <span>+{formatMoney(a.pricePaise, currency)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <input
              type="text"
              value={modalNotes}
              onChange={(e) => setModalNotes(e.target.value)}
              placeholder="Kitchen notes (e.g. Less spicy)"
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <button
              onClick={() => addToCart(activeItemModal, modalVariant, modalAddons, modalNotes)}
              className="w-full rounded-lg bg-[#C8432B] py-2.5 text-sm font-semibold text-white"
            >
              Add to Cart
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Your Cart ({table?.name})</h3>
              <button onClick={() => setCartOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-3">
              {cart.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3 border-b pb-3">
                  <div>
                    <p className="text-sm font-semibold">{c.item.name}</p>
                    {c.variant && <p className="text-xs text-[#171412]/60">{c.variant.name}</p>}
                    {c.notes && <p className="text-xs text-[#C8432B]">Note: {c.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => updateQty(c.key, -1)} className="rounded border p-1">
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-sm font-semibold w-5 text-center">{c.quantity}</span>
                    <button onClick={() => updateQty(c.key, 1)} className="rounded border p-1">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-[#F6F1E7] p-3 text-sm flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono-num font-bold">{formatMoney(cartSubtotal, currency)}</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                disabled={placingOrder}
                onClick={() => placeOrder("counter")}
                className="w-full rounded-lg bg-[#171412] py-3 text-sm font-semibold text-[#F6F1E7] disabled:opacity-60"
              >
                {placingOrder ? "Placing Order..." : "Place Order (Pay at Counter)"}
              </button>
              {hotel?.onlinePaymentEnabled && (
                <button
                  disabled={placingOrder}
                  onClick={() => placeOrder("razorpay")}
                  className="w-full rounded-lg bg-[#C8432B] py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Place &amp; Pay Online
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#171412] text-[#F6F1E7] px-4 py-2 text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
