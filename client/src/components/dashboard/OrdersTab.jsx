import { useState } from "react";
import { apiFetch, formatMoney } from "../../lib/api";
import { FileText, Printer, X } from "lucide-react";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "pending", label: "Pending" },
  { id: "preparing", label: "Preparing" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

export function OrdersTab({ orders, currency, onRefresh, notify }) {
  const [filter, setFilter] = useState("all");
  const [invoice, setInvoice] = useState(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const filtered = orders.filter((o) => {
    if (filter === "today") return new Date(o.createdAt).toISOString().startsWith(todayStr);
    if (filter === "pending") return ["received", "accepted"].includes(o.status);
    if (filter === "preparing") return o.status === "preparing";
    if (filter === "completed") return ["ready", "served", "completed"].includes(o.status);
    if (filter === "cancelled") return ["rejected", "cancelled"].includes(o.status);
    return true;
  });

  async function updateOrder(orderId, payload) {
    const { ok, data } = await apiFetch(`/api/staff/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    if (!ok) notify(data.error || "Could not update order");
    else onRefresh();
  }

  async function rejectOrder(orderId) {
    const reason = window.prompt("Reason for rejecting/cancelling order:");
    if (!reason) return;
    await updateOrder(orderId, { status: "rejected", rejectionReason: reason });
  }

  async function applyDiscount(orderId) {
    const val = window.prompt("Enter discount amount in rupees (e.g. 50):");
    if (val === null) return;
    const paise = Math.max(0, Math.round(Number(val) * 100));
    await updateOrder(orderId, { discountPaise: paise });
  }

  async function openInvoice(orderId) {
    const { ok, data } = await apiFetch(`/api/staff/orders/${orderId}/invoice`);
    if (ok) setInvoice(data);
    else notify(data.error || "Could not load invoice");
  }

  const nextStatusMap = {
    received: { label: "Accept", status: "accepted" },
    accepted: { label: "Start Preparing", status: "preparing" },
    preparing: { label: "Mark Ready", status: "ready" },
    ready: { label: "Mark Served", status: "served" },
    served: { label: "Complete Order", status: "completed" },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Live Orders</h2>
        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                filter === f.id
                  ? "bg-[#171412] text-[#F6F1E7] border-[#171412]"
                  : "bg-white text-[#171412]/70 border-[#171412]/20"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white border border-[#171412]/15 p-10 text-center text-sm text-[#171412]/60">
          No orders match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ord) => {
            const nextStep = nextStatusMap[ord.status];
            return (
              <div key={ord.id} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono-num font-bold text-base">#{ord.orderNumber}</span>
                    <span className="ml-2 font-semibold text-sm">• {ord.table?.name}</span>
                    <p className="text-xs text-[#171412]/55">{new Date(ord.createdAt).toLocaleString()}</p>
                  </div>
                  <span className="rounded-full bg-[#EFE8DA] px-3 py-1 text-xs font-bold uppercase">
                    {ord.status === "received" ? "New Order" : ord.status}
                  </span>
                </div>

                <ul className="text-sm space-y-1 border-t border-b border-[#171412]/10 py-2.5">
                  {ord.items?.map((i) => (
                    <li key={i._id || i.id} className="flex justify-between">
                      <span>
                        <span className="font-semibold">{i.quantity}x</span> {i.itemName}{" "}
                        {i.variantName ? `(${i.variantName})` : ""}
                        {i.notes && <span className="block text-xs text-[#C8432B]">Note: {i.notes}</span>}
                      </span>
                      <span className="font-mono-num text-xs">{formatMoney(i.lineTotalPaise, currency)}</span>
                    </li>
                  ))}
                </ul>

                {ord.customerNotes && (
                  <p className="text-xs text-[#C8432B]">Order Note: {ord.customerNotes}</p>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="font-mono-num font-bold">
                    Total: {formatMoney(ord.totalPaise, currency)}
                  </span>
                  <span className="text-xs font-medium text-[#171412]/65">
                    {ord.paymentMethod.toUpperCase()} • {ord.paymentStatus.toUpperCase()}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {nextStep && (
                    <button
                      onClick={() => updateOrder(ord.id, { status: nextStep.status })}
                      className="rounded-lg bg-[#171412] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {nextStep.label}
                    </button>
                  )}
                  {ord.paymentStatus !== "paid" && (
                    <>
                      <button
                        onClick={() => updateOrder(ord.id, { paymentStatus: "paid", paymentMethod: "counter" })}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Mark Paid (Counter)
                      </button>
                      <button
                        onClick={() => updateOrder(ord.id, { paymentStatus: "paid", paymentMethod: "cash" })}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Paid Cash
                      </button>
                      <button
                        onClick={() => applyDiscount(ord.id)}
                        className="rounded-lg border border-[#171412]/20 px-3 py-1.5 text-xs font-semibold"
                      >
                        Discount
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => openInvoice(ord.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#171412]/20 bg-[#F6F1E7] px-3 py-1.5 text-xs font-semibold hover:bg-[#EFE8DA]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#C8432B]" /> Generate Bill
                  </button>
                  {["received", "accepted"].includes(ord.status) && (
                    <button
                      onClick={() => rejectOrder(ord.id)}
                      className="rounded-lg bg-[#C8432B]/10 text-[#C8432B] px-3 py-1.5 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="no-print flex items-center justify-between border-b pb-3">
              <h3 className="font-bold">Tax Invoice</h3>
              <button onClick={() => setInvoice(null)}><X className="h-5 w-5" /></button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="text-center border-b pb-3">
                {invoice.hotel?.logoUrl && (
                  <img src={invoice.hotel.logoUrl} alt="Logo" className="h-12 w-12 mx-auto rounded-lg object-cover mb-2" />
                )}
                <h4 className="font-editorial text-xl font-bold">{invoice.hotel?.name}</h4>
                {invoice.hotel?.address && <p className="text-xs text-[#171412]/70">{invoice.hotel.address}</p>}
                {invoice.hotel?.phone && <p className="text-xs text-[#171412]/70">{invoice.hotel.phone}</p>}
              </div>

              <div className="flex justify-between text-xs text-[#171412]/75">
                <span>Invoice: <strong>{invoice.invoiceNumber}</strong></span>
                <span>Order #{invoice.order.orderNumber} • {invoice.table?.name}</span>
              </div>

              <div className="border-t border-b py-2 space-y-1.5">
                {invoice.items.map((it) => (
                  <div key={it._id} className="flex justify-between text-xs">
                    <span>{it.quantity}x {it.itemName}</span>
                    <span className="font-mono-num">{formatMoney(it.lineTotalPaise, currency)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-mono-num">{formatMoney(invoice.order.subtotalPaise, currency)}</span></div>
                <div className="flex justify-between"><span>GST / Tax ({invoice.hotel?.taxPercent}%)</span><span className="font-mono-num">{formatMoney(invoice.order.taxPaise, currency)}</span></div>
                {invoice.order.serviceChargePaise > 0 && (
                  <div className="flex justify-between"><span>Service Charge</span><span className="font-mono-num">{formatMoney(invoice.order.serviceChargePaise, currency)}</span></div>
                )}
                {invoice.order.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="font-mono-num">-{formatMoney(invoice.order.discountPaise, currency)}</span></div>
                )}
                <div className="flex justify-between font-bold text-sm pt-2 border-t">
                  <span>Total Payable</span>
                  <span className="font-mono-num">{formatMoney(invoice.order.totalPaise, currency)}</span>
                </div>
                <p className="text-xs text-[#171412]/60 pt-1">
                  Payment: {invoice.order.paymentMethod.toUpperCase()} ({invoice.order.paymentStatus.toUpperCase()})
                </p>
              </div>
            </div>

            <button
              onClick={() => window.print()}
              className="no-print w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#171412] py-2.5 text-xs font-semibold text-white"
            >
              <Printer className="h-4 w-4" /> Print / Save PDF Invoice
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
