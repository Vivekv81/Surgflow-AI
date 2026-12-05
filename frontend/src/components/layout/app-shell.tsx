import { Suspense, type ReactNode } from "react";

import { NavBar } from "@/components/layout/nav-bar";
import { Topbar } from "@/components/layout/topbar";

/** Persistent chrome (header, nav pill, footer). Mounted once in the root layout so navigation never remounts it. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen">
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[520px]" aria-hidden />
      <Topbar />
      <Suspense fallback={<div className="h-[60px]" />}>
        <NavBar />
      </Suspense>
      <main className="relative mx-auto w-full max-w-[1320px] px-3 pb-10 pt-5 sm:px-5 lg:px-6">
        {children}
      </main>
      <footer className="relative mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2 px-4 pb-6 text-[12px] text-zinc-600 sm:px-6">
        <span>Surgflow AI · Research and educational system. Not a medical device; not clinically validated.</span>
        <span>Laparoscopic cholecystectomy · seven-phase workflow</span>
      </footer>
    </div>
  );
}
