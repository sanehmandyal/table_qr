import { Link } from "react-router-dom";
import { APP_NAME } from "../lib/api";

export function LegalPage({ type }) {
  const titles = {
    privacy: "Privacy Policy (Draft for Legal Review)",
    terms: "Terms of Service (Draft for Legal Review)",
    refund: "Refund Policy (Draft for Legal Review)",
  };

  return (
    <main className="min-h-screen bg-[#F6F1E7] text-[#171412] px-4 py-12">
      <div className="max-w-3xl mx-auto">
        <Link to="/" className="text-sm text-[#C8432B] font-semibold">
          ← Back to {APP_NAME}
        </Link>
        <h1 className="font-editorial text-3xl font-bold mt-4">{titles[type]}</h1>
        <p className="text-sm text-[#171412]/60 mt-1 mb-6">Last updated: December 2026</p>
        <div className="space-y-4 text-sm leading-relaxed text-[#171412]/80">
          <p>
            {APP_NAME} provides multi-tenant QR table ordering software for hotels and restaurants.
            Each hotel&apos;s data is isolated by tenant scope (`hotelId`) and encrypted payment keys
            are stored using AES-256-GCM.
          </p>
          <p>
            Online food payments are processed directly through each hotel&apos;s configured
            Razorpay account. SaaS subscription fees are billed separately to the hotel.
          </p>
        </div>
      </div>
    </main>
  );
}
