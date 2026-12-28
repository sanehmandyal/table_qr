"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowRight, Lock, QrCode } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Sign in failed (${res.status}).`);
        setLoading(false);
        return;
      }
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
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
        <div className="flex items-center gap-2 mb-1">
          <Lock className="h-4 w-4 text-amber-500" />
          <h1 className="font-display text-2xl font-bold">Staff &amp; Admin Sign In</h1>
        </div>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6">
          Sign in to your Hotel Manager, Kitchen Display, or Super Admin console.
        </p>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Work Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@hotel.com"
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 shadow-[0_8px_24px_-6px_rgba(217,155,38,0.45)] transition"
          >
            {loading ? "Signing in..." : "Sign In"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
          New hotel or restaurant?{" "}
          <Link href="/register" className="font-semibold text-amber-600 dark:text-amber-400 hover:underline">
            Start 14-day free trial
          </Link>
        </p>
      </div>
    </div>
  );
}
