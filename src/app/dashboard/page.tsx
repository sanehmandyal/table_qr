"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/constants";
import type { DiningTable, Hotel, MenuCategory, MenuItem, Order, StaffProfile } from "@/lib/types";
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

type Tab = "orders" | "tables" | "menu" | "staff" | "reports" | "settings";

interface TableWithSession extends DiningTable {
  active_session: { id: string; status: string; opened_at: string } | null;
}

export default function ManagerDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("orders");
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [subscription, setSubscription] = useState<{
    status: string;
    current_period_end: string;
    plan?: { name: string; max_tables: number; max_staff: number };
  } | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tables, setTables] = useState<TableWithSession[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [reports, setReports] = useState<{
    summary: { dailySalesPaise: number; monthlySalesPaise: number; totalSalesPaise: number; orderCount: number };
    topItems: Array<{ name: string; quantity: number; revenuePaise: number }>;
  } | null>(null);

  const [qrPreview, setQrPreview] = useState<{ tableName: string; url: string; dataUrl: string } | null>(null);
  const [newTableName, setNewTableName] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newItem, setNewItem] = useState({
    categoryId: "",
    name: "",
    description: "",
    priceRupees: "",
    dietary: "veg",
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

  const notify = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3500);
  };

  const loadAll = useCallback(async () => {
    const [hotelRes, ordersRes, tablesRes, menuRes, staffRes, reportsRes, payRes] =
      await Promise.all([
        fetch("/api/manager/hotel"),
        fetch("/api/staff/orders"),
        fetch("/api/manager/tables"),
        fetch("/api/manager/menu"),
        fetch("/api/manager/staff"),
        fetch("/api/manager/reports"),
        fetch("/api/manager/payment-config"),
      ]);

    if (hotelRes.status === 401 || hotelRes.status === 403) {
      router.push("/login");
      return;
    }

    if (hotelRes.ok) {
      const d = await hotelRes.json();
      setHotel(d.hotel);
      setSubscription(d.subscription);
    }
    if (ordersRes.ok) setOrders((await ordersRes.json()).orders || []);
    if (tablesRes.ok) setTables((await tablesRes.json()).tables || []);
    if (menuRes.ok) {
      const m = await menuRes.json();
      setCategories(m.categories || []);
      setItems(m.items || []);
      if (m.categories?.[0]?.id) {
        setNewItem((prev) => ({ ...prev, categoryId: prev.categoryId || m.categories[0].id }));
      }
    }
    if (staffRes.ok) setStaff((await staffRes.json()).staff || []);
    if (reportsRes.ok) setReports(await reportsRes.json());
    if (payRes.ok) {
      const p = await payRes.json();
      setPayConfig((prev) => ({ ...prev, maskedKeyId: p.maskedKeyId || "" }));
    }
  }, [router]);

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 5000);
    return () => {
      clearInterval(timer);
    };
  }, [loadAll]);

  async function toggleTableSession(tableId: string, action: "open" | "close") {
    const res = await fetch("/api/staff/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tableId, action }),
    });
    const d = await res.json();
    if (!res.ok) notify(d.error || "Action failed");
    else {
      notify(action === "open" ? "Table session opened" : "Table session closed");
      loadAll();
    }
  }

  async function createTable(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/manager/tables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newTableName }),
    });
    const d = await res.json();
    if (!res.ok) notify(d.error);
    else {
      setNewTableName("");
      loadAll();
    }
  }

  async function regenerateQr(tableId: string) {
    const res = await fetch(`/api/manager/tables/${tableId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerateQr: true }),
    });
    if (res.ok) {
      notify("QR code regenerated. Old QR links are now invalid.");
      loadAll();
    }
  }

  async function viewQr(tableId: string) {
    const res = await fetch(`/api/manager/tables/${tableId}/qr`);
    if (res.ok) setQrPreview(await res.json());
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/manager/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "category", name: newCategoryName }),
    });
    if (res.ok) {
      setNewCategoryName("");
      loadAll();
    }
  }

  async function createMenuItem(e: React.FormEvent) {
    e.preventDefault();
    const paise = Math.round(Number(newItem.priceRupees) * 100);
    const res = await fetch("/api/manager/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "item",
        categoryId: newItem.categoryId,
        name: newItem.name,
        description: newItem.description,
        basePricePaise: paise,
        dietary: newItem.dietary,
      }),
    });
    const d = await res.json();
    if (!res.ok) notify(d.error);
    else {
      setNewItem((prev) => ({ ...prev, name: "", description: "", priceRupees: "" }));
      loadAll();
    }
  }

  async function toggleStock(item: MenuItem) {
    await fetch(`/api/manager/menu/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: !item.is_available }),
    });
    loadAll();
  }

  async function addStaffMember(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/manager/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newStaff),
    });
    const d = await res.json();
    if (!res.ok) notify(d.error);
    else {
      setNewStaff({ fullName: "", email: "", password: "", role: "kitchen_staff" });
      loadAll();
    }
  }

  async function rejectOrder(orderId: string) {
    const reason = window.prompt("Enter reason for rejecting this order:");
    if (!reason) return;
    await fetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "rejected", rejectionReason: reason }),
    });
    loadAll();
  }

  async function markOrderPaid(orderId: string) {
    await fetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentStatus: "paid" }),
    });
    loadAll();
  }

  async function saveHotelSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!hotel) return;
    const res = await fetch("/api/manager/hotel", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: hotel.name,
        tax_percent: Number(hotel.tax_percent),
        service_charge_percent: Number(hotel.service_charge_percent),
        currency: hotel.currency,
        online_payment_enabled: hotel.online_payment_enabled,
      }),
    });
    if (res.ok) notify("Hotel settings saved.");
  }

  async function saveRazorpayKeys(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/manager/payment-config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpayKeyId: payConfig.razorpayKeyId,
        razorpayKeySecret: payConfig.razorpayKeySecret,
        razorpayWebhookSecret: payConfig.razorpayWebhookSecret,
      }),
    });
    const d = await res.json();
    if (!res.ok) notify(d.error);
    else {
      notify("Razorpay keys encrypted and saved.");
      setPayConfig({ maskedKeyId: d.maskedKeyId, razorpayKeyId: "", razorpayKeySecret: "", razorpayWebhookSecret: "" });
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const currency = hotel?.currency || "INR";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{hotel?.name || "Manager Dashboard"}</h1>
          <p className="text-xs text-slate-500">
            Plan: {subscription?.plan?.name || "Starter"} ({subscription?.status})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/kitchen"
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Open Kitchen Screen
          </a>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {/* Nav Tabs */}
      <nav className="no-print bg-white border-b border-slate-200 px-6 flex gap-2 overflow-x-auto">
        {(
          [
            ["orders", "Live Orders", ShoppingBag],
            ["tables", "Tables & QR", QrCode],
            ["menu", "Menu", Utensils],
            ["staff", "Staff", Users],
            ["reports", "Reports", BarChart3],
            ["settings", "Settings & Billing", Settings],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap ${
              tab === id
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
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
            <h2 className="text-lg font-bold text-slate-900">Incoming & Recent Orders</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((ord) => (
                <div key={ord.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      #{ord.order_number} • {ord.table?.name}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase">
                      {ord.status}
                    </span>
                  </div>
                  <ul className="text-sm text-slate-700 space-y-1">
                    {ord.items?.map((i) => (
                      <li key={i.id}>
                        {i.quantity}x {i.item_name} {i.variant_name ? `(${i.variant_name})` : ""}
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm">
                    <span className="font-bold">{formatMoney(ord.total_paise, currency)}</span>
                    <span className="text-xs text-slate-500">
                      {ord.payment_method} • {ord.payment_status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ord.payment_status !== "paid" && (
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
                        className="rounded-lg bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1.5 text-xs font-semibold"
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
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
              />
              <button className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
                <Plus className="h-4 w-4" /> Add Table
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {tables.map((t) => (
                <div key={t.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">{t.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        t.active_session
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {t.active_session ? "Session Open" : "Closed"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {t.active_session ? (
                      <button
                        onClick={() => toggleTableSession(t.id, "close")}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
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
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                    >
                      View / Print QR
                    </button>
                    <button
                      onClick={() => regenerateQr(t.id)}
                      title="Regenerate QR Token"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {qrPreview && (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 max-w-sm text-center space-y-3">
                <h3 className="font-bold text-lg">{qrPreview.tableName}</h3>
                <img src={qrPreview.dataUrl} alt="Table QR" className="mx-auto h-56 w-56" />
                <p className="text-xs text-slate-500 break-all">{qrPreview.url}</p>
                <div className="flex justify-center gap-2">
                  <a
                    href={qrPreview.dataUrl}
                    download={`${qrPreview.tableName}-qr.png`}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Download PNG
                  </a>
                  <button
                    onClick={() => window.print()}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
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
              <form onSubmit={createCategory} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <h3 className="font-bold text-sm">Add Category</h3>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Starters, Main Course"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white">
                  Create Category
                </button>
              </form>

              <form onSubmit={createMenuItem} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <h3 className="font-bold text-sm">Add Menu Item</h3>
                <select
                  value={newItem.categoryId}
                  onChange={(e) => setNewItem({ ...newItem, categoryId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                  placeholder="Dish name"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newItem.priceRupees}
                  onChange={(e) => setNewItem({ ...newItem, priceRupees: e.target.value })}
                  placeholder="Price (e.g. 240)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={newItem.dietary}
                  onChange={(e) => setNewItem({ ...newItem, dietary: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="veg">Veg</option>
                  <option value="non_veg">Non-Veg</option>
                  <option value="vegan">Vegan</option>
                  <option value="egg">Egg</option>
                </select>
                <button className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white">
                  Add Dish
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-3">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-2xl bg-white border border-slate-200 p-4">
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatMoney(item.base_price_paise, currency)} • {item.dietary}
                    </p>
                  </div>
                  <button
                    onClick={() => toggleStock(item)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      item.is_available
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-rose-50 text-rose-700 border border-rose-200"
                    }`}
                  >
                    {item.is_available ? "In Stock" : "Out of Stock"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "staff" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={addStaffMember} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h3 className="font-bold text-slate-900">Add Staff Account</h3>
              <input
                type="text"
                required
                placeholder="Full Name"
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newStaff.email}
                onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={newStaff.password}
                onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newStaff.role}
                onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="kitchen_staff">Kitchen Staff</option>
                <option value="hotel_manager">Hotel Manager</option>
              </select>
              <button className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white">
                Create Staff Account
              </button>
            </form>

            <div className="space-y-3">
              {staff.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-2xl bg-white border border-slate-200 p-4">
                  <div>
                    <p className="font-semibold text-sm">{m.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {m.email} • {m.role}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700">
                    {m.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "reports" && reports && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Sales & Order Reports</h2>
              <a
                href="/api/manager/reports?format=csv"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-4 w-4" /> Export CSV
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Today&apos;s Sales</p>
                <p className="text-2xl font-bold mt-1">
                  {formatMoney(reports.summary.dailySalesPaise, currency)}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4">
                <p className="text-xs text-slate-500">This Month</p>
                <p className="text-2xl font-bold mt-1">
                  {formatMoney(reports.summary.monthlySalesPaise, currency)}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Valid Orders (30d)</p>
                <p className="text-2xl font-bold mt-1">{reports.summary.orderCount}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4">
              <h3 className="font-bold text-sm mb-3">Top Selling Items</h3>
              <div className="space-y-2">
                {reports.topItems.map((ti) => (
                  <div key={ti.name} className="flex justify-between text-sm">
                    <span>
                      {ti.name} ({ti.quantity} sold)
                    </span>
                    <span className="font-semibold">{formatMoney(ti.revenuePaise, currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && hotel && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={saveHotelSettings} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <h3 className="font-bold text-slate-900">Hotel & Tax Settings</h3>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Hotel Name</label>
                <input
                  type="text"
                  value={hotel.name}
                  onChange={(e) => setHotel({ ...hotel, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tax %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={hotel.tax_percent}
                    onChange={(e) => setHotel({ ...hotel, tax_percent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Service Charge %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={hotel.service_charge_percent}
                    onChange={(e) =>
                      setHotel({ ...hotel, service_charge_percent: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={hotel.online_payment_enabled}
                  onChange={(e) => setHotel({ ...hotel, online_payment_enabled: e.target.checked })}
                />
                Enable Online Food Payments (uses your hotel&apos;s Razorpay keys)
              </label>
              <button className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white">
                Save Settings
              </button>
            </form>

            <form onSubmit={saveRazorpayKeys} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900">Your Hotel&apos;s Razorpay Payout Keys</h3>
              </div>
              <p className="text-xs text-slate-500">
                Customer food payments go directly to this Razorpay account. Secrets are encrypted with AES-256-GCM.
                {payConfig.maskedKeyId ? ` Current Key: ${payConfig.maskedKeyId}` : ""}
              </p>
              <input
                type="text"
                required
                placeholder="Razorpay Key ID (rzp_live_...)"
                value={payConfig.razorpayKeyId}
                onChange={(e) => setPayConfig({ ...payConfig, razorpayKeyId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                placeholder="Razorpay Key Secret"
                value={payConfig.razorpayKeySecret}
                onChange={(e) => setPayConfig({ ...payConfig, razorpayKeySecret: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="Webhook Secret (optional)"
                value={payConfig.razorpayWebhookSecret}
                onChange={(e) => setPayConfig({ ...payConfig, razorpayWebhookSecret: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white">
                Encrypt & Save Payment Keys
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
