import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, formatMoney } from "../lib/api";
import { createStaffSocket } from "../lib/socket";
import {
  BarChart3,
  CreditCard,
  Download,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  ShoppingBag,
  Users,
  Utensils,
} from "lucide-react";

export function DashboardPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("orders");
  const [hotel, setHotel] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [staff, setStaff] = useState([]);
  const [reports, setReports] = useState(null);
  const [qrPreview, setQrPreview] = useState(null);

  const [newTableName, setNewTableName] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newItem, setNewItem] = useState({
    categoryId: "",
    name: "",
    description: "",
    priceRupees: "",
    dietary: "veg",
    imageUrl: "",
  });
  const [newStaff, setNewStaff] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "kitchen_staff",
  });
  const [payConfig, setPayConfig] = useState({
    maskedKeyId: "",
    razorpayKeyId: "",
    razorpayKeySecret: "",
    razorpayWebhookSecret: "",
  });
  const [message, setMessage] = useState("");

  const notify = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3500);
  };

  const loadAll = useCallback(async () => {
    const [hotelRes, ordersRes, tablesRes, menuRes, staffRes, reportsRes, payRes] =
      await Promise.all([
        apiFetch("/api/manager/hotel"),
        apiFetch("/api/staff/orders"),
        apiFetch("/api/manager/tables"),
        apiFetch("/api/manager/menu"),
        apiFetch("/api/manager/staff"),
        apiFetch("/api/manager/reports"),
        apiFetch("/api/manager/payment-config"),
      ]);

    if (hotelRes.status === 401 || hotelRes.status === 403) {
      navigate("/login");
      return;
    }

    if (hotelRes.ok) {
      setHotel(hotelRes.data.hotel);
      setSubscription(hotelRes.data.subscription);
    }
    if (ordersRes.ok) setOrders(ordersRes.data.orders || []);
    if (tablesRes.ok) setTables(tablesRes.data.tables || []);
    if (menuRes.ok) {
      setCategories(menuRes.data.categories || []);
      setItems(menuRes.data.items || []);
      if (menuRes.data.categories?.[0]?.id) {
        setNewItem((prev) => ({ ...prev, categoryId: prev.categoryId || menuRes.data.categories[0].id }));
      }
    }
    if (staffRes.ok) setStaff(staffRes.data.staff || []);
    if (reportsRes.ok) setReports(reportsRes.data);
    if (payRes.ok) {
      setPayConfig((prev) => ({ ...prev, maskedKeyId: payRes.data.maskedKeyId || "" }));
    }
  }, [navigate]);

  useEffect(() => {
    loadAll();
    const socket = createStaffSocket();
    socket.on("order:created", loadAll);
    socket.on("order:updated", loadAll);
    socket.on("session:updated", loadAll);
    return () => socket.disconnect();
  }, [loadAll]);

  async function toggleTableSession(tableId, action) {
    const { ok, data } = await apiFetch("/api/staff/sessions", {
      method: "POST",
      body: JSON.stringify({ tableId, action }),
    });
    if (!ok) notify(data.error || "Action failed");
    else {
      notify(action === "open" ? "Table session opened" : "Table session closed");
      loadAll();
    }
  }

  async function createTable(e) {
    e.preventDefault();
    const { ok, data } = await apiFetch("/api/manager/tables", {
      method: "POST",
      body: JSON.stringify({ name: newTableName }),
    });
    if (!ok) notify(data.error);
    else {
      setNewTableName("");
      loadAll();
    }
  }

  async function regenerateQr(tableId) {
    const { ok } = await apiFetch(`/api/manager/tables/${tableId}`, {
      method: "PATCH",
      body: JSON.stringify({ regenerateQr: true }),
    });
    if (ok) {
      notify("QR code regenerated. Old QR links are now invalid.");
      loadAll();
    }
  }

  async function viewQr(tableId) {
    const { ok, data } = await apiFetch(`/api/manager/tables/${tableId}/qr`);
    if (ok) setQrPreview(data);
  }

  async function createCategory(e) {
    e.preventDefault();
    const { ok } = await apiFetch("/api/manager/menu", {
      method: "POST",
      body: JSON.stringify({ type: "category", name: newCategoryName }),
    });
    if (ok) {
      setNewCategoryName("");
      loadAll();
    }
  }

  async function uploadDishImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const { ok, data } = await apiFetch("/api/manager/menu/upload", {
      method: "POST",
      body: fd,
    });
    if (!ok) notify(data.error || "Upload failed");
    else {
      setNewItem((prev) => ({ ...prev, imageUrl: data.url }));
      notify("Image uploaded to MongoDB GridFS.");
    }
  }

  async function createMenuItem(e) {
    e.preventDefault();
    const paise = Math.round(Number(newItem.priceRupees) * 100);
    const { ok, data } = await apiFetch("/api/manager/menu", {
      method: "POST",
      body: JSON.stringify({
        categoryId: newItem.categoryId,
        name: newItem.name,
        description: newItem.description,
        basePricePaise: paise,
        dietary: newItem.dietary,
        imageUrl: newItem.imageUrl,
      }),
    });
    if (!ok) notify(data.error);
    else {
      setNewItem((prev) => ({ ...prev, name: "", description: "", priceRupees: "", imageUrl: "" }));
      loadAll();
    }
  }

  async function toggleStock(item) {
    await apiFetch(`/api/manager/menu/items/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    loadAll();
  }

  async function addStaffMember(e) {
    e.preventDefault();
    const { ok, data } = await apiFetch("/api/manager/staff", {
      method: "POST",
      body: JSON.stringify(newStaff),
    });
    if (!ok) notify(data.error);
    else {
      setNewStaff({ fullName: "", email: "", password: "", role: "kitchen_staff" });
      loadAll();
    }
  }

  async function rejectOrder(orderId) {
    const reason = window.prompt("Enter reason for rejecting this order:");
    if (!reason) return;
    await apiFetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "rejected", rejectionReason: reason }),
    });
    loadAll();
  }

  async function markOrderPaid(orderId) {
    await apiFetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify({ paymentStatus: "paid" }),
    });
    loadAll();
  }

  async function saveHotelSettings(e) {
    e.preventDefault();
    if (!hotel) return;
    const { ok } = await apiFetch("/api/manager/hotel", {
      method: "PATCH",
      body: JSON.stringify({
        name: hotel.name,
        taxPercent: Number(hotel.taxPercent),
        serviceChargePercent: Number(hotel.serviceChargePercent),
        currency: hotel.currency,
        onlinePaymentEnabled: hotel.onlinePaymentEnabled,
      }),
    });
    if (ok) notify("Hotel settings saved.");
  }

  async function saveRazorpayKeys(e) {
    e.preventDefault();
    const { ok, data } = await apiFetch("/api/manager/payment-config", {
      method: "PUT",
      body: JSON.stringify({
        razorpayKeyId: payConfig.razorpayKeyId,
        razorpayKeySecret: payConfig.razorpayKeySecret,
        razorpayWebhookSecret: payConfig.razorpayWebhookSecret,
      }),
    });
    if (!ok) notify(data.error);
    else {
      notify("Razorpay keys encrypted and saved.");
      setPayConfig({
        maskedKeyId: data.maskedKeyId,
        razorpayKeyId: "",
        razorpayKeySecret: "",
        razorpayWebhookSecret: "",
      });
    }
  }

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    navigate("/login");
  }

  const currency = hotel?.currency || "INR";

  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#171412]">
      <header className="no-print bg-white border-b border-[#171412]/15 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-xl font-bold">{hotel?.name || "Manager Dashboard"}</h1>
          <p className="text-xs text-[#171412]/60">
            Plan: {subscription?.plan?.name || "Starter"} ({subscription?.status})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/kitchen"
            className="rounded-lg border border-[#171412]/20 px-3.5 py-2 text-xs font-semibold"
          >
            Open Kitchen Screen
          </Link>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#171412] px-3.5 py-2 text-xs font-semibold text-[#F6F1E7]"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <nav className="no-print bg-white border-b border-[#171412]/15 px-6 flex gap-2 overflow-x-auto">
        {[
          ["orders", "Live Orders", ShoppingBag],
          ["tables", "Tables & QR", QrCode],
          ["menu", "Menu", Utensils],
          ["staff", "Staff", Users],
          ["reports", "Reports", BarChart3],
          ["settings", "Settings & Billing", Settings],
        ].map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap ${
              tab === id ? "border-[#C8432B] text-[#C8432B]" : "border-transparent text-[#171412]/60"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>

      {message && (
        <div className="max-w-6xl mx-auto mt-4 px-6">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800">
            {message}
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto p-6">
        {tab === "orders" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Incoming &amp; Recent Orders</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((ord) => (
                <div key={ord.id} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      #{ord.orderNumber} • {ord.table?.name}
                    </span>
                    <span className="rounded-full bg-[#EFE8DA] px-2.5 py-0.5 text-xs font-semibold uppercase">
                      {ord.status}
                    </span>
                  </div>
                  <ul className="text-sm space-y-1">
                    {ord.items?.map((i) => (
                      <li key={i._id || i.id}>
                        {i.quantity}x {i.itemName} {i.variantName ? `(${i.variantName})` : ""}
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between pt-2 border-t text-sm">
                    <span className="font-mono-num font-bold">{formatMoney(ord.totalPaise, currency)}</span>
                    <span className="text-xs text-[#171412]/60">
                      {ord.paymentMethod} • {ord.paymentStatus}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {ord.paymentStatus !== "paid" && (
                      <button
                        onClick={() => markOrderPaid(ord.id)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Mark Paid
                      </button>
                    )}
                    {["received", "accepted"].includes(ord.status) && (
                      <button
                        onClick={() => rejectOrder(ord.id)}
                        className="rounded-lg bg-[#C8432B]/10 text-[#C8432B] px-3 py-1.5 text-xs font-semibold"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "tables" && (
          <div className="space-y-6">
            <form onSubmit={createTable} className="flex gap-3 max-w-md">
              <input
                type="text"
                required
                value={newTableName}
                onChange={(e) => setNewTableName(e.target.value)}
                placeholder="e.g. Table 5 or Patio 2"
                className="flex-1 rounded-lg border border-[#171412]/25 px-3.5 py-2 text-sm bg-white"
              />
              <button className="inline-flex items-center gap-1 rounded-lg bg-[#C8432B] px-4 py-2 text-sm font-semibold text-white">
                <Plus className="h-4 w-4" /> Add Table
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {tables.map((t) => (
                <div key={t.id} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold">{t.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        t.activeSession ? "bg-emerald-100 text-emerald-800" : "bg-[#EFE8DA]"
                      }`}
                    >
                      {t.activeSession ? "Session Open" : "Closed"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {t.activeSession ? (
                      <button
                        onClick={() => toggleTableSession(t.id, "close")}
                        className="rounded-lg bg-[#C8432B] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Close Session
                      </button>
                    ) : (
                      <button
                        onClick={() => toggleTableSession(t.id, "open")}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Open Session
                      </button>
                    )}
                    <button
                      onClick={() => viewQr(t.id)}
                      className="rounded-lg border border-[#171412]/20 px-3 py-1.5 text-xs font-semibold"
                    >
                      View / Print QR
                    </button>
                    <button
                      onClick={() => regenerateQr(t.id)}
                      className="rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {qrPreview && (
              <div className="rounded-xl bg-white border border-[#171412]/15 p-6 max-w-sm text-center space-y-3">
                <h3 className="font-bold text-lg">{qrPreview.tableName}</h3>
                <img src={qrPreview.dataUrl} alt="Table QR" className="mx-auto h-56 w-56" />
                <p className="text-xs text-[#171412]/60 break-all">{qrPreview.url}</p>
                <div className="flex justify-center gap-2">
                  <a
                    href={qrPreview.dataUrl}
                    download={`${qrPreview.tableName}-qr.png`}
                    className="rounded-lg bg-[#C8432B] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Download PNG
                  </a>
                  <button
                    onClick={() => window.print()}
                    className="rounded-lg border border-[#171412]/20 px-4 py-2 text-xs font-semibold"
                  >
                    Print
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "menu" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-6">
              <form onSubmit={createCategory} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-3">
                <h3 className="font-bold text-sm">Add Category</h3>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Starters, Main Course"
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
                <button className="w-full rounded-lg bg-[#171412] py-2 text-xs font-semibold text-white">
                  Create Category
                </button>
              </form>

              <form onSubmit={createMenuItem} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-3">
                <h3 className="font-bold text-sm">Add Menu Item</h3>
                <select
                  value={newItem.categoryId}
                  onChange={(e) => setNewItem({ ...newItem, categoryId: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                  placeholder="Dish name"
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newItem.priceRupees}
                  onChange={(e) => setNewItem({ ...newItem, priceRupees: e.target.value })}
                  placeholder="Price (e.g. 240)"
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
                <select
                  value={newItem.dietary}
                  onChange={(e) => setNewItem({ ...newItem, dietary: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                >
                  <option value="veg">Veg</option>
                  <option value="non_veg">Non-Veg</option>
                  <option value="vegan">Vegan</option>
                  <option value="egg">Egg</option>
                </select>
                <div>
                  <label className="block text-xs text-[#171412]/70 mb-1">Dish Photo (GridFS)</label>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadDishImage} className="text-xs" />
                </div>
                <button className="w-full rounded-lg bg-[#C8432B] py-2 text-xs font-semibold text-white">
                  Add Dish
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-3">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl bg-white border border-[#171412]/15 p-4">
                  <div className="flex items-center gap-3">
                    {item.imageUrl && <img src={item.imageUrl} alt={item.name} className="h-12 w-12 rounded-lg object-cover" />}
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs text-[#171412]/60">
                        {formatMoney(item.basePricePaise, currency)} • {item.dietary}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleStock(item)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      item.isAvailable
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-rose-50 text-rose-700 border border-rose-200"
                    }`}
                  >
                    {item.isAvailable ? "In Stock" : "Out of Stock"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "staff" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={addStaffMember} className="rounded-xl bg-white border border-[#171412]/15 p-5 space-y-3">
              <h3 className="font-bold">Add Staff Account</h3>
              <input
                type="text"
                required
                placeholder="Full Name"
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newStaff.email}
                onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={newStaff.password}
                onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <select
                value={newStaff.role}
                onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              >
                <option value="kitchen_staff">Kitchen Staff</option>
                <option value="hotel_manager">Hotel Manager</option>
              </select>
              <button className="w-full rounded-lg bg-[#C8432B] py-2.5 text-sm font-semibold text-white">
                Create Staff Account
              </button>
            </form>

            <div className="space-y-3">
              {staff.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl bg-white border border-[#171412]/15 p-4">
                  <div>
                    <p className="font-semibold text-sm">{m.fullName}</p>
                    <p className="text-xs text-[#171412]/60">{m.email} • {m.role}</p>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700">
                    {m.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "reports" && reports && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Sales &amp; Order Reports</h2>
              <a
                href="/api/manager/reports?format=csv"
                className="inline-flex items-center gap-2 rounded-lg bg-[#171412] px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-4 w-4" /> Export CSV
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-white border p-4">
                <p className="text-xs text-[#171412]/60">Today&apos;s Sales</p>
                <p className="font-mono-num text-2xl font-bold mt-1">
                  {formatMoney(reports.summary.dailySalesPaise, currency)}
                </p>
              </div>
              <div className="rounded-xl bg-white border p-4">
                <p className="text-xs text-[#171412]/60">This Month</p>
                <p className="font-mono-num text-2xl font-bold mt-1">
                  {formatMoney(reports.summary.monthlySalesPaise, currency)}
                </p>
              </div>
              <div className="rounded-xl bg-white border p-4">
                <p className="text-xs text-[#171412]/60">Valid Orders (30d)</p>
                <p className="font-mono-num text-2xl font-bold mt-1">{reports.summary.orderCount}</p>
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && hotel && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={saveHotelSettings} className="rounded-xl bg-white border p-5 space-y-4">
              <h3 className="font-bold">Hotel &amp; Tax Settings</h3>
              <input
                type="text"
                value={hotel.name}
                onChange={(e) => setHotel({ ...hotel, name: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.1"
                  value={hotel.taxPercent}
                  onChange={(e) => setHotel({ ...hotel, taxPercent: Number(e.target.value) })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.1"
                  value={hotel.serviceChargePercent}
                  onChange={(e) => setHotel({ ...hotel, serviceChargePercent: Number(e.target.value) })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={hotel.onlinePaymentEnabled}
                  onChange={(e) => setHotel({ ...hotel, onlinePaymentEnabled: e.target.checked })}
                />
                Enable Online Food Payments (your hotel&apos;s Razorpay keys)
              </label>
              <button className="w-full rounded-lg bg-[#171412] py-2.5 text-sm font-semibold text-white">
                Save Settings
              </button>
            </form>

            <form onSubmit={saveRazorpayKeys} className="rounded-xl bg-white border p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#C8432B]" />
                <h3 className="font-bold">Your Hotel&apos;s Razorpay Keys</h3>
              </div>
              <p className="text-xs text-[#171412]/60">
                Secrets encrypted with AES-256-GCM.
                {payConfig.maskedKeyId ? ` Current Key: ${payConfig.maskedKeyId}` : ""}
              </p>
              <input
                type="text"
                required
                placeholder="Razorpay Key ID"
                value={payConfig.razorpayKeyId}
                onChange={(e) => setPayConfig({ ...payConfig, razorpayKeyId: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                placeholder="Razorpay Key Secret"
                value={payConfig.razorpayKeySecret}
                onChange={(e) => setPayConfig({ ...payConfig, razorpayKeySecret: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="Webhook Secret (optional)"
                value={payConfig.razorpayWebhookSecret}
                onChange={(e) => setPayConfig({ ...payConfig, razorpayWebhookSecret: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <button className="w-full rounded-lg bg-[#C8432B] py-2.5 text-sm font-semibold text-white">
                Encrypt &amp; Save Payment Keys
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
