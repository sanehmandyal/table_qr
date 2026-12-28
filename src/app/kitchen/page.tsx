"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/constants";
import type { Order } from "@/lib/types";
import { Bell, Check, LogOut, Printer, RefreshCw, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";

interface WaiterCall {
  id: string;
  call_type: "waiter" | "bill";
  status: string;
  created_at: string;
  table?: { name: string };
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Browser autoplay policy may block before first tap
  }
}

export default function KitchenDisplayPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [calls, setCalls] = useState<WaiterCall[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [connected, setConnected] = useState(true);
  const lastSyncRef = useRef<string | null>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());

  const fetchOrders = useCallback(async (since?: string) => {
    try {
      const url = since ? `/api/staff/orders?since=${encodeURIComponent(since)}` : "/api/staff/orders";
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setConnected(true);
        const firstLoad = lastSyncRef.current === null;
        lastSyncRef.current = data.serverTime;
        const incomingOrders = (data.orders || []) as Order[];
        const incomingCalls = (data.waiterCalls || []) as WaiterCall[];

        let hasNew = false;
        for (const o of incomingOrders) {
          if (!knownIdsRef.current.has(o.id)) {
            knownIdsRef.current.add(o.id);
            if (!firstLoad && o.status === "received") hasNew = true;
          }
        }
        for (const c of incomingCalls) {
          if (!knownIdsRef.current.has(c.id)) {
            knownIdsRef.current.add(c.id);
            if (!firstLoad) hasNew = true;
          }
        }
        if (hasNew && soundEnabled) playChime();

        setCalls(incomingCalls);
        if (since) {
          setOrders((prev) => {
            const map = new Map(prev.map((o) => [o.id, o]));
            for (const incoming of incomingOrders) {
              map.set(incoming.id, incoming);
            }
            return [...map.values()].sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            );
          });
        } else {
          setOrders(incomingOrders);
        }
      }
    } catch {
      setConnected(false);
    }
  }, [router, soundEnabled]);

  useEffect(() => {
    fetchOrders();
    const timer = setInterval(() => {
      fetchOrders(lastSyncRef.current || undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [fetchOrders]);

  async function updateStatus(orderId: string, status: string) {
    await fetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    fetchOrders();
  }

  async function ackCall(callId: string) {
    await fetch(`/api/staff/orders/${callId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledgeCallId: callId }),
    });
    fetchOrders();
  }

  function handlePrint(order: Order) {
    setPrintOrder(order);
    setTimeout(() => window.print(), 100);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const activeOrders = orders.filter((o) =>
    ["received", "accepted", "preparing", "ready"].includes(o.status)
  );

  const nextAction: Record<string, { label: string; next: string; color: string }> = {
    received: { label: "Accept Order", next: "accepted", color: "bg-blue-600 hover:bg-blue-700" },
    accepted: { label: "Start Preparing", next: "preparing", color: "bg-amber-600 hover:bg-amber-700" },
    preparing: { label: "Mark Ready", next: "ready", color: "bg-emerald-600 hover:bg-emerald-700" },
    ready: { label: "Mark Served", next: "served", color: "bg-slate-800 hover:bg-slate-900" },
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Top Bar */}
      <header className="no-print flex flex-wrap items-center justify-between gap-3 bg-slate-950 px-6 py-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Kitchen Display</h1>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              connected ? "bg-emerald-900/60 text-emerald-300" : "bg-rose-900/60 text-rose-300"
            }`}
          >
            {connected ? "Live Connected" : "Reconnecting..."}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setSoundEnabled((s) => !s);
              playChime();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold"
          >
            <Volume2 className="h-4 w-4 text-emerald-400" />
            {soundEnabled ? "Sound On" : "Sound Off"}
          </button>
          <button
            onClick={() => fetchOrders()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" /> Sync
          </button>
          <button
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-rose-300"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </header>

      {/* Waiter / Bill Alerts */}
      {calls.length > 0 && (
        <div className="no-print bg-amber-500 text-slate-950 px-6 py-3 flex flex-wrap gap-3 items-center">
          <Bell className="h-5 w-5 shrink-0" />
          {calls.map((c) => (
            <button
              key={c.id}
              onClick={() => ackCall(c.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-950 text-white px-4 py-2 text-sm font-bold"
            >
              {c.table?.name}: {c.call_type === "bill" ? "Bill Requested" : "Calling Waiter"}
              <Check className="h-4 w-4 text-emerald-400" />
            </button>
          ))}
        </div>
      )}

      {/* Orders Grid (Large Tablet Cards) */}
      <main className="no-print p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {activeOrders.length === 0 ? (
          <div className="col-span-full text-center py-20 text-slate-400 text-xl">
            No active kitchen orders right now.
          </div>
        ) : (
          activeOrders.map((order) => {
            const action = nextAction[order.status];
            return (
              <div
                key={order.id}
                className="rounded-2xl bg-slate-800 border border-slate-700 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-3">
                    <div>
                      <span className="text-2xl font-extrabold text-white">
                        #{order.order_number}
                      </span>
                      <span className="ml-3 rounded-lg bg-slate-700 px-3 py-1 text-base font-bold text-emerald-300">
                        {order.table?.name || "Table"}
                      </span>
                    </div>
                    <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-1 rounded-md bg-slate-700 text-slate-200">
                      {order.status}
                    </span>
                  </div>

                  <ul className="mt-4 space-y-2.5">
                    {order.items?.map((item) => (
                      <li key={item.id} className="text-lg">
                        <span className="font-bold text-emerald-400 mr-2">{item.quantity}x</span>
                        <span className="font-semibold">{item.item_name}</span>
                        {item.variant_name && (
                          <span className="text-sm text-slate-300 ml-1">({item.variant_name})</span>
                        )}
                        {item.addons_json?.length > 0 && (
                          <p className="text-sm text-slate-300 ml-7">
                            + {item.addons_json.map((a) => a.name).join(", ")}
                          </p>
                        )}
                        {item.notes && (
                          <p className="text-sm font-semibold text-amber-300 ml-7">
                            Note: {item.notes}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-700 space-y-3">
                  <div className="flex items-center justify-between text-sm text-slate-300">
                    <span>{new Date(order.created_at).toLocaleTimeString()}</span>
                    <span>
                      {formatMoney(order.total_paise)} • {order.payment_status.toUpperCase()}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    {action && (
                      <button
                        onClick={() => updateStatus(order.id, action.next)}
                        className={`flex-1 rounded-xl py-4 text-lg font-bold text-white transition ${action.color}`}
                      >
                        {action.label}
                      </button>
                    )}
                    <button
                      onClick={() => handlePrint(order)}
                      title="Print Thermal Ticket"
                      className="rounded-xl bg-slate-700 hover:bg-slate-600 px-4 py-4 text-white"
                    >
                      <Printer className="h-6 w-6" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </main>

      {/* Thermal Printer 80mm Ticket */}
      {printOrder && (
        <div className="hidden print-only p-4 text-black font-mono text-xs max-w-[80mm] mx-auto">
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <p className="text-base font-bold">KITCHEN TICKET #{printOrder.order_number}</p>
            <p className="text-sm font-bold">{printOrder.table?.name}</p>
            <p>{new Date(printOrder.created_at).toLocaleString()}</p>
          </div>
          <div className="space-y-1 border-b border-dashed border-black pb-2 mb-2">
            {printOrder.items?.map((i) => (
              <div key={i.id}>
                <p className="font-bold">
                  {i.quantity}x {i.item_name} {i.variant_name ? `(${i.variant_name})` : ""}
                </p>
                {i.notes && <p className="pl-3">** {i.notes}</p>}
              </div>
            ))}
          </div>
          <p className="text-right font-bold">Total: {formatMoney(printOrder.total_paise)}</p>
        </div>
      )}
    </div>
  );
}
