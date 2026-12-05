import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Stat({
  label,
  value,
  note,
  className,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.015] px-4 py-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20",
        className,
      )}
    >
      <span className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full bg-indigo-500/20 blur-2xl transition-opacity group-hover:opacity-100 sm:opacity-60" />
      <p className="relative text-[11px] font-medium uppercase tracking-[0.1em] text-zinc-500">{label}</p>
      <p className="relative mt-1.5 text-[24px] font-semibold leading-none tracking-[-0.03em] text-white">{value}</p>
      {note ? <p className="relative mt-1.5 truncate text-[12px] text-zinc-500">{note}</p> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer-bg rounded-xl bg-white/[0.04]", className)} />;
}
