"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { useAnalyses } from "@/hooks/use-api";
import { cn } from "@/lib/utils";

const ITEMS = [
  { label: "Overview", href: "/" },
  { label: "Analyze", href: "/analyze" },
  { label: "Analyses", href: "/analyses" },
  { label: "Timeline", section: "timeline" },
  { label: "Analytics", section: "analytics" },
  { label: "Results", section: "results" },
  { label: "Reports", section: "reports" },
] as const;

function place(pill: HTMLElement | null, target: HTMLElement | null) {
  if (!pill || !target) return;
  pill.style.width = `${target.offsetWidth}px`;
  pill.style.transform = `translateX(${target.offsetLeft}px)`;
}

/** Black-and-white sliding-pill navigation (Framer style): the white pill glides to the current page, a soft pill follows the cursor. */
export function NavBar() {
  const pathname = usePathname();
  const { data: analyses } = useAnalyses(6, 10_000);
  const latest = analyses?.items?.find((item) => item.status === "completed") ?? analyses?.items?.[0];
  const routeId = pathname.match(/^\/analyses\/([^/]+)\//)?.[1];
  const currentId = routeId && routeId !== "latest" ? routeId : (latest?.id ?? "latest");

  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const activePill = useRef<HTMLSpanElement>(null);
  const hoverPill = useRef<HTMLSpanElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const placed = useRef(false);

  const hrefOf = (item: (typeof ITEMS)[number]) =>
    "section" in item ? `/analyses/${currentId}/${item.section}` : item.href;
  const activeIndex = ITEMS.findIndex((item) =>
    "section" in item ? pathname.endsWith(`/${item.section}`) : pathname === item.href,
  );

  useEffect(() => {
    const sync = () => {
      const target = activeIndex >= 0 ? links.current[activeIndex] : null;
      const pill = activePill.current;
      if (!pill) return;
      pill.style.opacity = target ? "1" : "0";
      if (!placed.current && target) {
        // First placement happens in position, without sliding in from the left.
        pill.style.transition = "none";
        place(pill, target);
        void pill.offsetWidth;
        pill.style.transition = "";
        placed.current = true;
      } else {
        place(pill, target);
      }
      target?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [activeIndex]);

  const hoverOn = (index: number) => {
    const pill = hoverPill.current;
    if (!pill) return;
    // First hover appears in place (no slide from 0), later hovers glide.
    if (pill.style.opacity !== "1") {
      pill.style.transition = "none";
      place(pill, links.current[index]);
      void pill.offsetWidth;
      pill.style.transition = "";
    } else {
      place(pill, links.current[index]);
    }
    pill.style.opacity = "1";
  };

  return (
    <div className="sticky top-14 z-30 flex justify-center px-3 pb-1 pt-3 sm:px-5">
      <div
        ref={scroller}
        className="no-scrollbar max-w-full overflow-x-auto rounded-full border border-white/15 bg-black p-1 shadow-[0_8px_30px_rgba(0,0,0,0.6)]"
        onMouseLeave={() => {
          if (hoverPill.current) hoverPill.current.style.opacity = "0";
        }}
      >
        <nav className="relative inline-flex items-center" aria-label="Primary">
          <span
            ref={hoverPill}
            aria-hidden
            className="absolute left-0 top-0 h-full rounded-full bg-white/[0.14] opacity-0 transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
          <span
            ref={activePill}
            aria-hidden
            className="absolute left-0 top-0 h-full rounded-full bg-white opacity-0 shadow-[0_0_20px_rgba(255,255,255,0.35)] transition-[transform,width,opacity] duration-500 ease-[cubic-bezier(0.34,1.3,0.64,1)]"
          />
          {ITEMS.map((item, index) => (
            <Link
              key={item.label}
              ref={(element) => {
                links.current[index] = element;
              }}
              href={hrefOf(item)}
              onMouseEnter={() => hoverOn(index)}
              onFocus={() => hoverOn(index)}
              aria-current={index === activeIndex ? "page" : undefined}
              className={cn(
                "relative z-10 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors duration-300 sm:px-4 sm:text-[14px]",
                index === activeIndex ? "text-black" : "text-zinc-300 hover:text-white",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
