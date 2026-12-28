"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export default function SuperAdminMfaPage() {
  const router = useRouter();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function initMfa() {
      const res = await fetch("/api/auth/mfa", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.push("/login");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.qrDataUrl) {
        setQrDataUrl(data.qrDataUrl);
      } else if (!res.ok) {
        setError(data.error || "Could not initialize 2FA.");
      }
      setLoading(false);
    }
    initMfa();
  }, [router]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Invalid 6-digit code. Please try again.");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 text-emerald-700 font-semibold mb-2">
          <ShieldCheck className="h-5 w-5" />
          <h1>Super Admin Two-Factor Authentication</h1>
        </div>
        <p className="text-sm text-slate-600 mb-6">
          Super Admin access requires a verified 6-digit authenticator code (AAL2).
        </p>

        {loading ? (
          <p className="text-sm text-slate-500">Loading 2FA status...</p>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            {qrDataUrl && (
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50 text-center">
                <p className="text-xs text-slate-600 mb-3">
                  Scan this QR code with Google Authenticator or 1Password:
                </p>
                <img src={qrDataUrl} alt="2FA QR Code" className="mx-auto h-40 w-40" />
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                6-Digit Authenticator Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center text-lg tracking-widest font-mono focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition"
            >
              Verify & Continue to Admin Console
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
