import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, formatMoney } from "../lib/api";
import { ArrowLeft, LogOut, ShieldCheck } from "lucide-react";

export function AdminPage() {
  const navigate = useNavigate();
  const [hotels, setHotels] = useState([]);
  const [plans, setPlans] = useState([]);
  const [stats, setStats] = useState({ totalHotels: 0, activeHotels: 0, totalOrders: 0 });
  const [audits, setAudits] = useState([]);

  const loadAdmin = useCallback(async () => {
    const { ok, status, data } = await apiFetch("/api/admin/hotels");
    if (status === 401) {
      navigate("/login");
      return;
    }
    if (status === 403) {
      navigate("/admin/mfa");
      return;
    }
    if (ok) {
      setHotels(data.hotels || []);
      setPlans(data.plans || []);
      setStats(data.stats || { totalHotels: 0, activeHotels: 0, totalOrders: 0 });
      setAudits(data.audits || []);
    }
  }, [navigate]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  async function setHotelStatus(hotelId, status) {
    await apiFetch("/api/admin/hotels", {
      method: "PATCH",
      body: JSON.stringify({ hotelId, status }),
    });
    loadAdmin();
  }

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    navigate("/login");
  }

  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#171412]">
      <header className="bg-[#171412] text-[#F6F1E7] px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            aria-label="Go back"
            title="Back"
            className="inline-flex items-center justify-center rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-5 w-5 text-[#B08D57] shrink-0" />
            <h1 className="font-editorial font-bold text-base sm:text-lg truncate">Super Admin Console (2FA Verified)</h1>
          </div>
        </div>
        <button
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3.5 py-2 text-xs font-semibold"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-white border border-[#171412]/15 p-4">
            <p className="text-xs text-[#171412]/60">Total Hotels</p>
            <p className="font-mono-num text-2xl font-bold mt-1">{stats.totalHotels}</p>
          </div>
          <div className="rounded-xl bg-white border border-[#171412]/15 p-4">
            <p className="text-xs text-[#171412]/60">Active Hotels</p>
            <p className="font-mono-num text-2xl font-bold mt-1">{stats.activeHotels}</p>
          </div>
          <div className="rounded-xl bg-white border border-[#171412]/15 p-4">
            <p className="text-xs text-[#171412]/60">Platform Orders</p>
            <p className="font-mono-num text-2xl font-bold mt-1">{stats.totalOrders}</p>
          </div>
        </div>

        <section className="rounded-xl bg-white border border-[#171412]/15 p-5">
          <h2 className="font-bold text-base mb-4">Registered Hotels</h2>
          <div className="space-y-3">
            {hotels.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                <div>
                  <p className="font-semibold text-sm">{h.name}</p>
                  <p className="text-xs text-[#171412]/60">
                    {h.email} • Plan: {h.subscription?.plan?.name || "None"} ({h.subscription?.status || "N/A"})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#EFE8DA] px-2.5 py-0.5 text-xs font-semibold uppercase">
                    {h.status}
                  </span>
                  {h.status !== "active" ? (
                    <button
                      onClick={() => setHotelStatus(h.id, "active")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve / Activate
                    </button>
                  ) : (
                    <button
                      onClick={() => setHotelStatus(h.id, "suspended")}
                      className="rounded-lg bg-[#C8432B] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl bg-white border border-[#171412]/15 p-5">
            <h2 className="font-bold text-base mb-3">Subscription Plans</h2>
            <div className="space-y-2">
              {plans.map((p) => (
                <div key={p._id} className="flex justify-between text-sm border-b pb-2">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-[#171412]/70">
                    {formatMoney(p.priceMonthlyPaise)}/mo • {p.maxTables} tables / {p.maxStaff} staff
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#171412]/15 p-5">
            <h2 className="font-bold text-base mb-3">Recent Audit Logs</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {audits.map((a) => (
                <div key={a._id} className="flex justify-between text-xs border-b pb-1.5">
                  <span className="font-mono-num">{a.action}</span>
                  <span className="text-[#171412]/60">{new Date(a.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
