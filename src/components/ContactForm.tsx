"use client";

import { useState } from "react";
import { isValidPhoneNumber, sanitizePhoneInput } from "@/lib/security/phone";

export function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", hotelName: "", phone: "", message: "" });
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errMsg, setErrMsg] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.phone.trim() && !isValidPhoneNumber(form.phone)) {
      setErrMsg("Please enter a valid 10 to 15 digit phone number.");
      setStatus("error");
      return;
    }
    setStatus("sending");
    setErrMsg("");
    try {
      const res = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrMsg(data.error || `Could not send message (${res.status}).`);
        setStatus("error");
        return;
      }
      setStatus("sent");
      setForm({ name: "", email: "", hotelName: "", phone: "", message: "" });
    } catch {
      setErrMsg("Network error. Please try again.");
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-emerald-900">
        <p className="font-semibold">Demo request received!</p>
        <p className="text-sm mt-1">Our team will contact you shortly.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {status === "error" && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">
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
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
        />
        <input
          type="email"
          required
          placeholder="Work Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          placeholder="Hotel / Restaurant Name"
          value={form.hotelName}
          onChange={(e) => setForm({ ...form, hotelName: e.target.value })}
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
        />
        <input
          type="tel"
          inputMode="tel"
          maxLength={18}
          placeholder="Phone Number"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
        />
      </div>
      <textarea
        required
        rows={3}
        placeholder="Tell us about your tables and setup..."
        value={form.message}
        onChange={(e) => setForm({ ...form, message: e.target.value })}
        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
      />
      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {status === "sending" ? "Sending..." : "Book Demo"}
      </button>
    </form>
  );
}
