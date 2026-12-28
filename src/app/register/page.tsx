"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import { isValidPhoneNumber, sanitizePhoneInput } from "@/lib/security/phone";
import { ThemeToggle } from "@/components/theme-toggle";
import { CheckCircle2, QrCode } from "lucide-react";

export default function RegisterHotelPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    hotelName: "",
    managerName: "",
    email: "",
    phone: "",
    password: "",
    planSlug: "starter",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (form.phone.trim() && !isValidPhoneNumber(form.phone)) {
      setError("Please enter a valid 10 to 15 digit mobile number.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register-hotel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Registration failed (${res.status}).`);
        setLoading(false);
        return;
      }
      setSuccess(true);
      setTimeout(() => router.push("/login"), 1500);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#FAF6F0] text-[#141417] dark:bg-[#0E0E10] dark:text-[#FAF6F0] px-4 py-12">
      <div className="w-full max-w-md flex items-center justify-between mb-8">
        <Link href="/" className="flex items-center gap-2.5 font-bold text-lg">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-zinc-950 shadow">
            <QrCode className="h-5 w-5" />
          </span>
          <span className="font-display text-2xl font-bold">{APP_NAME}</span>
        </Link>
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#16161A] p-8 shadow-xl border border-zinc-200 dark:border-amber-500/20">
        <h1 className="font-display text-2xl font-bold">Start Your 14-Day Free Trial</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 mb-6">
          No credit card required. Set up your QR menu and tables in minutes.
        </p>

        {success ? (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-emerald-700 dark:text-emerald-300 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Account created!</p>
              <p>Redirecting you to sign in...</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Hotel / Restaurant Name
              </label>
              <input
                type="text"
                required
                value={form.hotelName}
                onChange={(e) => setForm({ ...form, hotelName: e.target.value })}
                placeholder="Grand Spice Bistro"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Your Full Name
              </label>
              <input
                type="text"
                required
                value={form.managerName}
                onChange={(e) => setForm({ ...form, managerName: e.target.value })}
                placeholder="Aarav Mehta"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="owner@bistro.com"
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Phone
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={18}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Plan
              </label>
              <select
                value={form.planSlug}
                onChange={(e) => setForm({ ...form, planSlug: e.target.value })}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
              >
                <option value="starter">Starter (up to 15 tables, 5 staff)</option>
                <option value="growth">Growth (up to 50 tables, 15 staff)</option>
                <option value="enterprise">Enterprise (up to 200 tables, 50 staff)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 shadow-[0_8px_24px_-6px_rgba(217,155,38,0.45)] transition"
            >
              {loading ? "Creating account..." : "Create Free Trial Account"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-amber-600 dark:text-amber-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
