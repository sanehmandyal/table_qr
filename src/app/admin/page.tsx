"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/constants";
import { ShieldCheck, LogOut } from "lucide-react";

interface AdminHotel {
  id: string;
  name: string;
  email: string;
  status: "pending" | "active" | "suspended";
  created_at: string;
  subscription?: { status: string; plan?: { name: string } } | null;
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [plans, setPlans] = useState<
    Array<{ id: string; name: string; price_monthly_paise: number; max_tables: number; max_staff: number }>
  >([]);
  const [stats, setStats] = useState({ totalHotels: 0, activeHotels: 0, totalOrders: 0 });
  const [audits, setAudits] = useState<Array<{ id: string; action: string; actor_role: string; created_at: string }>>([]);

  const loadAdmin = useCallback(async () => {
    const res = await fetch("/api/admin/hotels", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    if (res.status === 403) {
      router.push("/admin/mfa");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setHotels(data.hotels || []);
      setPlans(data.plans || []);
      setStats(data.stats || { totalHotels: 0, activeHotels: 0, totalOrders: 0 });
      setAudits(data.audits || []);
    }
  }, [router]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  async function setHotelStatus(hotelId: string, status: "active" | "suspended") {
    await fetch("/api/admin/hotels", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotelId, status }),
    });
    loadAdmin();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-950 text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h1 className="font-bold text-lg">Super Admin Console (2FA Verified)</h1>
        </div>
        <button
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Hotels</p>
            <p className="text-2xl font-bold mt-1">{stats.totalHotels}</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Active Hotels</p>
            <p className="text-2xl font-bold mt-1">{stats.activeHotels}</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Platform Orders</p>
            <p className="text-2xl font-bold mt-1">{stats.totalOrders}</p>
          </div>
        </div>

        <section className="rounded-2xl bg-white border border-slate-200 p-5">
          <h2 className="font-bold text-base mb-4">Registered Hotels</h2>
          <div className="space-y-3">
            {hotels.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3"
              >
                <div>
                  <p className="font-semibold text-sm text-slate-900">{h.name}</p>
                  <p className="text-xs text-slate-500">
                    {h.email} • Plan: {h.subscription?.plan?.name || "None"} ({h.subscription?.status || "N/A"})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase">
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
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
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
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <h2 className="font-bold text-base mb-3">Subscription Plans</h2>
            <div className="space-y-2">
              {plans.map((p) => (
                <div key={p.id} className="flex justify-between text-sm border-b border-slate-100 pb-2">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-slate-600">
                    {formatMoney(p.price_monthly_paise)}/mo • {p.max_tables} tables / {p.max_staff} staff
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <h2 className="font-bold text-base mb-3">Recent Security Audit Logs</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {audits.map((a) => (
                <div key={a.id} className="flex justify-between text-xs border-b border-slate-100 pb-1.5">
                  <span className="font-mono text-slate-800">{a.action}</span>
                  <span className="text-slate-500">{new Date(a.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
