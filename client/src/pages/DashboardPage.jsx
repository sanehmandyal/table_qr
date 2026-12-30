import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { OverviewTab } from "../components/dashboard/OverviewTab";
import { OrdersTab } from "../components/dashboard/OrdersTab";
import { TablesTab } from "../components/dashboard/TablesTab";
import { MenuTab } from "../components/dashboard/MenuTab";
import { StaffTab } from "../components/dashboard/StaffTab";
import { ReportsTab } from "../components/dashboard/ReportsTab";
import { SettingsBillingTab } from "../components/dashboard/SettingsBillingTab";
import { createStaffSocket } from "../lib/socket";
import {
  ArrowLeft,
  BarChart3,
  ChefHat,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  ShoppingBag,
  Users,
  Utensils,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Live Orders", icon: ShoppingBag },
  { id: "tables", label: "Tables & QR", icon: QrCode },
  { id: "menu", label: "Menu", icon: Utensils },
  { id: "staff", label: "Staff", icon: Users },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "settings", label: "Settings & Billing", icon: Settings },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("overview");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hotel, setHotel] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [staff, setStaff] = useState([]);
  const [reports, setReports] = useState(null);
  const [payConfig, setPayConfig] = useState({
    configured: false,
    maskedKeyId: "",
    razorpayKeyId: "",
    razorpayKeySecret: "",
    razorpayWebhookSecret: "",
  });
  const [message, setMessage] = useState("");

  const notify = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 4000);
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
    }
    if (staffRes.ok) setStaff(staffRes.data.staff || []);
    if (reportsRes.ok) setReports(reportsRes.data);
    if (payRes.ok) {
      setPayConfig((prev) => ({
        ...prev,
        configured: payRes.data.configured,
        maskedKeyId: payRes.data.maskedKeyId || "",
      }));
    }
    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    loadAll();
    const socket = createStaffSocket();
    socket.on("order:created", loadAll);
    socket.on("order:updated", loadAll);
    socket.on("session:updated", loadAll);
    return () => socket.disconnect();
  }, [loadAll]);

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    navigate("/login");
  }

  function selectTab(id) {
    setTab(id);
    setDrawerOpen(false);
  }

  const currency = hotel?.currency || "INR";
  const currentLabel = NAV_ITEMS.find((n) => n.id === tab)?.label || "Overview";

  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#171412] flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#171412]/15">
        <div className="px-5 py-5 border-b border-[#171412]/15 flex items-center gap-3">
          {hotel?.logoUrl ? (
            <img src={hotel.logoUrl} alt={hotel.name} className="h-10 w-10 rounded-lg object-cover shrink-0" />
          ) : (
            <div className="h-10 w-10 rounded-lg bg-[#171412] text-[#F6F1E7] flex items-center justify-center font-editorial font-bold">
              {(hotel?.name || "S").slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-editorial text-lg font-bold truncate">
              {hotel?.name || "Spice"}
            </h1>
            <p className="text-[11px] text-[#171412]/60 truncate">
              {subscription?.plan?.name || "Starter"} • {subscription?.status || "trialing"}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-[#C8432B] text-white"
                    : "text-[#171412]/75 hover:bg-[#EFE8DA] hover:text-[#171412]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#171412]/15 space-y-2">
          <Link
            to="/kitchen"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#171412]/20 py-2.5 text-xs font-semibold hover:bg-[#EFE8DA]"
          >
            <ChefHat className="h-4 w-4 text-[#C8432B]" /> Open Kitchen Screen
          </Link>
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#171412]/15 py-2 text-xs font-semibold text-[#171412]/75 hover:bg-[#EFE8DA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Website
          </Link>
          <button
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#171412] py-2.5 text-xs font-semibold text-[#F6F1E7]"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Top Header + Hamburger Drawer */}
      <header className="no-print lg:hidden sticky top-0 z-30 bg-white border-b border-[#171412]/15 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            className="rounded-lg border border-[#171412]/20 p-2 text-[#171412] shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-editorial text-lg font-bold truncate leading-tight">
              {hotel?.name || "Spice"}
            </h1>
            <p className="text-[11px] text-[#C8432B] font-semibold">{currentLabel}</p>
          </div>
        </div>

        <Link
          to="/kitchen"
          className="rounded-lg border border-[#171412]/20 px-3 py-1.5 text-xs font-semibold shrink-0"
        >
          Kitchen
        </Link>
      </header>

      {/* Mobile Slide-Over Hamburger Drawer */}
      {drawerOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col z-10 shadow-2xl">
            <div className="px-4 py-4 border-b border-[#171412]/15 flex items-center justify-between">
              <div>
                <p className="font-editorial text-lg font-bold">{hotel?.name || "Spice"}</p>
                <p className="text-xs text-[#171412]/60">
                  Plan: {subscription?.plan?.name || "Starter"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 border border-[#171412]/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => selectTab(item.id)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold ${
                      active ? "bg-[#C8432B] text-white" : "text-[#171412]/80 hover:bg-[#EFE8DA]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[#171412]/15 space-y-2">
              <Link
                to="/kitchen"
                onClick={() => setDrawerOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#171412]/20 py-2.5 text-xs font-semibold"
              >
                <ChefHat className="h-4 w-4 text-[#C8432B]" /> Open Kitchen Screen
              </Link>
              <Link
                to="/"
                onClick={() => setDrawerOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#171412]/15 py-2 text-xs font-semibold text-[#171412]/75"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Website
              </Link>
              <button
                onClick={logout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#171412] py-2.5 text-xs font-semibold text-[#F6F1E7]"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 min-w-0">
        {message && (
          <div className="no-print max-w-6xl mx-auto mt-4 px-4 sm:px-6">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800">
              {message}
            </div>
          </div>
        )}

        <main className="max-w-6xl mx-auto p-4 sm:p-6">
          {tab !== "overview" && (
            <div className="no-print mb-4">
              <button
                type="button"
                onClick={() => selectTab("overview")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#171412]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#171412] hover:bg-[#EFE8DA]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#C8432B]" /> Back to Overview
              </button>
            </div>
          )}
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-xl bg-white/70 animate-pulse border border-[#171412]/10"
                />
              ))}
            </div>
          ) : (
            <>
              {tab === "overview" && (
                <OverviewTab
                  reports={reports}
                  orders={orders}
                  currency={currency}
                  onGoToOrders={() => selectTab("orders")}
                />
              )}
              {tab === "orders" && (
                <OrdersTab orders={orders} currency={currency} onRefresh={loadAll} notify={notify} />
              )}
              {tab === "tables" && <TablesTab tables={tables} onReload={loadAll} notify={notify} />}
              {tab === "menu" && (
                <MenuTab
                  categories={categories}
                  items={items}
                  currency={currency}
                  onReload={loadAll}
                  notify={notify}
                />
              )}
              {tab === "staff" && (
                <StaffTab
                  staff={staff}
                  currency={currency}
                  hotel={hotel}
                  onReload={loadAll}
                  notify={notify}
                />
              )}
              {tab === "reports" && <ReportsTab initialReports={reports} currency={currency} />}
              {tab === "settings" && hotel && (
                <SettingsBillingTab
                  hotel={hotel}
                  setHotel={setHotel}
                  payConfig={payConfig}
                  setPayConfig={setPayConfig}
                  onReload={loadAll}
                  notify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
