"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { BellRing, Check, ChefHat, Plus, ShoppingBag, Smartphone } from "lucide-react";

interface DemoDish {
  id: string;
  name: string;
  price: number;
  tag: string;
}

interface DemoOrder {
  id: number;
  table: string;
  items: Array<{ name: string; qty: number; note?: string }>;
  total: number;
  status: "received" | "accepted" | "preparing" | "ready";
  time: string;
}

const SAMPLE_DISHES: DemoDish[] = [
  { id: "d1", name: "Truffle Paneer Tikka", price: 340, tag: "Veg" },
  { id: "d2", name: "Smoked Butter Chicken", price: 460, tag: "Non-Veg" },
  { id: "d3", name: "Garlic Butter Naan", price: 95, tag: "Veg" },
  { id: "d4", name: "Saffron Mango Lassi", price: 160, tag: "Veg" },
];

export function LiveInteractiveDemo() {
  const [cart, setCart] = useState<Array<{ dish: DemoDish; qty: number }>>([
    { dish: SAMPLE_DISHES[0], qty: 1 },
  ]);
  const [note, setNote] = useState("Less spicy");
  const [orders, setOrders] = useState<DemoOrder[]>([
    {
      id: 101,
      table: "Table 2",
      items: [{ name: "Garlic Butter Naan", qty: 2 }],
      total: 190,
      status: "preparing",
      time: "Just now",
    },
  ]);

  function addDish(dish: DemoDish) {
    setCart((prev) => {
      const ex = prev.find((c) => c.dish.id === dish.id);
      if (ex) return prev.map((c) => (c.dish.id === dish.id ? { ...c, qty: c.qty + 1 } : c));
      return [...prev, { dish, qty: 1 }];
    });
  }

  function placeDemoOrder() {
    if (cart.length === 0) return;
    const total = cart.reduce((s, c) => s + c.dish.price * c.qty, 0);
    const nextId = (orders[0]?.id ?? 101) + 1;
    const newOrder: DemoOrder = {
      id: nextId,
      table: "Table 4 (You)",
      items: cart.map((c) => ({ name: c.dish.name, qty: c.qty, note: note || undefined })),
      total,
      status: "received",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
  }

  function advanceOrder(id: number) {
    const flow: Record<DemoOrder["status"], DemoOrder["status"]> = {
      received: "accepted",
      accepted: "preparing",
      preparing: "ready",
      ready: "ready",
    };
    setOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, status: flow[o.status] } : o))
    );
  }

  const cartTotal = cart.reduce((s, c) => s + c.dish.price * c.qty, 0);

  return (
    <section className="py-24 px-4 sm:px-6 max-w-6xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-semibold text-amber-400">
          Interactive Sample • Demo Hotel (Sample Data)
        </span>
        <h2 className="font-display text-4xl sm:text-5xl font-bold mt-3">
          Try Ordering &amp; Watch the Kitchen Live
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2">
          Add a dish on the guest phone and watch it arrive immediately on the kitchen display.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Guest Phone Mockup */}
        <div className="lg:col-span-5 rounded-3xl border border-zinc-200 dark:border-amber-500/20 bg-white dark:bg-[#16161A] p-5 shadow-xl">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-amber-500" />
              <span className="font-bold text-sm">Demo Hotel — Table 4</span>
            </div>
            <span className="text-xs text-emerald-500 font-semibold">Session Open</span>
          </div>

          <div className="space-y-2.5">
            {SAMPLE_DISHES.map((dish) => (
              <div
                key={dish.id}
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
              >
                <div>
                  <p className="text-sm font-semibold">{dish.name}</p>
                  <p className="text-xs text-zinc-500 font-mono-num">
                    ₹{dish.price} • {dish.tag}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addDish(dish)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 active:scale-95 transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Kitchen note (e.g. Less spicy)"
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={placeDemoOrder}
              className="w-full flex items-center justify-between rounded-xl bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 px-4 py-3 text-sm font-bold disabled:opacity-50 transition"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                Place Sample Order ({cart.reduce((s, c) => s + c.qty, 0)})
              </span>
              <span className="font-mono-num">₹{cartTotal}</span>
            </button>
          </div>
        </div>

        {/* Sample Kitchen Display */}
        <div className="lg:col-span-7 rounded-3xl border border-amber-500/20 bg-[#111114] text-[#FAF6F0] p-6 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-5">
            <div className="flex items-center gap-2.5">
              <ChefHat className="h-5 w-5 text-amber-400" />
              <h3 className="font-bold text-base">Demo Kitchen Screen</h3>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <BellRing className="h-3.5 w-3.5" /> Live Feed
            </span>
          </div>

          <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {orders.map((ord) => (
                <motion.div
                  key={ord.id}
                  initial={{ opacity: 0, y: -16, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-amber-400">#{ord.id}</span>
                      <span className="text-sm font-semibold">{ord.table}</span>
                      <span className="text-xs text-zinc-400">• {ord.time}</span>
                    </div>
                    <p className="text-xs text-zinc-300 mt-1">
                      {ord.items.map((i) => `${i.qty}x ${i.name}`).join(", ")}
                    </p>
                    {ord.items[0]?.note && (
                      <p className="text-xs text-amber-300 mt-0.5">Note: {ord.items[0].note}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-sm font-bold">₹{ord.total}</span>
                    {ord.status === "ready" ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 text-emerald-300 px-3 py-2 text-xs font-bold">
                        <Check className="h-3.5 w-3.5" /> Ready
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => advanceOrder(ord.id)}
                        className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 px-3.5 py-2 text-xs font-bold capitalize transition"
                      >
                        {ord.status === "received"
                          ? "Accept"
                          : ord.status === "accepted"
                          ? "Prepare"
                          : "Mark Ready"}
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
