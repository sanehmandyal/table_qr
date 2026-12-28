import type { Metadata } from "next";
import { Cormorant_Garamond, Fraunces, Inter_Tight, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { APP_NAME } from "@/lib/constants";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

const frauncesFont = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fraunces",
});

const interTightFont = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter-tight",
});

const sansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — Luxury QR Table Ordering for Hotels & Restaurants`,
  description:
    "Contactless QR table ordering, live kitchen display, thermal ticket printing, and direct hotel payouts.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${displayFont.variable} ${sansFont.variable} ${monoFont.variable} ${frauncesFont.variable} ${interTightFont.variable}`}
    >
      <body className="min-h-screen bg-[#FAF6F0] text-[#141417] dark:bg-[#0E0E10] dark:text-[#FAF6F0] transition-colors duration-300">
        {children}
      </body>
    </html>
  );
}
