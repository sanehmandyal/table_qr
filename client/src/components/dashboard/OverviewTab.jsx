import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "../../lib/api";
import { CheckCircle2, Clock, Flame, IndianRupee, ShoppingBag, Users } from "lucide-react";

export function OverviewTab({ reports, orders, currency, onGoToOrders }) {
  const s = reports?.summary || {};
  const series = reports?.dailySeries || [];
  const topItems = reports?.topItems || [];

  const cards = [
    { label: "Orders Today", value: s.todayOrdersCount ?? 0, icon: ShoppingBag, tone: "text-[#171412]" },
    { label: "Pending", value: s.pendingOrdersCount ?? 0, icon: Clock, tone: "text-[#C8432B]" },
    { label: "Preparing", value: s.preparingOrdersCount ?? 0, icon: Flame, tone: "text-[#B08D57]" },
    { label: "Completed", value: s.completedOrdersCount ?? 0, icon: CheckCircle2, tone: "text-emerald-700" },
    {
      label: "Today's Revenue",
      value: formatMoney(s.todaySalesPaise || 0, currency),
      icon: IndianRupee,
      tone: "text-[#171412]",
    },
    {
      label: "Tables (Active / Free)",
      value: `${s.activeTablesCount ?? 0} / ${s.availableTablesCount ?? 0}`,
      icon: Users,
      tone: "text-[#171412]",
    },
  ];

  return (
    <div className="space-y-6 min-w-0">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-xl bg-white border border-[#171412]/15 p-3.5 sm:p-4 min-w-0">
              <div className="flex items-center justify-between gap-1 text-xs text-[#171412]/60">
                <span className="truncate">{c.label}</span>
                <Icon className="h-4 w-4 text-[#B08D57] shrink-0" />
              </div>
              <p className={`font-mono-num text-lg sm:text-xl font-bold mt-2 truncate ${c.tone}`}>{c.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-8 rounded-xl bg-white border border-[#171412]/15 p-4 sm:p-5 min-w-0 overflow-hidden">
          <h3 className="font-bold text-sm mb-4">Sales Overview</h3>
          {series.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[#171412]/50">
              No completed orders in this period yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series}>
                  <defs>
                    <linearGradient id="spiceAmber" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C8432B" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#C8432B" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" fontSize={11} stroke="#78716c" />
                  <YAxis fontSize={11} stroke="#78716c" />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="revenueRupees"
                    name="Sales"
                    stroke="#C8432B"
                    strokeWidth={2}
                    fill="url(#spiceAmber)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl bg-white border border-[#171412]/15 p-5">
          <h3 className="font-bold text-sm mb-4">Popular Food Items</h3>
          {topItems.length === 0 ? (
            <p className="text-sm text-[#171412]/50">No dish sales recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {topItems.slice(0, 6).map((item) => (
                <div key={item.name} className="flex items-center justify-between text-sm border-b border-[#171412]/10 pb-2">
                  <span className="truncate pr-2 font-medium">{item.name}</span>
                  <span className="font-mono-num text-xs text-[#171412]/70 shrink-0">
                    {item.quantity} sold • {formatMoney(item.revenuePaise, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl bg-white border border-[#171412]/15 p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-sm">Recent Orders</h3>
          <button onClick={onGoToOrders} className="text-xs font-semibold text-[#C8432B] hover:underline">
            Manage All Orders →
          </button>
        </div>
        {orders.length === 0 ? (
          <p className="text-sm text-[#171412]/50">No orders yet. Open a table session and scan a QR code to test.</p>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="sm:hidden space-y-2.5">
              {orders.slice(0, 8).map((o) => (
                <div key={o.id} className="rounded-lg bg-[#F6F1E7] p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-mono-num font-bold">
                      #{o.orderNumber} • {o.table?.name || "Table"}
                    </p>
                    <p className="text-[#171412]/65 uppercase mt-0.5">
                      {o.status} • {o.paymentMethod} ({o.paymentStatus})
                    </p>
                  </div>
                  <span className="font-mono-num font-bold text-sm">
                    {formatMoney(o.totalPaise, currency)}
                  </span>
                </div>
              ))}
            </div>

            {/* Tablet / Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-[#171412]/60 border-b border-[#171412]/15">
                  <tr>
                    <th className="py-2 pr-4">Order</th>
                    <th className="py-2 pr-4">Table</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Payment</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171412]/10">
                  {orders.slice(0, 8).map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-4 font-mono-num font-semibold">#{o.orderNumber}</td>
                      <td className="py-2.5 pr-4">{o.table?.name || "Table"}</td>
                      <td className="py-2.5 pr-4 uppercase text-xs font-semibold">{o.status}</td>
                      <td className="py-2.5 pr-4 text-xs">
                        {o.paymentMethod} ({o.paymentStatus})
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-semibold">
                        {formatMoney(o.totalPaise, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
