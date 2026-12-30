import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch, formatMoney, ORDER_STATUS_FLOW } from "../lib/api";
import { createCustomerSocket } from "../lib/socket";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Copy,
  CreditCard,
  Minus,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";

export function CustomerTablePage() {
  const { qrToken } = useParams();
  const navigate = useNavigate();

  function handleBack() {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  }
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
  const [billOpen, setBillOpen] = useState(false);
  const [qrPayModal, setQrPayModal] = useState(null);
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

    setCart([]);
    setCartOpen(false);
    setQrPayModal(null);
    await loadMenu();
    showToast(`Order #${data.order.orderNumber} placed!`);
    setPlacingOrder(false);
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
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#171412] px-4 py-2 text-xs font-semibold text-[#F6F1E7]"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const currency = hotel?.currency || "INR";

  return (
    <div className="min-h-screen bg-[#F6F1E7] pb-28">
      <header className="sticky top-0 z-20 bg-white border-b border-[#171412]/15 px-4 py-3">
        {hotel?.coverImageUrl && (
          <div className="max-w-2xl mx-auto mb-3 overflow-hidden rounded-xl h-28">
            <img src={hotel.coverImageUrl} alt={hotel.name} className="w-full h-full object-cover" />
          </div>
        )}
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              title="Back"
              className="inline-flex items-center justify-center rounded-lg border border-[#171412]/20 p-1.5 text-[#171412] hover:bg-[#EFE8DA] shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            {hotel?.logoUrl && (
              <img src={hotel.logoUrl} alt={hotel.name} className="h-10 w-10 rounded-lg object-cover shrink-0" />
            )}
            <div className="min-w-0">
              <h1 className="font-editorial font-bold text-lg leading-tight truncate">{hotel?.name}</h1>
              <p className="text-xs font-medium text-[#C8432B]">
                {table?.name} • Live Table
                {hotel?.openingHours ? ` • ${hotel.openingHours}–${hotel.closingHours}` : ""}
              </p>
              {hotel?.description && (
                <p className="text-[11px] text-[#171412]/60 line-clamp-1">{hotel.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => callStaff("waiter")}
              className="inline-flex items-center gap-1 rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs font-medium"
            >
              <Bell className="h-3.5 w-3.5 text-[#B08D57]" /> Waiter
            </button>
            <button
              onClick={() => setBillOpen(true)}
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
        {(selectedCat !== "all" || search || vegOnly) && (
          <button
            onClick={() => {
              setSelectedCat("all");
              setSearch("");
              setVegOnly(false);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8432B]"
          >
            ← Back to Full Menu
          </button>
        )}

        {orders.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#171412]/15 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Your Table Orders</h2>
              <button
                type="button"
                onClick={() => setBillOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#171412] px-3 py-1.5 text-xs font-semibold text-[#F6F1E7]"
              >
                <Receipt className="h-3.5 w-3.5 text-[#B08D57]" /> View Bill
              </button>
            </div>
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
                <div className="flex items-start gap-2">
                  <span
                    className={`inline-block h-3 w-3 mt-1 shrink-0 rounded-sm border ${
                      item.dietary === "veg" || item.dietary === "vegan"
                        ? "border-emerald-600 bg-emerald-600"
                        : "border-[#C8432B] bg-[#C8432B]"
                    }`}
                  />
                  <h3 className="font-semibold text-sm break-words leading-snug">{item.name}</h3>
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveItemModal(null)}
                  className="rounded-lg border border-[#171412]/15 px-2.5 py-1 text-xs font-semibold shrink-0"
                >
                  ← Back
                </button>
                <h3 className="font-bold truncate">{activeItemModal.name}</h3>
              </div>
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
              <button
                onClick={() => setCartOpen(false)}
                className="text-xs font-semibold text-[#C8432B]"
              >
                ← Back to Menu
              </button>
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
                className="w-full rounded-lg bg-[#171412] py-3 text-sm font-semibold text-[#F6F1E7] disabled:opacity-50"
              >
                {placingOrder ? "Placing Order..." : "Place Order (Pay at Counter)"}
              </button>
              <button
                disabled={placingOrder}
                onClick={() => placeOrder("cash")}
                className="w-full rounded-lg border border-[#171412]/30 py-2.5 text-sm font-semibold text-[#171412] disabled:opacity-50"
              >
                Place Order (Pay Cash)
              </button>
              {hotel?.qrPaymentEnabled && (hotel?.paymentQrUrl || hotel?.upiId) && (
                <button
                  disabled={placingOrder}
                  onClick={() => setQrPayModal({ mode: "cart", amountPaise: cartSubtotal })}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C8432B] py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <QrCode className="h-4 w-4" /> Pay via Cafe QR / UPI
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer Digital Tax Bill Modal */}
      {billOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="no-print flex items-center justify-between border-b pb-3">
              <h3 className="font-bold">Table Bill</h3>
              <button onClick={() => setBillOpen(false)}><X className="h-5 w-5" /></button>
            </div>

            {(() => {
              const billableOrders = orders.filter((o) => !["rejected", "cancelled"].includes(o.status));
              if (billableOrders.length === 0) {
                return (
                  <p className="text-sm text-[#171412]/60 text-center py-6">
                    No active orders on this table yet. Add dishes to place an order first.
                  </p>
                );
              }
              const subtotal = billableOrders.reduce((s, o) => s + (o.subtotalPaise || 0), 0);
              const tax = billableOrders.reduce((s, o) => s + (o.taxPaise || 0), 0);
              const service = billableOrders.reduce((s, o) => s + (o.serviceChargePaise || 0), 0);
              const discount = billableOrders.reduce((s, o) => s + (o.discountPaise || 0), 0);
              const grandTotal = billableOrders.reduce((s, o) => s + (o.totalPaise || 0), 0);
              const unpaidOrders = billableOrders.filter((o) => o.paymentStatus !== "paid");

              return (
                <div className="space-y-4 text-sm">
                  <div className="text-center border-b pb-3">
                    {hotel?.logoUrl && (
                      <img src={hotel.logoUrl} alt={hotel.name} className="h-12 w-12 mx-auto rounded-lg object-cover mb-2" />
                    )}
                    <h4 className="font-editorial text-xl font-bold">{hotel?.name}</h4>
                    {hotel?.address && <p className="text-xs text-[#171412]/70">{hotel.address}</p>}
                    {hotel?.phone && <p className="text-xs text-[#171412]/70">{hotel.phone}</p>}
                    <p className="text-xs font-semibold text-[#C8432B] mt-1">{table?.name}</p>
                  </div>

                  <div className="space-y-1.5 border-b pb-3">
                    {billableOrders.map((ord) =>
                      ord.items?.map((it) => (
                        <div key={it._id || it.id} className="flex justify-between text-xs">
                          <span>
                            {it.quantity}x {it.itemName}
                            {it.variantName ? ` (${it.variantName})` : ""}
                          </span>
                          <span className="font-mono-num">{formatMoney(it.lineTotalPaise, currency)}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-mono-num">{formatMoney(subtotal, currency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST / Tax ({hotel?.taxPercent ?? 0}%)</span>
                      <span className="font-mono-num">{formatMoney(tax, currency)}</span>
                    </div>
                    {service > 0 && (
                      <div className="flex justify-between">
                        <span>Service Charge ({hotel?.serviceChargePercent ?? 0}%)</span>
                        <span className="font-mono-num">{formatMoney(service, currency)}</span>
                      </div>
                    )}
                    {discount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span className="font-mono-num">-{formatMoney(discount, currency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-base pt-2 border-t">
                      <span>Total Payable</span>
                      <span className="font-mono-num">{formatMoney(grandTotal, currency)}</span>
                    </div>
                    <p className="text-xs text-[#171412]/65 pt-1">
                      Status: {unpaidOrders.length === 0 ? "PAID" : `${unpaidOrders.length} order(s) pending payment`}
                    </p>
                  </div>

                  <div className="no-print grid grid-cols-1 gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#171412] py-2.5 text-xs font-semibold text-white"
                    >
                      <Printer className="h-4 w-4" /> Print / Save Digital Bill
                    </button>
                    {hotel?.qrPaymentEnabled && (hotel?.paymentQrUrl || hotel?.upiId) && unpaidOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const unpaidTotal = unpaidOrders.reduce((s, o) => s + (o.totalPaise || 0), 0);
                          setBillOpen(false);
                          setQrPayModal({ mode: "bill", amountPaise: unpaidTotal });
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C8432B] py-2.5 text-xs font-semibold text-white"
                      >
                        <QrCode className="h-4 w-4" /> Pay via Cafe QR / UPI
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        callStaff("bill");
                        setBillOpen(false);
                      }}
                      className="w-full rounded-lg border border-[#171412]/25 py-2.5 text-xs font-semibold text-[#171412]"
                    >
                      Request Paper Bill from Waiter
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Cafe Direct Payment QR Modal */}
      {qrPayModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-4 text-center">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold">Pay {hotel?.name}</h3>
              <button onClick={() => setQrPayModal(null)}><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-[#171412]/70">
              Scan this cafe QR with GPay, PhonePe, Paytm, or any UPI app.
            </p>
            {hotel?.paymentQrUrl && (
              <img
                src={hotel.paymentQrUrl}
                alt="Cafe Payment QR"
                className="mx-auto h-52 w-52 rounded-xl object-contain border border-[#171412]/15 p-2 bg-white"
              />
            )}
            <p className="font-mono-num text-lg font-bold text-[#C8432B]">
              Amount: {formatMoney(qrPayModal.amountPaise, currency)}
            </p>
            {hotel?.upiId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-lg bg-[#F6F1E7] px-3 py-2 text-xs">
                  <span className="font-mono-num truncate">{hotel.upiId}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(hotel.upiId);
                      showToast("UPI ID copied!");
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#C8432B] shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
                <a
                  href={`upi://pay?pa=${encodeURIComponent(hotel.upiId)}&pn=${encodeURIComponent(
                    hotel.name || "Cafe"
                  )}&am=${(qrPayModal.amountPaise / 100).toFixed(2)}&cu=INR`}
                  className="block w-full rounded-lg border border-[#171412]/25 py-2 text-xs font-semibold text-[#171412]"
                >
                  Open UPI App
                </a>
              </div>
            )}
            {qrPayModal.mode === "cart" ? (
              <button
                type="button"
                disabled={placingOrder}
                onClick={() => placeOrder("qr")}
                className="w-full rounded-lg bg-[#171412] py-3 text-sm font-semibold text-[#F6F1E7] disabled:opacity-50"
              >
                {placingOrder ? "Placing Order..." : "I Have Paid — Place Order"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQrPayModal(null);
                  showToast("Thank you! Staff will confirm your payment.");
                }}
                className="w-full rounded-lg bg-[#171412] py-3 text-sm font-semibold text-[#F6F1E7]"
              >
                Done
              </button>
            )}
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
