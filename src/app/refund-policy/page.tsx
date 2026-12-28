import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

export default function RefundPolicyPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-12 prose prose-slate">
      <Link href="/" className="text-sm text-emerald-600 no-underline">← Back to {APP_NAME}</Link>
      <h1 className="text-3xl font-bold mt-4">Refund Policy (Draft for Legal Review)</h1>
      <p className="text-sm text-slate-500">Last updated: December 2026</p>
      <h2 className="text-xl font-semibold mt-6">1. SaaS Subscriptions</h2>
      <p>
        Hotels may cancel their monthly or yearly subscription at any time before the next renewal
        date. Refunds for partial billing periods are evaluated on a case-by-case basis within 7
        days of charge.
      </p>
      <h2 className="text-xl font-semibold mt-6">2. Customer Food Orders</h2>
      <p>
        Refunds for food or beverage orders placed at a hotel table are handled directly by the
        respective hotel or restaurant through their Razorpay merchant dashboard.
      </p>
    </main>
  );
}
