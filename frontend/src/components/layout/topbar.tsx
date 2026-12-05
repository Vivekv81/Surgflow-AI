"use client";

import Link from "next/link";

import { BrandLogo } from "@/components/layout/logo";

export function Topbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#050507]/70 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1520px] items-center justify-between px-3 sm:px-5 lg:px-6">
        <BrandLogo />
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/docs"
            className="rounded-full px-3 py-1.5 text-[13px] text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            API docs
          </Link>
          <Link
            href="/analyze"
            className="rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-black shadow-[0_0_24px_rgba(165,180,252,0.3)] transition hover:bg-zinc-200 active:scale-95"
          >
            New analysis
          </Link>
        </nav>
      </div>
    </header>
  );
}
