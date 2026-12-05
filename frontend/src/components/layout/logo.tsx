"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

/** Brand mark: a flowing "S" through three nodes. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <path
        d="M22 9.5c-1.6-1.8-3.8-2.5-6-2.5-3.6 0-6 1.9-6 4.4 0 2.6 2.4 3.6 6 4.6s6 2 6 4.6c0 2.5-2.4 4.4-6 4.4-2.4 0-4.6-.8-6.2-2.6"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="23.5" cy="11" r="2.1" fill="currentColor" />
      <circle cx="8.5" cy="21" r="2.1" fill="currentColor" />
    </svg>
  );
}

/**
 * Interactive logo. Moving the cursor over it (or tapping it) slides the name out from
 * behind the mark to the right; moving away (or tapping again) tucks it back in.
 */
export function BrandLogo() {
  const [open, setOpen] = useState(false);

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label="Surgflow AI"
      onPointerEnter={(event) => event.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setOpen(false)}
      onClick={() => setOpen((value) => !value)}
      className="group flex items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/60"
    >
      <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/20 bg-white text-black shadow-[0_0_20px_rgba(255,255,255,0.18)] transition-transform duration-300 group-active:scale-90">
        <LogoMark className="h-[22px] w-[22px]" />
      </span>
      <span
        className={cn(
          "grid overflow-hidden transition-[grid-template-columns,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open ? "grid-cols-[1fr] opacity-100" : "grid-cols-[0fr] opacity-0",
        )}
      >
        <span className="min-w-0 overflow-hidden">
          <span
            className={cn(
              "block whitespace-nowrap pl-2.5 pr-1 text-[17px] font-semibold tracking-[-0.03em] text-white transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
              open ? "translate-x-0" : "-translate-x-full",
            )}
          >
            Surgflow <span className="text-zinc-400">AI</span>
          </span>
        </span>
      </span>
    </button>
  );
}
