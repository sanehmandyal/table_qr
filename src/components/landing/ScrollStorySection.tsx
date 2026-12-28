"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CheckCircle2, ChefHat, QrCode, ShoppingBag, Smartphone, Sparkles } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const STORY_BEATS = [
  {
    step: "01",
    title: "Camera Glides to the Table QR",
    desc: "Each table has an unguessable cryptographic QR stand—activated only when staff open the table session.",
    badge: "Anti-Fake-Order Session",
  },
  {
    step: "02",
    title: "Guest Scans — Instant Menu Opens",
    desc: "No app download, no login wall. The hotel's curated menu loads in under a second even on 3G.",
    badge: "Zero App Friction",
  },
  {
    step: "03",
    title: "Dishes Float Into the Cart",
    desc: "Guests pick variants, add-ons, and kitchen notes while totals and taxes calculate securely on the server.",
    badge: "Server-Verified Pricing",
  },
  {
    step: "04",
    title: "Order Flies to the Kitchen Screen",
    desc: "The kitchen tablet chimes immediately, prints an 80mm ticket, and advances status to Ready.",
    badge: "Live Kitchen Sync",
  },
];

export function ScrollStorySection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeBeat, setActiveBeat] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced || !containerRef.current) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: containerRef.current,
        start: "top center",
        end: "bottom center",
        scrub: true,
        onUpdate: (self) => {
          const idx = Math.min(3, Math.floor(self.progress * 4));
          setActiveBeat(idx);
        },
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="how-it-works"
      ref={containerRef}
      className="py-24 px-4 sm:px-6 max-w-6xl mx-auto"
    >
      <div className="text-center max-w-2xl mx-auto mb-16">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-500">
          The Guest-to-Kitchen Journey
        </span>
        <h2 className="font-display text-4xl sm:text-5xl font-bold mt-2">
          From Table Scan to Ready Plate
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left: Interactive / Scroll-Driven 3D Perspective Stage */}
        <div className="lg:col-span-6">
          <div
            className="relative rounded-3xl border border-amber-500/20 bg-gradient-to-br from-[#191613] to-[#0E0E10] p-8 min-h-[380px] flex flex-col justify-between overflow-hidden shadow-2xl transition-transform duration-700"
            style={{
              transform: `perspective(1000px) rotateY(${activeBeat % 2 === 0 ? "-4deg" : "4deg"}) rotateX(2deg)`,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-xs text-amber-400">
                STEP {STORY_BEATS[activeBeat].step} / 04
              </span>
              <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs text-amber-300">
                {STORY_BEATS[activeBeat].badge}
              </span>
            </div>

            {/* Visual Stage */}
            <div className="my-8 flex items-center justify-center">
              {activeBeat === 0 && (
                <div className="text-center space-y-3 animate-fade-in">
                  <div className="mx-auto h-28 w-28 rounded-2xl border-2 border-amber-400/60 bg-zinc-900 flex items-center justify-center shadow-[0_0_40px_rgba(217,155,38,0.25)]">
                    <QrCode className="h-16 w-16 text-amber-400" />
                  </div>
                  <p className="text-sm text-amber-200 font-medium">Table 4 QR Stand Activated</p>
                </div>
              )}

              {activeBeat === 1 && (
                <div className="w-64 rounded-2xl border border-amber-400/40 bg-zinc-950 p-4 space-y-2 shadow-xl">
                  <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
                    <Smartphone className="h-4 w-4" /> Scanning QR...
                  </div>
                  <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div className="h-full w-3/4 bg-amber-400 rounded-full" />
                  </div>
                  <p className="text-sm font-semibold text-white pt-1">The Aurelia Menu</p>
                  <p className="text-xs text-zinc-400">Starters • Mains • Desserts</p>
                </div>
              )}

              {activeBeat === 2 && (
                <div className="flex items-center gap-4">
                  <div className="rounded-2xl bg-zinc-900 border border-amber-500/30 p-4 text-xs space-y-1 text-white">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    <p className="font-bold">Smoked Butter Chicken</p>
                    <p className="text-amber-300">Note: Extra butter</p>
                  </div>
                  <span className="text-amber-400 font-bold">→</span>
                  <div className="rounded-2xl bg-amber-500 text-zinc-950 p-4 font-bold text-xs flex items-center gap-2 shadow-lg">
                    <ShoppingBag className="h-4 w-4" /> Cart (2)
                  </div>
                </div>
              )}

              {activeBeat === 3 && (
                <div className="w-72 rounded-2xl bg-zinc-900 border border-emerald-500/40 p-5 space-y-3 shadow-[0_0_40px_rgba(16,185,129,0.2)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-zinc-300 font-semibold">
                      <ChefHat className="h-4 w-4 text-amber-400" /> Kitchen #108
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> READY
                    </span>
                  </div>
                  <p className="text-sm text-white font-semibold">Table 4 • 2x Smoked Butter Chicken</p>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              {STORY_BEATS.map((b, i) => (
                <button
                  key={b.step}
                  type="button"
                  onClick={() => setActiveBeat(i)}
                  className={`h-1.5 flex-1 rounded-full transition-all ${
                    i <= activeBeat ? "bg-amber-500" : "bg-zinc-800"
                  }`}
                  aria-label={`Jump to step ${b.step}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: Beat List */}
        <div className="lg:col-span-6 space-y-4">
          {STORY_BEATS.map((beat, idx) => {
            const active = idx === activeBeat;
            return (
              <button
                key={beat.step}
                type="button"
                onClick={() => setActiveBeat(idx)}
                className={`w-full text-left rounded-2xl p-5 border transition-all ${
                  active
                    ? "border-amber-500/50 bg-amber-500/10 dark:bg-amber-500/10 shadow-md"
                    : "border-zinc-200 dark:border-zinc-800 hover:border-amber-500/30"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg ${
                      active
                        ? "bg-amber-500 text-zinc-950"
                        : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    {beat.step}
                  </span>
                  <h3 className="font-bold text-lg">{beat.title}</h3>
                </div>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 pl-11">{beat.desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
