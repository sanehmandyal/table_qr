import { useState } from "react";
import { apiFetch, isValidPhoneNumber, sanitizePhoneInput } from "../../lib/api";
import { Building2, CheckCircle2, Clock, Percent, QrCode, Store, Upload } from "lucide-react";

function ToggleSwitch({ checked, onChange, label, hint }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#171412]/12 bg-[#F6F1E7]/50 px-3.5 py-2.5 text-left hover:bg-[#EFE8DA]/60 transition"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#171412]">{label}</p>
        {hint && <p className="text-[11px] text-[#171412]/60 mt-0.5">{hint}</p>}
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-emerald-600" : "bg-[#171412]/25"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </span>
    </button>
  );
}

const inputCls =
  "w-full rounded-xl border border-[#171412]/20 bg-[#F6F1E7]/35 px-3.5 py-2.5 text-sm text-[#171412] placeholder:text-[#171412]/40 focus:border-[#C8432B] focus:bg-white focus:outline-none transition";

const labelCls = "block text-[11px] font-semibold uppercase tracking-wider text-[#171412]/65 mb-1.5";

export function SettingsBillingTab({ hotel, setHotel, onReload, notify }) {
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingQr, setSavingQr] = useState(false);

  async function saveHotelSettings(e) {
    e.preventDefault();
    if (hotel.phone && !isValidPhoneNumber(hotel.phone)) {
      notify("Enter a valid 10 to 15 digit contact number.");
      return;
    }
    setSavingProfile(true);
    const { ok, data } = await apiFetch("/api/manager/hotel", {
      method: "PATCH",
      body: JSON.stringify({
        name: hotel.name,
        email: hotel.email,
        phone: hotel.phone || "",
        address: hotel.address || "",
        websiteUrl: hotel.websiteUrl || "",
        openingHours: hotel.openingHours || "09:00",
        closingHours: hotel.closingHours || "23:00",
        description: hotel.description || "",
        timezone: hotel.timezone || "Asia/Kolkata",
        currency: hotel.currency || "INR",
        taxPercent: Number(hotel.taxPercent || 0),
        serviceChargePercent: Number(hotel.serviceChargePercent || 0),
        isAcceptingOrders: hotel.isAcceptingOrders !== false,
      }),
    });
    setSavingProfile(false);
    if (!ok) notify(data.error || "Could not save settings");
    else {
      notify("Restaurant profile & tax settings saved.");
      onReload();
    }
  }

  async function uploadBrandImage(e, kind) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const { ok, data } = await apiFetch(`/api/manager/hotel/logo?kind=${kind}`, {
      method: "POST",
      body: fd,
    });
    if (!ok) notify(data.error || "Upload failed");
    else {
      notify(
        kind === "cover"
          ? "Cover image updated."
          : kind === "payment_qr"
          ? "Cafe payment QR uploaded."
          : "Restaurant logo updated."
      );
      onReload();
    }
  }

  async function savePaymentQrSettings(e) {
    e.preventDefault();
    setSavingQr(true);
    const { ok, data } = await apiFetch("/api/manager/hotel", {
      method: "PATCH",
      body: JSON.stringify({
        upiId: hotel.upiId || "",
        qrPaymentEnabled: Boolean(hotel.qrPaymentEnabled),
      }),
    });
    setSavingQr(false);
    if (!ok) notify(data.error || "Could not save payment QR settings");
    else {
      notify("Cafe Payment QR settings saved.");
      onReload();
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
      {/* Restaurant Profile & Tax Configuration */}
      <form
        onSubmit={saveHotelSettings}
        className="lg:col-span-7 rounded-2xl bg-white border border-[#171412]/12 shadow-sm p-4 sm:p-6 space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#171412]/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F6F1E7] flex items-center justify-center shrink-0">
              <Store className="h-4 w-4 text-[#C8432B]" />
            </div>
            <div>
              <h3 className="font-editorial text-lg sm:text-xl font-bold leading-tight">
                Restaurant Profile &amp; Taxes
              </h3>
              <p className="text-xs text-[#171412]/60">Shown on your customer menu and printed bills.</p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              hotel.isAcceptingOrders !== false
                ? "bg-emerald-50 text-emerald-700"
                : "bg-rose-50 text-rose-700"
            }`}
          >
            {hotel.isAcceptingOrders !== false ? "Open for Orders" : "Paused"}
          </span>
        </div>

        <ToggleSwitch
          checked={hotel.isAcceptingOrders !== false}
          onChange={(val) => setHotel({ ...hotel, isAcceptingOrders: val })}
          label="Accepting Customer Orders"
          hint="Turn off temporarily if the kitchen is full or closed."
        />

        {/* Branding Upload */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-dashed border-[#171412]/20 bg-[#F6F1E7]/35 p-3 flex items-center gap-3">
            {hotel.logoUrl ? (
              <img src={hotel.logoUrl} alt="Logo" className="h-12 w-12 rounded-xl object-cover shrink-0 border border-[#171412]/10" />
            ) : (
              <div className="h-12 w-12 rounded-xl bg-[#EFE8DA] flex items-center justify-center text-[10px] font-bold text-[#171412]/60 shrink-0">
                LOGO
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171412]">Restaurant Logo</p>
              <label className="mt-1 text-xs font-semibold cursor-pointer inline-flex items-center gap-1 text-[#C8432B] hover:underline">
                <Upload className="h-3.5 w-3.5" /> {hotel.logoUrl ? "Replace Logo" : "Upload Logo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => uploadBrandImage(e, "logo")} />
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-dashed border-[#171412]/20 bg-[#F6F1E7]/35 p-3 flex items-center gap-3">
            {hotel.coverImageUrl ? (
              <img src={hotel.coverImageUrl} alt="Cover" className="h-12 w-16 rounded-xl object-cover shrink-0 border border-[#171412]/10" />
            ) : (
              <div className="h-12 w-16 rounded-xl bg-[#EFE8DA] flex items-center justify-center text-[10px] font-bold text-[#171412]/60 shrink-0">
                COVER
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171412]">Menu Banner</p>
              <label className="mt-1 text-xs font-semibold cursor-pointer inline-flex items-center gap-1 text-[#C8432B] hover:underline">
                <Upload className="h-3.5 w-3.5" /> {hotel.coverImageUrl ? "Replace Cover" : "Upload Cover"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => uploadBrandImage(e, "cover")} />
              </label>
            </div>
          </div>
        </div>

        {/* Contact & Location */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#171412]/75">
            <Building2 className="h-3.5 w-3.5 text-[#B08D57]" /> Contact &amp; Details
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Restaurant Name</label>
              <input
                type="text"
                required
                value={hotel.name || ""}
                onChange={(e) => setHotel({ ...hotel, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Contact Email</label>
              <input
                type="email"
                required
                value={hotel.email || ""}
                onChange={(e) => setHotel({ ...hotel, email: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Contact Number</label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={18}
                value={hotel.phone || ""}
                onChange={(e) => setHotel({ ...hotel, phone: sanitizePhoneInput(e.target.value) })}
                placeholder="+91 98765 43210"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Website URL</label>
              <input
                type="url"
                value={hotel.websiteUrl || ""}
                onChange={(e) => setHotel({ ...hotel, websiteUrl: e.target.value })}
                placeholder="https://spicerestaurant.in"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Address</label>
            <input
              type="text"
              value={hotel.address || ""}
              onChange={(e) => setHotel({ ...hotel, address: e.target.value })}
              placeholder="MG Road, Bengaluru"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Welcome Note / Description</label>
            <textarea
              rows={2}
              value={hotel.description || ""}
              onChange={(e) => setHotel({ ...hotel, description: e.target.value })}
              placeholder="Authentic regional cuisine served fresh at your table."
              className={inputCls}
            />
          </div>
        </div>

        {/* Hours & Currency */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#171412]/75">
            <Clock className="h-3.5 w-3.5 text-[#B08D57]" /> Hours &amp; Region
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Opens</label>
                <input
                  type="time"
                  value={hotel.openingHours || "09:00"}
                  onChange={(e) => setHotel({ ...hotel, openingHours: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Closes</label>
                <input
                  type="time"
                  value={hotel.closingHours || "23:00"}
                  onChange={(e) => setHotel({ ...hotel, closingHours: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Currency</label>
                <select
                  value={hotel.currency || "INR"}
                  onChange={(e) => setHotel({ ...hotel, currency: e.target.value })}
                  className={`${inputCls} bg-white`}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AED">AED</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Timezone</label>
                <input
                  type="text"
                  value={hotel.timezone || "Asia/Kolkata"}
                  onChange={(e) => setHotel({ ...hotel, timezone: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Taxes */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#171412]/75">
            <Percent className="h-3.5 w-3.5 text-[#B08D57]" /> Taxes &amp; Charges
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>GST / Tax %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={hotel.taxPercent ?? 5}
                onChange={(e) => setHotel({ ...hotel, taxPercent: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Service Charge %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="30"
                value={hotel.serviceChargePercent ?? 0}
                onChange={(e) => setHotel({ ...hotel, serviceChargePercent: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="w-full rounded-xl bg-[#171412] py-3 text-sm font-semibold text-white hover:bg-[#C8432B] transition disabled:opacity-60"
        >
          {savingProfile ? "Saving..." : "Save Profile & Tax Settings"}
        </button>
      </form>

      {/* Cafe Direct Payment QR */}
      <form
        onSubmit={savePaymentQrSettings}
        className="lg:col-span-5 rounded-2xl bg-white border border-[#171412]/12 shadow-sm p-4 sm:p-6 space-y-4 h-fit min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#171412]/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F6F1E7] flex items-center justify-center shrink-0">
              <QrCode className="h-4 w-4 text-[#C8432B]" />
            </div>
            <div>
              <h3 className="font-editorial text-lg sm:text-xl font-bold leading-tight">
                Cafe Payment QR
              </h3>
              <p className="text-xs text-[#171412]/60">Direct UPI / QR payment to your cafe.</p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              hotel.qrPaymentEnabled && (hotel.paymentQrUrl || hotel.upiId)
                ? "bg-emerald-50 text-emerald-700"
                : "bg-[#EFE8DA] text-[#171412]/70"
            }`}
          >
            {hotel.qrPaymentEnabled && (hotel.paymentQrUrl || hotel.upiId) ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" /> Active
              </>
            ) : (
              "Not Enabled"
            )}
          </span>
        </div>

        <p className="text-xs text-[#171412]/70 leading-relaxed">
          Upload your cafe&apos;s UPI / Bank QR (GPay, PhonePe, Paytm, BharatPe). Customers can scan or pay directly from their table bill or checkout.
        </p>

        <div className="rounded-2xl border border-dashed border-[#171412]/25 p-5 flex flex-col items-center gap-3 bg-[#F6F1E7]/50">
          {hotel.paymentQrUrl ? (
            <img
              src={hotel.paymentQrUrl}
              alt="Cafe Payment QR"
              className="h-44 w-44 rounded-xl object-contain bg-white p-2 border border-[#171412]/10 shadow-sm"
            />
          ) : (
            <div className="h-36 w-36 rounded-xl bg-white border border-[#171412]/10 flex flex-col items-center justify-center text-xs text-[#171412]/60">
              <QrCode className="h-9 w-9 mb-1.5 text-[#B08D57]" />
              No QR uploaded
            </div>
          )}
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#C8432B] px-4 py-2 text-xs font-semibold text-[#C8432B] hover:bg-[#C8432B]/5 transition">
            <Upload className="h-3.5 w-3.5" />{" "}
            {hotel.paymentQrUrl ? "Change Payment QR" : "Upload Cafe Payment QR"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => uploadBrandImage(e, "payment_qr")}
            />
          </label>
        </div>

        <div>
          <label className={labelCls}>Cafe UPI ID (optional)</label>
          <input
            type="text"
            placeholder="e.g. spicecafe@okicici"
            value={hotel.upiId || ""}
            onChange={(e) => setHotel({ ...hotel, upiId: e.target.value })}
            className={inputCls}
          />
        </div>

        <ToggleSwitch
          checked={Boolean(hotel.qrPaymentEnabled)}
          onChange={(val) => setHotel({ ...hotel, qrPaymentEnabled: val })}
          label="Enable Direct QR Payment"
          hint="Show this QR to customers at checkout and on their table bill."
        />

        <button
          type="submit"
          disabled={savingQr}
          className="w-full rounded-xl bg-[#C8432B] py-3 text-sm font-semibold text-white hover:bg-[#b03823] transition disabled:opacity-60"
        >
          {savingQr ? "Saving..." : "Save Payment QR Settings"}
        </button>
      </form>
    </div>
  );
}
