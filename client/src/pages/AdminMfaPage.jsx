import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export function AdminMfaPage() {
  const navigate = useNavigate();
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      const { ok, status, data } = await apiFetch("/api/auth/mfa");
      if (status === 401 || status === 403) {
        navigate("/login");
        return;
      }
      if (ok && data.qrDataUrl) setQrDataUrl(data.qrDataUrl);
      setLoading(false);
    }
    init();
  }, [navigate]);

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    const { ok, data } = await apiFetch("/api/auth/mfa", {
      method: "POST",
      body: JSON.stringify({ code: code.trim() }),
    });
    if (!ok) {
      setError(data.error || "Invalid 6-digit code.");
      return;
    }
    navigate("/admin");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E7] px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 border border-[#171412]/15 shadow-sm">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8432B] hover:underline mb-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
        </Link>
        <div className="flex items-center gap-2 text-[#171412] font-semibold mb-2">
          <ShieldCheck className="h-5 w-5 text-[#C8432B]" />
          <h1>Super Admin Two-Factor Authentication</h1>
        </div>
        <p className="text-sm text-[#171412]/70 mb-6">
          Super Admin access requires a verified 6-digit authenticator code (AAL2).
        </p>

        {loading ? (
          <p className="text-sm text-[#171412]/60">Loading 2FA status...</p>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            {qrDataUrl && (
              <div className="rounded-xl border border-[#171412]/15 p-4 bg-[#F6F1E7] text-center">
                <p className="text-xs text-[#171412]/70 mb-3">
                  Scan this QR code with Google Authenticator or 1Password:
                </p>
                <img src={qrDataUrl} alt="2FA QR Code" className="mx-auto h-40 w-40" />
              </div>
            )}
            {error && (
              <div className="rounded-lg bg-[#C8432B]/10 border border-[#C8432B]/30 px-3 py-2 text-sm text-[#C8432B]">
                {error}
              </div>
            )}
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-lg border border-[#171412]/25 px-3.5 py-2.5 text-center text-lg tracking-widest font-mono-num"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#C8432B] px-4 py-2.5 text-sm font-semibold text-[#F6F1E7]"
            >
              Verify &amp; Continue
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
