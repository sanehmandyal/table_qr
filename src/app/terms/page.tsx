import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

export default function TermsPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-12 prose prose-slate">
      <Link href="/" className="text-sm text-emerald-600 no-underline">← Back to {APP_NAME}</Link>
      <h1 className="text-3xl font-bold mt-4">Terms of Service (Draft for Legal Review)</h1>
      <p className="text-sm text-slate-500">Last updated: December 2026</p>
      <p>
        By creating a hotel account on {APP_NAME}, you agree to use the platform solely for lawful
        hospitality and dining operations.
      </p>
      <h2 className="text-xl font-semibold mt-6">1. Subscriptions & Account Access</h2>
      <p>
        Accounts begin with a free trial period. If a subscription expires, your hotel&apos;s
        historical data and reports remain accessible in read-only mode, while new QR ordering is
        paused until renewal.
      </p>
      <h2 className="text-xl font-semibold mt-6">2. Food Payments</h2>
      <p>
        Online food payments are processed directly through each hotel&apos;s configured Razorpay
        account. {APP_NAME} is not a party to food transactions between guests and hotels.
      </p>
    </main>
  );
}
