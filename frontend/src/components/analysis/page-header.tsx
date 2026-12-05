"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { StatusPill } from "@/components/ui/pill";
import { useAnalysis } from "@/components/analysis/analysis-scope";
import { relativeTime } from "@/lib/format";

export function AnalysisHeader({
  eyebrow,
  title,
  actions,
}: {
  eyebrow: string;
  title: string;
  actions?: ReactNode;
}) {
  const { analysis } = useAnalysis();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <Link
          href="/analyses"
          className="mb-2 inline-flex items-center gap-1.5 text-[12px] text-zinc-500 transition hover:text-zinc-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All analyses
        </Link>
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-indigo-300/80">{eyebrow}</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.03em] text-white sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-zinc-500">
          <span className="max-w-full truncate">{analysis?.video_filename ?? "Loading session…"}</span>
          {analysis ? (
            <>
              <span>·</span>
              <span>{relativeTime(analysis.created_at)}</span>
              <StatusPill status={analysis.status} />
            </>
          ) : null}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** Empty / loading / failed states shared by every analysis sub-page. */
export function useGate(): ReactNode | null {
  const { empty, loading, failed, analysis, error, results, pending } = useAnalysis();
  if (empty) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-center">
        <p className="text-[16px] font-medium text-white">No analyses yet</p>
        <p className="mt-1 text-[13px] text-zinc-500">Upload a surgical video to see its workflow here.</p>
        <Link
          href="/analyze"
          className="mt-4 rounded-full bg-white px-4 py-2 text-[13px] font-medium text-black transition hover:bg-zinc-200 active:scale-95"
        >
          Analyze a video
        </Link>
      </div>
    );
  }
  if (failed) {
    return (
      <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
        Analysis failed: {analysis?.error ?? "unknown error"}
      </p>
    );
  }
  if (!loading && !pending && !results && (error || !analysis)) {
    return (
      <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
        {error ?? "Results are not available for this analysis."}
      </p>
    );
  }
  return null;
}
