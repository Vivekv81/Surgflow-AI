import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const PILL_VARIANTS = {
  neutral: "border-[#232329] bg-[#17171a] text-[#c9c9cf]",
  quiet: "border-[#1d1d22] bg-[#131316] text-[#9c9ca4]",
  accent: "border-[#2f56f6]/40 bg-[#2f56f6]/15 text-[#a9bcff]",
  solid: "border-[#2f56f6] bg-[#2f56f6] text-white",
  success: "border-[#1f4432] bg-[#12241a] text-[#63e39a]",
  warning: "border-[#3d3320] bg-[#221c10] text-[#f2cd7a]",
  violet: "border-[#2f2450] bg-[#1d1730] text-[#bda8ff]",
  danger: "border-[#4a2027] bg-[#2a1216] text-[#ff9aa7]",
} as const;

export type PillVariant = keyof typeof PILL_VARIANTS;

export function Pill({
  children,
  variant = "neutral",
  className,
}: {
  children: ReactNode;
  variant?: PillVariant;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[12px] font-medium leading-[16px]",
        PILL_VARIANTS[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function KeyCap({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-[5px] border border-[#26262c] bg-[#151519] px-1.5 py-[1px] text-[11px] font-medium text-[#8a8a92]">
      {children}
    </span>
  );
}

export function Dot({ className }: { className?: string }) {
  return <span className={cn("inline-block h-1.5 w-1.5 rounded-full", className)} />;
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, { variant: PillVariant; label: string }> = {
    completed: { variant: "success", label: "Completed" },
    failed: { variant: "danger", label: "Failed" },
    queued: { variant: "quiet", label: "Queued" },
    extracting: { variant: "accent", label: "Extracting" },
    inferring: { variant: "accent", label: "Inferring" },
    aggregating: { variant: "accent", label: "Aggregating" },
  };
  const entry = map[status] ?? { variant: "quiet" as PillVariant, label: status };
  return <Pill variant={entry.variant}>{entry.label}</Pill>;
}
