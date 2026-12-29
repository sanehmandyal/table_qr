import { useState } from "react";
import { apiFetch, isValidPhoneNumber, sanitizePhoneInput } from "../lib/api";

export function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", hotelName: "", phone: "", message: "" });
  const [status, setStatus] = useState("idle");
  const [errMsg, setErrMsg] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (form.phone.trim() && !isValidPhoneNumber(form.phone)) {
      setErrMsg("Please enter a valid 10 to 15 digit phone number.");
      setStatus("error");
      return;
    }
    setStatus("sending");
    setErrMsg("");
    const { ok, data } = await apiFetch("/api/public/contact", {
      method: "POST",
      body: JSON.stringify(form),
    });
    if (!ok) {
      setErrMsg(data.error || "Could not send message.");
      setStatus("error");
      return;
    }
    setStatus("sent");
    setForm({ name: "", email: "", hotelName: "", phone: "", message: "" });
  }

  if (status === "sent") {
    return (
      <div className="rounded-xl border border-[#171412]/20 bg-white p-6">
        <p className="font-semibold text-[#171412]">Demo request received.</p>
        <p className="text-sm text-[#171412]/70 mt-1">Our team will contact you shortly.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {status === "error" && (
        <div className="rounded-lg border border-[#C8432B]/40 bg-[#C8432B]/10 px-3 py-2 text-sm text-[#C8432B]">
          {errMsg}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          required
          placeholder="Your Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="rounded-lg border border-[#171412]/25 bg-white px-3.5 py-2.5 text-sm"
        />
        <input
          type="email"
          required
          placeholder="Work Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="rounded-lg border border-[#171412]/25 bg-white px-3.5 py-2.5 text-sm"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          placeholder="Hotel / Restaurant Name"
          value={form.hotelName}
          onChange={(e) => setForm({ ...form, hotelName: e.target.value })}
          className="rounded-lg border border-[#171412]/25 bg-white px-3.5 py-2.5 text-sm"
        />
        <input
          type="tel"
          inputMode="tel"
          maxLength={18}
          placeholder="Phone Number"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
          className="rounded-lg border border-[#171412]/25 bg-white px-3.5 py-2.5 text-sm"
        />
      </div>
      <textarea
        required
        rows={3}
        placeholder="Tell us about your tables and setup..."
        value={form.message}
        onChange={(e) => setForm({ ...form, message: e.target.value })}
        className="w-full rounded-lg border border-[#171412]/25 bg-white px-3.5 py-2.5 text-sm"
      />
      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-lg bg-[#C8432B] px-6 py-3 text-sm font-semibold text-[#F6F1E7] hover:bg-[#b03823] disabled:opacity-60"
      >
        {status === "sending" ? "Sending..." : "Book Demo"}
      </button>
    </form>
  );
}
