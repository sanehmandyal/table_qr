import { useState } from "react";
import { apiFetch } from "../../lib/api";
import { Edit2, Plus, Printer, RefreshCw, Trash2, X } from "lucide-react";

export function TablesTab({ tables, onReload, notify }) {
  const [form, setForm] = useState({ tableNumber: "", capacity: 4 });
  const [qrPreview, setQrPreview] = useState(null);
  const [qrSheet, setQrSheet] = useState(null);

  async function createTable(e) {
    e.preventDefault();
    const num = form.tableNumber.trim();
    const displayName = /^\d+$/.test(num) ? `Table ${num.padStart(2, "0")}` : num;
    const { ok, data } = await apiFetch("/api/manager/tables", {
      method: "POST",
      body: JSON.stringify({
        name: displayName,
        tableNumber: num,
        capacity: Number(form.capacity || 4),
      }),
    });
    if (!ok) notify(data.error || "Could not create table");
    else {
      setForm({ tableNumber: "", capacity: 4 });
      onReload();
    }
  }

  async function editTable(table) {
    const name = window.prompt("Table name:", table.name);
    if (!name) return;
    const cap = window.prompt("Seating capacity:", String(table.capacity || 4));
    const { ok, data } = await apiFetch(`/api/manager/tables/${table.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: name.trim(), capacity: Number(cap || 4) }),
    });
    if (!ok) notify(data.error);
    else onReload();
  }

  async function deleteTable(tableId) {
    if (!window.confirm("Delete this table?")) return;
    const { ok, data } = await apiFetch(`/api/manager/tables/${tableId}`, { method: "DELETE" });
    if (!ok) notify(data.error || "Could not delete table");
    else onReload();
  }

  async function toggleTableSession(tableId, action) {
    const { ok, data } = await apiFetch("/api/staff/sessions", {
      method: "POST",
      body: JSON.stringify({ tableId, action }),
    });
    if (!ok) notify(data.error || "Action failed");
    else {
      notify(action === "open" ? "Table session opened" : "Table session closed");
      onReload();
    }
  }

  async function regenerateQr(tableId) {
    const { ok } = await apiFetch(`/api/manager/tables/${tableId}`, {
      method: "PATCH",
      body: JSON.stringify({ regenerateQr: true }),
    });
    if (ok) {
      notify("QR code regenerated. Old QR links are now invalid.");
      onReload();
    }
  }

  async function viewQr(tableId) {
    const { ok, data } = await apiFetch(`/api/manager/tables/${tableId}/qr`);
    if (ok) setQrPreview(data);
  }

  async function openPrintableSheet() {
    const { ok, data } = await apiFetch("/api/manager/tables/qr-sheet");
    if (ok) setQrSheet(data);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 bg-white rounded-xl border border-[#171412]/15 p-4">
        <form onSubmit={createTable} className="grid grid-cols-1 sm:flex sm:flex-wrap gap-3 items-stretch sm:items-end flex-1">
          <div className="grid grid-cols-2 sm:flex gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
                Table No.
              </label>
              <input
                type="text"
                required
                value={form.tableNumber}
                onChange={(e) => setForm({ ...form, tableNumber: e.target.value })}
                placeholder="e.g. 01 or VIP-1"
                className="w-full sm:w-36 rounded-lg border border-[#171412]/25 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
                Seats (Capacity)
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                placeholder="4"
                className="w-full sm:w-28 rounded-lg border border-[#171412]/25 px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>
          <button className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#C8432B] px-5 py-2.5 sm:py-2 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> Add Table
          </button>
        </form>

        <button
          onClick={openPrintableSheet}
          className="w-full lg:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[#171412] px-4 py-2.5 sm:py-2 text-xs font-semibold text-white shrink-0"
        >
          <Printer className="h-4 w-4" /> Print All Tables QR Sheet
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tables.map((t) => (
          <div key={t.id} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold">{t.name}</h3>
                <p className="text-xs text-[#171412]/60">{t.capacity || 4} seats</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  t.activeSession ? "bg-emerald-100 text-emerald-800" : "bg-[#EFE8DA]"
                }`}
              >
                {t.activeSession ? "Session Open" : "Available"}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {t.activeSession ? (
                <button
                  onClick={() => toggleTableSession(t.id, "close")}
                  className="rounded-lg bg-[#C8432B] px-3 py-1.5 text-xs font-semibold text-white"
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
                className="rounded-lg border border-[#171412]/20 px-3 py-1.5 text-xs font-semibold"
              >
                QR Code
              </button>
              <button
                onClick={() => regenerateQr(t.id)}
                title="Regenerate QR Token"
                className="rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => editTable(t)}
                title="Edit Table"
                className="rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => deleteTable(t.id)}
                title="Delete Table"
                className="rounded-lg border border-[#171412]/20 px-2.5 py-1.5 text-xs text-[#C8432B]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Single QR Preview */}
      {qrPreview && (
        <div className="rounded-xl bg-white border border-[#171412]/15 p-6 max-w-sm text-center space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-lg">{qrPreview.tableName}</h3>
            <button onClick={() => setQrPreview(null)}><X className="h-4 w-4" /></button>
          </div>
          <img src={qrPreview.dataUrl} alt="Table QR" className="mx-auto h-56 w-56" />
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B08D57]">
            Scan to View Menu &amp; Order
          </p>
          <a
            href={qrPreview.url}
            target="_blank"
            rel="noreferrer"
            className="block text-xs text-[#C8432B] underline break-all"
          >
            {qrPreview.url}
          </a>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={qrPreview.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-[#171412] px-4 py-2 text-xs font-semibold text-white"
            >
              Open Menu
            </a>
            <a
              href={qrPreview.dataUrl}
              download={`${qrPreview.tableName}-qr.png`}
              className="rounded-lg bg-[#C8432B] px-4 py-2 text-xs font-semibold text-white"
            >
              Download PNG
            </a>
            <button
              onClick={() => window.print()}
              className="rounded-lg border border-[#171412]/20 px-4 py-2 text-xs font-semibold"
            >
              Print
            </button>
          </div>
        </div>
      )}

      {/* Printable All-Tables QR Sheet */}
      {qrSheet && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="no-print flex items-center justify-between border-b pb-3">
              <h3 className="font-editorial text-xl font-bold">
                Printable QR Sheet — {qrSheet.hotel?.name}
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#171412] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Printer className="h-4 w-4" /> Print Sheet
                </button>
                <button onClick={() => setQrSheet(null)} className="rounded-lg border px-3 py-2 text-xs">
                  Close
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {qrSheet.tables.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border-2 border-[#171412] p-4 text-center space-y-2 break-inside-avoid"
                >
                  {qrSheet.hotel?.logoUrl && (
                    <img
                      src={qrSheet.hotel.logoUrl}
                      alt="Logo"
                      className="h-8 w-8 mx-auto rounded object-cover"
                    />
                  )}
                  <p className="font-editorial font-bold text-base">{qrSheet.hotel?.name}</p>
                  <p className="text-xs font-bold uppercase tracking-widest text-[#C8432B]">
                    {t.name}
                  </p>
                  <img src={t.dataUrl} alt={t.name} className="h-36 w-36 mx-auto" />
                  <p className="text-[11px] font-semibold">Scan to View Menu &amp; Order</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
