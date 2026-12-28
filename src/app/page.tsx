"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

const HeroEditorial3D = dynamic(
  () => import("@/components/landing/HeroEditorial3D").then((m) => m.HeroEditorial3D),
  {
    ssr: false,
    loading: () => (
      <div className="h-[400px] sm:h-[460px] w-full rounded-2xl border border-[#171412]/15 bg-[#EDE5D5] animate-pulse" />
    ),
  }
);

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#171412] font-tight paper-grain selection:bg-[#C8432B] selection:text-[#F6F1E7]">
      {/* Editorial Header */}
      <header className="border-b border-[#171412]/15 bg-[#F6F1E7]/95 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-editorial text-2xl font-bold tracking-tight text-[#171412]">
              {APP_NAME}
            </span>
            <span className="hidden sm:inline text-[11px] uppercase tracking-[0.2em] text-[#B08D57] font-semibold">
              Table QR
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#171412]/75">
            <a href="#story" className="hover:text-[#C8432B] transition-colors">
              How It Works
            </a>
            <a href="#demo" className="hover:text-[#C8432B] transition-colors">
              Live Demo
            </a>
            <a href="#pricing" className="hover:text-[#C8432B] transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="text-sm font-semibold text-[#171412]/80 hover:text-[#171412] transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#171412] px-4 py-2 text-sm font-semibold text-[#F6F1E7] hover:bg-[#C8432B] transition-colors"
            >
              Start Free Trial
            </Link>
          </div>
        </div>
      </header>

      {/* SECTION 1: HERO */}
      <main>
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-20 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-6 space-y-6">
              <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#B08D57]">
                <span>Table 01</span>
                <span className="h-px w-8 bg-[#B08D57]/60" />
                <span>Dinner Service</span>
              </div>

              <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-[-0.02em] leading-[1.05] text-[#171412]">
                Orders reach your kitchen before the waiter reaches the table.
              </h1>

              <p className="text-base sm:text-lg text-[#171412]/75 leading-relaxed max-w-xl">
                Built for Indian hotels and busy dining rooms. Guests scan the table stand,
                customize dishes in their browser, and send tickets straight to your kitchen
                screen—while food payments settle into your own Razorpay account.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  className="rounded-lg bg-[#C8432B] px-6 py-3.5 text-sm font-semibold text-[#F6F1E7] hover:bg-[#b03823] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8432B]"
                >
                  Start 14-Day Free Trial
                </Link>
                <Link
                  href="/login"
                  className="rounded-lg border border-[#171412]/30 px-6 py-3.5 text-sm font-semibold text-[#171412] hover:border-[#171412] transition-colors"
                >
                  Book a Demo
                </Link>
              </div>

              <div className="pt-6 border-t border-[#171412]/15 grid grid-cols-3 gap-4 text-xs text-[#171412]/70">
                <div>
                  <p className="font-semibold text-[#171412]">No Guest App</p>
                  <p className="mt-0.5">Opens in phone camera</p>
                </div>
                <div>
                  <p className="font-semibold text-[#171412]">Session Guard</p>
                  <p className="mt-0.5">Staff open &amp; close tables</p>
                </div>
                <div>
                  <p className="font-semibold text-[#171412]">Direct Payouts</p>
                  <p className="mt-0.5">Your own Razorpay keys</p>
                </div>
              </div>
            </div>

            {/* Right 3D Table Scene */}
            <div className="lg:col-span-6">
              <HeroEditorial3D />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
