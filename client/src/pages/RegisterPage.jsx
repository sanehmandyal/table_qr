import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, APP_NAME, isValidPhoneNumber, sanitizePhoneInput } from "../lib/api";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

export function RegisterPage() {
  const navigate = useNavigate();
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

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.phone.trim() && !isValidPhoneNumber(form.phone)) {
      setError("Please enter a valid 10 to 15 digit mobile number.");
      return;
    }
    setLoading(true);
    const { ok, status, data } = await apiFetch("/api/auth/register-hotel", {
      method: "POST",
      body: JSON.stringify(form),
    });
    if (!ok) {
      setError(data.error || `Registration failed (${status}).`);
      setLoading(false);
      return;
    }
    setSuccess(true);
    setTimeout(() => navigate("/login"), 1500);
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
        <h1 className="font-editorial text-2xl font-bold">Start Your 14-Day Free Trial</h1>
        <p className="text-sm text-[#171412]/70 mt-1 mb-6">
          No credit card required. Set up your QR menu and tables in minutes.
        </p>

        {success ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-800 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Account created!</p>
              <p>Redirecting you to sign in...</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-[#C8432B]/40 bg-[#C8432B]/10 px-3.5 py-2.5 text-sm text-[#C8432B]">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
                Hotel / Restaurant Name
              </label>
              <input
                type="text"
                required
                value={form.hotelName}
                onChange={(e) => setForm({ ...form, hotelName: e.target.value })}
                placeholder="Grand Spice Bistro"
                className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
                Your Full Name
              </label>
              <input
                type="text"
                required
                value={form.managerName}
                onChange={(e) => setForm({ ...form, managerName: e.target.value })}
                placeholder="Aarav Mehta"
                className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="owner@bistro.com"
                  className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
                  Phone
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={18}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
                Plan
              </label>
              <select
                value={form.planSlug}
                onChange={(e) => setForm({ ...form, planSlug: e.target.value })}
                className="w-full rounded-lg border border-[#171412]/25 bg-white px-3.5 py-2 text-sm"
              >
                <option value="starter">Starter (up to 15 tables, 5 staff)</option>
                <option value="growth">Growth (up to 50 tables, 15 staff)</option>
                <option value="enterprise">Enterprise (up to 200 tables, 50 staff)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#171412]/70 mb-1">
                Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#C8432B] px-4 py-3 text-sm font-semibold text-[#F6F1E7] hover:bg-[#b03823] disabled:opacity-60"
            >
              {loading ? "Creating account..." : "Create Free Trial Account"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-[#171412]/70">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-[#C8432B] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
