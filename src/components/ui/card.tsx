import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-zinc-200/80 dark:border-amber-500/15 bg-white dark:bg-[#16161A] text-zinc-900 dark:text-[#FAF6F0] shadow-[0_18px_45px_-20px_rgba(0,0,0,0.25)]",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  variant = "gold",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: "gold" | "emerald" | "muted" }) {
  const styles = {
    gold: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    muted: "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide",
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
