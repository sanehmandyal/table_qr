import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, formatMoney } from "../lib/api";
import { createStaffSocket } from "../lib/socket";
import { ArrowLeft, Bell, Check, LayoutDashboard, LogOut, Menu, Printer, RefreshCw, Volume2, X } from "lucide-react";

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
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
    // Autoplay blocked until first tap
  }
}

export function KitchenPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [calls, setCalls] = useState([]);
  const [viewMode, setViewMode] = useState("active");
  const [menuOpen, setMenuOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [printOrder, setPrintOrder] = useState(null);
  const [connected, setConnected] = useState(false);
  const lastSyncRef = useRef(null);

  const fetchOrders = useCallback(
    async (since) => {
      const url = since ? `/api/staff/orders?since=${encodeURIComponent(since)}` : "/api/staff/orders";
      const { ok, status, data } = await apiFetch(url);
      if (status === 401) {
        navigate("/login");
        return;
      }
      if (ok) {
        lastSyncRef.current = data.serverTime;
        setCalls(data.waiterCalls || []);
        if (since) {
          setOrders((prev) => {
            const map = new Map(prev.map((o) => [o.id, o]));
            for (const incoming of data.orders || []) map.set(incoming.id, incoming);
            return [...map.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          });
        } else {
          setOrders(data.orders || []);
        }
      }
    },
    [navigate]
  );

  useEffect(() => {
    fetchOrders();
    const socket = createStaffSocket();

    socket.on("connect", () => {
      setConnected(true);
      if (lastSyncRef.current) fetchOrders(lastSyncRef.current);
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("order:created", () => {
      if (soundEnabled) playChime();
      fetchOrders(lastSyncRef.current || undefined);
    });
    socket.on("order:updated", () => fetchOrders(lastSyncRef.current || undefined));
    socket.on("waiter:called", () => {
      if (soundEnabled) playChime();
      fetchOrders();
    });
    socket.on("waiter:acknowledged", () => fetchOrders());

    return () => socket.disconnect();
  }, [fetchOrders, soundEnabled]);

  async function updateStatus(orderId, status) {
    await apiFetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    fetchOrders();
  }

  async function ackCall(callId) {
    await apiFetch(`/api/staff/orders/${callId}`, {
      method: "PATCH",
      body: JSON.stringify({ acknowledgeCallId: callId }),
    });
    fetchOrders();
  }

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    navigate("/login");
  }

  const activeOrders = orders.filter((o) =>
    ["received", "accepted", "preparing", "ready"].includes(o.status)
  );
  const completedOrders = orders.filter((o) =>
    ["served", "completed"].includes(o.status)
  );
  const displayedOrders = viewMode === "active" ? activeOrders : completedOrders;

  const nextAction = {
    received: { label: "Accept Order", next: "accepted", color: "bg-blue-600 hover:bg-blue-700" },
    accepted: { label: "Start Preparing", next: "preparing", color: "bg-[#B08D57] hover:opacity-90" },
    preparing: { label: "Mark Ready", next: "ready", color: "bg-emerald-600 hover:bg-emerald-700" },
    ready: { label: "Mark Served", next: "served", color: "bg-zinc-700 hover:bg-zinc-600" },
  };

  return (
    <div className="min-h-screen bg-[#171412] text-[#F6F1E7] overflow-x-hidden">
      <header className="no-print bg-black/40 border-b border-white/10">
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Kitchen menu"
              onClick={() => setMenuOpen((v) => !v)}
              className="md:hidden rounded-lg bg-white/10 p-2 text-white shrink-0"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <h1 className="font-editorial text-lg sm:text-2xl font-bold truncate">
              <span className="sm:hidden">Kitchen</span>
              <span className="hidden sm:inline">Kitchen Display</span>
            </h1>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                connected ? "bg-emerald-900/60 text-emerald-300" : "bg-rose-900/60 text-rose-300"
              }`}
            >
              <span className="sm:hidden">{connected ? "● Live" : "● Offline"}</span>
              <span className="hidden sm:inline">{connected ? "Socket.IO Live" : "Reconnecting..."}</span>
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <div className="inline-flex rounded-lg bg-white/10 p-1 text-xs font-semibold">
              <button
                onClick={() => setViewMode("active")}
                className={`px-3 py-1.5 rounded ${viewMode === "active" ? "bg-[#C8432B] text-white" : "text-white/70"}`}
              >
                Active ({activeOrders.length})
              </button>
              <button
                onClick={() => setViewMode("completed")}
                className={`px-3 py-1.5 rounded ${viewMode === "completed" ? "bg-emerald-600 text-white" : "text-white/70"}`}
              >
                Completed ({completedOrders.length})
              </button>
            </div>
            <button
              onClick={() => {
                setSoundEnabled((s) => !s);
                playChime();
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold"
            >
              <Volume2 className="h-4 w-4 text-[#B08D57]" />
              {soundEnabled ? "Sound On" : "Sound Off"}
            </button>
            <button
              onClick={() => fetchOrders()}
              className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" /> Sync
            </button>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold"
            >
              <LayoutDashboard className="h-4 w-4" /> Dashboard
            </Link>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-rose-300"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-white/10 px-4 py-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setViewMode("active");
                  setMenuOpen(false);
                }}
                className={`py-2 rounded-lg text-xs font-semibold ${viewMode === "active" ? "bg-[#C8432B]" : "bg-white/10"}`}
              >
                Active ({activeOrders.length})
              </button>
              <button
                onClick={() => {
                  setViewMode("completed");
                  setMenuOpen(false);
                }}
                className={`py-2 rounded-lg text-xs font-semibold ${viewMode === "completed" ? "bg-emerald-600" : "bg-white/10"}`}
              >
                Completed ({completedOrders.length})
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setSoundEnabled((s) => !s);
                  playChime();
                }}
                className="py-2 rounded-lg bg-white/10 text-xs font-semibold"
              >
                {soundEnabled ? "Sound On" : "Sound Off"}
              </button>
              <button onClick={() => fetchOrders()} className="py-2 rounded-lg bg-white/10 text-xs font-semibold">
                Sync Orders
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-white/10 text-xs font-semibold"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
              </Link>
              <button onClick={logout} className="py-2 rounded-lg bg-rose-900/60 text-xs font-semibold text-rose-200">
                Sign Out
              </button>
            </div>
          </div>
        )}
      </header>

      {calls.length > 0 && (
        <div className="no-print bg-[#C8432B] text-white px-4 sm:px-6 py-2.5 flex flex-wrap gap-2 items-center">
          <Bell className="h-4 w-4 shrink-0" />
          {calls.map((c) => (
            <button
              key={c.id}
              onClick={() => ackCall(c.id)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#171412] text-white px-3 py-1.5 text-xs sm:text-sm font-bold"
            >
              {c.table?.name}: {c.callType === "bill" ? "Bill Requested" : "Calling Waiter"}
              <Check className="h-4 w-4 text-emerald-400 shrink-0" />
            </button>
          ))}
        </div>
      )}

      <main className="no-print p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {displayedOrders.length === 0 ? (
          <div className="col-span-full text-center py-20 text-white/50 text-xl">
            {viewMode === "active" ? "No active kitchen orders right now." : "No completed orders yet."}
          </div>
        ) : (
          displayedOrders.map((order) => {
            const action = nextAction[order.status];
            return (
              <div
                key={order.id}
                className="rounded-2xl bg-white/5 border border-white/15 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <span className="font-mono-num text-2xl font-extrabold">#{order.orderNumber}</span>
                      <span className="ml-3 rounded bg-[#B08D57]/20 text-[#B08D57] px-2.5 py-1 text-sm font-bold">
                        {order.table?.name || "Table"}
                      </span>
                    </div>
                    <span className="text-xs uppercase font-bold px-2.5 py-1 rounded bg-white/10">
                      {order.status}
                    </span>
                  </div>

                  <ul className="mt-4 space-y-2">
                    {order.items?.map((item) => (
                      <li key={item._id || item.id} className="text-lg">
                        <span className="font-bold text-[#B08D57] mr-2">{item.quantity}x</span>
                        <span className="font-semibold">{item.itemName}</span>
                        {item.variantName && <span className="text-sm text-white/60 ml-1">({item.variantName})</span>}
                        {item.notes && <p className="text-sm text-amber-300 ml-7">Note: {item.notes}</p>}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-3">
                  <div className="flex justify-between text-sm text-white/70">
                    <span>{new Date(order.createdAt).toLocaleTimeString()}</span>
                    <span className="font-mono-num">
                      {formatMoney(order.totalPaise)} • {order.paymentStatus.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {action && (
                      <button
                        onClick={() => updateStatus(order.id, action.next)}
                        className={`flex-1 rounded-xl py-4 text-lg font-bold text-white ${action.color}`}
                      >
                        {action.label}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setPrintOrder(order);
                        setTimeout(() => window.print(), 100);
                      }}
                      className="rounded-xl bg-white/10 px-4 py-4"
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

      {printOrder && (
        <div className="hidden print-only p-4 text-black font-mono text-xs max-w-[80mm] mx-auto">
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <p className="text-base font-bold">KITCHEN TICKET #{printOrder.orderNumber}</p>
            <p className="text-sm font-bold">{printOrder.table?.name}</p>
            <p>{new Date(printOrder.createdAt).toLocaleString()}</p>
          </div>
          {printOrder.items?.map((i) => (
            <div key={i._id || i.id}>
              <p className="font-bold">
                {i.quantity}x {i.itemName} {i.variantName ? `(${i.variantName})` : ""}
              </p>
              {i.notes && <p className="pl-3">** {i.notes}</p>}
            </div>
          ))}
          <p className="text-right font-bold mt-2">Total: {formatMoney(printOrder.totalPaise)}</p>
        </div>
      )}
    </div>
  );
}
