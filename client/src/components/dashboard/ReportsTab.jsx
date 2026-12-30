import { useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch, formatMoney } from "../../lib/api";
import { Download, Printer } from "lucide-react";

export function ReportsTab({ initialReports, currency }) {
  const [reports, setReports] = useState(initialReports);
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);

  async function applyFilter(e) {
    e.preventDefault();
    setLoading(true);
    const { ok, data } = await apiFetch(`/api/manager/reports?from=${from}&to=${to}`);
    setLoading(false);
    if (ok) setReports(data);
  }

  const s = reports?.summary || {};
  const categoryBreakdown = reports?.categoryBreakdown || [];
  const paymentBreakdown = reports?.paymentBreakdown || [];
  const tableStats = reports?.tableStats || [];
  const topItems = reports?.topItems || [];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4">
        <form onSubmit={applyFilter} className="grid grid-cols-1 sm:flex sm:flex-wrap items-end gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-[#171412]/70 mb-1">From Date</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-lg border border-[#171412]/25 bg-white px-3 py-2 sm:py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#171412]/70 mb-1">To Date</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-[#171412]/25 bg-white px-3 py-2 sm:py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[#C8432B] px-4 py-2 sm:py-1.5 text-xs font-semibold text-white"
          >
            {loading ? "Loading..." : "Apply Filter"}
          </button>
        </form>

        <div className="flex gap-2">
          <a
            href={`/api/manager/reports?format=csv&from=${from}&to=${to}`}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#171412] px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <button
            onClick={() => window.print()}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#171412]/25 bg-white px-4 py-2 text-xs font-semibold"
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          ["Daily Sales", formatMoney(s.todaySalesPaise || 0, currency)],
          ["Weekly Sales", formatMoney(s.weeklySalesPaise || 0, currency)],
          ["Monthly Sales", formatMoney(s.monthlySalesPaise || 0, currency)],
          ["Total Orders", s.orderCount ?? 0],
          ["Avg Order Value", formatMoney(s.averageOrderValuePaise || 0, currency)],
          ["Cancelled", s.cancelledOrdersCount ?? 0],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl bg-white border border-[#171412]/15 p-4">
            <p className="text-xs text-[#171412]/60">{label}</p>
            <p className="font-mono-num text-lg font-bold mt-1">{val}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-[#171412]/15 p-5">
          <h3 className="font-bold text-sm mb-4">Category-Wise Sales</h3>
          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-[#171412]/50">No category sales in selected range.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryBreakdown.map((c) => ({ ...c, rupees: Math.round(c.revenuePaise / 100) }))}>
                  <XAxis dataKey="category" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="rupees" name="Sales" fill="#B08D57" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white border border-[#171412]/15 p-5 space-y-4">
          <h3 className="font-bold text-sm">Payment Method Breakdown</h3>
          {paymentBreakdown.length === 0 ? (
            <p className="text-sm text-[#171412]/50">No payments recorded.</p>
          ) : (
            <div className="space-y-2">
              {paymentBreakdown.map((p) => (
                <div key={p.method} className="flex justify-between text-sm border-b pb-2">
                  <span className="uppercase font-medium">{p.method}</span>
                  <span className="font-mono-num">
                    {p.count} orders • {formatMoney(p.revenuePaise, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <h3 className="font-bold text-sm pt-2">Most Ordered Items</h3>
          <div className="space-y-1.5">
            {topItems.slice(0, 5).map((t) => (
              <div key={t.name} className="flex justify-between text-xs">
                <span>{t.name} ({t.quantity})</span>
                <span className="font-mono-num font-semibold">{formatMoney(t.revenuePaise, currency)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white border border-[#171412]/15 p-5">
        <h3 className="font-bold text-sm mb-3">Table-Wise Order Statistics</h3>
        {tableStats.length === 0 ? (
          <p className="text-sm text-[#171412]/50">No table statistics yet.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {tableStats.map((ts) => (
              <div key={ts.tableName} className="rounded-lg bg-[#F6F1E7] p-3">
                <p className="font-bold text-sm">{ts.tableName}</p>
                <p className="text-xs text-[#171412]/70 mt-1">
                  {ts.orders} orders • {formatMoney(ts.revenuePaise, currency)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
