import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Surgflow AI — surgical workflow analysis",
  description:
    "AI-powered recognition of the seven laparoscopic cholecystectomy phases from surgical video. Research and educational use only.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#050505] text-[#f4f4f5]"><AppShell>{children}</AppShell></body>
    </html>
  );
}
