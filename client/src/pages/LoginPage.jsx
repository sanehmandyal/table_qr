import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, APP_NAME } from "../lib/api";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { ok, status, data } = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (!ok) {
      setError(data.error || `Sign in failed (${status}).`);
      setLoading(false);
      return;
    }
    navigate(data.redirectTo || "/dashboard");
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#F6F1E7] text-[#171412] paper-grain px-4 py-12">
      <Link to="/" className="font-editorial text-2xl font-bold mb-8">
        {APP_NAME}
      </Link>

      <div className="w-full max-w-md rounded-2xl bg-white p-8 border border-[#171412]/15 shadow-sm">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8432B] hover:underline mb-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
        </Link>
        <div className="flex items-center gap-2 mb-1">
          <Lock className="h-4 w-4 text-[#C8432B]" />
          <h1 className="font-editorial text-2xl font-bold">Staff &amp; Admin Sign In</h1>
        </div>
        <p className="text-sm text-[#171412]/70 mb-6">
          Sign in to your Hotel Manager, Kitchen Display, or Super Admin console.
        </p>

        {error && (
          <div className="mb-4 rounded-lg border border-[#C8432B]/40 bg-[#C8432B]/10 px-3.5 py-2.5 text-sm text-[#C8432B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@hotel.com"
              className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C8432B] px-4 py-3 text-sm font-semibold text-[#F6F1E7] hover:bg-[#b03823] disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#171412]/70">
          New hotel or restaurant?{" "}
          <Link to="/register" className="font-semibold text-[#C8432B] hover:underline">
            Start 14-day free trial
          </Link>
        </p>
      </div>
    </div>
  );
}
