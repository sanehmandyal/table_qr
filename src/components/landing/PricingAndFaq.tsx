"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";

const PLANS = [
  {
    name: "Starter",
    monthly: 999,
    yearly: 9990,
    tables: "Up to 15 tables",
    staff: "Up to 5 staff accounts",
    highlight: false,
  },
  {
    name: "Growth",
    monthly: 2499,
    yearly: 24990,
    tables: "Up to 50 tables",
    staff: "Up to 15 staff accounts",
    highlight: true,
  },
  {
    name: "Enterprise",
    monthly: 5999,
    yearly: 59990,
    tables: "Up to 200 tables",
    staff: "Up to 50 staff accounts",
    highlight: false,
  },
];

const FAQS = [
  [
    "Do guests need to download an app or create an account?",
    "No. Guests scan the table QR with their phone camera and order immediately in their browser.",
  ],
  [
    "Where does customer food payment money go?",
    "Directly to your hotel's own Razorpay account. Subscription fees are billed separately.",
  ],
  [
    "How do you block fake orders from photographed QR codes?",
    "Staff open a table session when guests sit down and close it after payment. Closed tables reject all orders.",
  ],
  [
    "What happens when a subscription expires?",
    "Your hotel enters read-only mode so historical orders and reports stay intact, while new QR ordering pauses until renewed.",
  ],
];

export function PricingAndFaq() {
  const [yearly, setYearly] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <>
      <section id="pricing" className="py-24 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="text-center max-w-xl mx-auto">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-500">
            Transparent SaaS Pricing
          </span>
          <h2 className="font-display text-4xl sm:text-5xl font-bold mt-2">
            Start With a 14-Day Free Trial
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2">
            Zero commission on your food orders. Cancel anytime.
          </p>

          {/* Animated Monthly / Yearly Switch */}
          <div className="mt-6 inline-flex rounded-2xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
            {(
              [
                ["Monthly", false],
                ["Yearly (2 months free)", true],
              ] as const
            ).map(([label, isYearly]) => {
              const active = yearly === isYearly;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setYearly(isYearly)}
                  className={`relative px-4 py-2 text-xs font-semibold rounded-xl transition-colors ${
                    active ? "text-zinc-950" : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="billing-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 28 }}
                      className="absolute inset-0 rounded-xl bg-amber-500"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={`rounded-3xl p-7 border flex flex-col justify-between transition ${
                p.highlight
                  ? "border-amber-500 bg-gradient-to-b from-amber-500/10 to-transparent shadow-[0_20px_60px_-20px_rgba(217,155,38,0.3)]"
                  : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#16161A]"
              }`}
            >
              <div>
                <h3 className="font-display text-2xl font-bold">{p.name}</h3>
                <p className="mt-3 font-mono-num text-3xl font-extrabold">
                  ₹{(yearly ? p.yearly : p.monthly).toLocaleString("en-IN")}
                  <span className="text-sm font-normal text-zinc-500">
                    /{yearly ? "yr" : "mo"}
                  </span>
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-zinc-600 dark:text-zinc-300">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-amber-500" /> {p.tables}
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-amber-500" /> {p.staff}
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-amber-500" /> Direct hotel Razorpay payouts
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-amber-500" /> Kitchen display &amp; CSV reports
                  </li>
                </ul>
              </div>
              <Link
                href="/register"
                className={`mt-8 block text-center rounded-xl py-3 text-sm font-bold transition ${
                  p.highlight
                    ? "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                    : "bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-zinc-800"
                }`}
              >
                Start Free Trial
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="py-20 px-4 sm:px-6 max-w-3xl mx-auto">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-center mb-10">
          Frequently Asked Questions
        </h2>
        <div className="space-y-3">
          {FAQS.map(([q, a], idx) => {
            const open = openFaq === idx;
            return (
              <div
                key={q}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#16161A] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left font-semibold text-sm sm:text-base"
                >
                  {q}
                  <ChevronDown
                    className={`h-4 w-4 text-amber-500 transition-transform ${
                      open ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {open && (
                  <p className="px-5 pb-4 text-sm text-zinc-600 dark:text-zinc-400">{a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
