import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

export default function PrivacyPolicyPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-12 prose prose-slate">
      <Link href="/" className="text-sm text-emerald-600 no-underline">← Back to {APP_NAME}</Link>
      <h1 className="text-3xl font-bold mt-4">Privacy Policy (Draft for Legal Review)</h1>
      <p className="text-sm text-slate-500">Last updated: December 2026</p>
      <p>
        {APP_NAME} provides multi-tenant QR table ordering software for hotels and restaurants. We
        collect only the information needed to operate the service: hotel account details, staff
        login emails, menu/order records, and encrypted payment gateway identifiers.
      </p>
      <h2 className="text-xl font-semibold mt-6">1. Guest Ordering Data</h2>
      <p>
        Guests scanning table QR codes do not create accounts or log in. Order items and optional
        kitchen notes are stored solely to fulfill the table&apos;s order for that hotel.
      </p>
      <h2 className="text-xl font-semibold mt-6">2. Data Isolation & Security</h2>
      <p>
        Each hotel&apos;s data is logically isolated using PostgreSQL Row Level Security. Hotel
        payment secrets are encrypted at rest using AES-256-GCM.
      </p>
    </main>
  );
}
