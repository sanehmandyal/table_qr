import { Component, Suspense, lazy, useState } from "react";
import { Link } from "react-router-dom";
import { APP_NAME } from "../lib/api";
import { ContactForm } from "../components/ContactForm";
import { Menu, X } from "lucide-react";

const HeroEditorial3D = lazy(() =>
  import("../components/HeroEditorial3D").then((m) => ({ default: m.HeroEditorial3D }))
);

class HeroErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-[400px] sm:h-[460px] w-full rounded-2xl border border-[#171412]/15 bg-[#EDE5D5] p-8 flex flex-col justify-center items-center text-center">
          <p className="font-editorial text-2xl font-semibold">Table 04 • Brass QR Stand</p>
          <p className="text-sm text-[#171412]/70 mt-2">
            Scan at the table. Orders reach your kitchen instantly.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#171412] paper-grain selection:bg-[#C8432B] selection:text-[#F6F1E7]">
      <header className="border-b border-[#171412]/15 bg-[#F6F1E7]/95 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-baseline gap-2">
            <span className="font-editorial text-2xl font-bold tracking-tight">{APP_NAME}</span>
            <span className="hidden sm:inline text-[11px] uppercase tracking-[0.2em] text-[#B08D57] font-semibold">
              Table QR
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#171412]/75">
            <a href="#pricing" className="hover:text-[#C8432B] transition-colors">
              Pricing
            </a>
            <a href="#contact" className="hover:text-[#C8432B] transition-colors">
              Book Demo
            </a>
            <Link to="/privacy" className="hover:text-[#C8432B] transition-colors">
              Privacy
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-4">
            <Link to="/login" className="text-sm font-semibold text-[#171412]/80 hover:text-[#171412]">
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-[#171412] px-4 py-2 text-sm font-semibold text-[#F6F1E7] hover:bg-[#C8432B] transition-colors"
            >
              Start Free Trial
            </Link>
          </div>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center rounded-lg border border-[#171412]/20 p-2 text-[#171412]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Hamburger Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#171412]/15 bg-[#F6F1E7] px-4 py-4 space-y-3">
            <a
              href="#pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium border-b border-[#171412]/10"
            >
              Pricing
            </a>
            <a
              href="#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium border-b border-[#171412]/10"
            >
              Book Demo
            </a>
            <Link
              to="/privacy"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium border-b border-[#171412]/10"
            >
              Privacy Policy
            </Link>
            <div className="flex flex-col gap-2 pt-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center rounded-lg border border-[#171412]/25 py-2.5 text-sm font-semibold"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center rounded-lg bg-[#C8432B] py-2.5 text-sm font-semibold text-[#F6F1E7]"
              >
                Start Free Trial
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-20 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#B08D57]">
                <span>Table 01</span>
                <span className="h-px w-8 bg-[#B08D57]/60" />
                <span>Dinner Service</span>
              </div>

              <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-[-0.02em] leading-[1.05]">
                Orders reach your kitchen before the waiter reaches the table.
              </h1>

              <p className="text-base sm:text-lg text-[#171412]/75 leading-relaxed max-w-xl">
                Built for Indian hotels and busy dining rooms. Guests scan the table stand,
                customize dishes in their browser, and send tickets straight to your kitchen
                screen—while food payments settle into your own Razorpay account.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/register"
                  className="rounded-lg bg-[#C8432B] px-6 py-3.5 text-sm font-semibold text-[#F6F1E7] hover:bg-[#b03823] transition-colors"
                >
                  Start 14-Day Free Trial
                </Link>
                <a
                  href="#contact"
                  className="rounded-lg border border-[#171412]/30 px-6 py-3.5 text-sm font-semibold text-[#171412] hover:border-[#171412] transition-colors"
                >
                  Book a Demo
                </a>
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

            <div className="lg:col-span-6">
              <HeroErrorBoundary>
                <Suspense
                  fallback={
                    <div className="h-[400px] sm:h-[460px] w-full rounded-2xl border border-[#171412]/15 bg-[#EDE5D5] animate-pulse" />
                  }
                >
                  <HeroEditorial3D />
                </Suspense>
              </HeroErrorBoundary>
            </div>
          </div>
        </section>

        <section id="pricing" className="border-t border-[#171412]/15 py-16 px-4 sm:px-6 max-w-6xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B08D57]">
            Table 02 — Plans
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold mt-2 mb-8">
            14-Day Free Trial, Zero Food Commission
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { name: "Starter", price: "₹999/mo", limit: "Up to 15 tables • 5 staff" },
              { name: "Growth", price: "₹2,499/mo", limit: "Up to 50 tables • 15 staff" },
              { name: "Enterprise", price: "₹5,999/mo", limit: "Up to 200 tables • 50 staff" },
            ].map((p) => (
              <div key={p.name} className="rounded-xl border border-[#171412]/20 bg-white p-6 flex flex-col justify-between">
                <div>
                  <h3 className="font-editorial text-2xl font-bold">{p.name}</h3>
                  <p className="font-mono-num text-2xl font-bold mt-2">{p.price}</p>
                  <p className="text-sm text-[#171412]/70 mt-2">{p.limit}</p>
                </div>
                <Link
                  to="/register"
                  className="mt-6 block text-center rounded-lg bg-[#171412] py-2.5 text-sm font-semibold text-[#F6F1E7] hover:bg-[#C8432B]"
                >
                  Start Free Trial
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section id="contact" className="border-t border-[#171412]/15 py-16 px-4 sm:px-6 max-w-2xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B08D57]">
            Table 03 — Contact
          </p>
          <h2 className="font-editorial text-3xl font-semibold mt-2 mb-6">Book a Demo</h2>
          <ContactForm />
        </section>
      </main>

      <footer className="border-t border-[#171412]/15 py-8 px-4 sm:px-6 text-sm text-[#171412]/70">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>© {new Date().getFullYear()} {APP_NAME}</span>
          <div className="flex gap-6">
            <Link to="/privacy" className="hover:text-[#171412]">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-[#171412]">Terms</Link>
            <Link to="/refund-policy" className="hover:text-[#171412]">Refund Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
