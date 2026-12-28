"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";

const SAMPLE_SERIES = [
  { day: "Mon", revenue: 18400 },
  { day: "Tue", revenue: 22100 },
  { day: "Wed", revenue: 19800 },
  { day: "Thu", revenue: 27500 },
  { day: "Fri", revenue: 36900 },
  { day: "Sat", revenue: 44200 },
  { day: "Sun", revenue: 41600 },
];

export function DashboardPreview3D() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "center center"],
  });

  const rotateX = useTransform(scrollYProgress, [0, 1], [16, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.94, 1]);

  return (
    <section ref={ref} className="py-20 px-4 sm:px-6 max-w-5xl mx-auto">
      <div className="text-center mb-10">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-500">
          Manager Command Center (Sample Preview)
        </span>
        <h2 className="font-display text-4xl sm:text-5xl font-bold mt-2">
          Real-Time Revenue, Tables &amp; Menu Control
        </h2>
      </div>

      <motion.div
        style={{ rotateX, scale, transformPerspective: 1200 }}
        className="rounded-3xl border border-amber-500/25 bg-[#141418] text-[#FAF6F0] p-6 sm:p-8 shadow-[0_35px_90px_-20px_rgba(0,0,0,0.65)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4 mb-6">
          <div>
            <p className="text-xs text-zinc-400">Demo Hotel • Manager Console</p>
            <h3 className="text-lg font-bold">Weekly Dining Analytics (Sample)</h3>
          </div>
          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-300">
            CSV Export &amp; GST Reports Ready
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={SAMPLE_SERIES}>
              <defs>
                <linearGradient id="amberGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D99B26" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#D99B26" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="day" stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#18181b",
                  borderColor: "rgba(217,155,38,0.3)",
                  borderRadius: "12px",
                  color: "#faf6f0",
                }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#D99B26"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#amberGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>
    </section>
  );
}
