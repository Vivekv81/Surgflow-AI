"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useParams } from "next/navigation";

import { useAnalyses, useAnalysisResults, useAnalysisStatus, useVideo } from "@/hooks/use-api";
import type { AnalysisResults, AnalysisStatusResponse, Video } from "@/types/api";

export interface AnalysisContextValue {
  /** Resolved analysis id ("latest" is mapped to a real id). */
  id: string | undefined;
  analysis: AnalysisStatusResponse | null;
  results: AnalysisResults | null;
  video: Video | null;
  /** Still queued / extracting / inferring / aggregating. */
  pending: boolean;
  failed: boolean;
  /** No analysis exists at all. */
  empty: boolean;
  loading: boolean;
  error: string | null;
  /** Re-fetch the results (e.g. after verification labels changed). */
  reload: () => void;
}

const AnalysisContext = createContext<AnalysisContextValue | null>(null);

export function useAnalysis(): AnalysisContextValue {
  const value = useContext(AnalysisContext);
  if (!value) throw new Error("useAnalysis must be used inside <AnalysisScope>");
  return value;
}

/** Loads one analysis (status, results, video) and shares it with every sub-page. */
export function AnalysisScope({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  const routeId = params.id;
  const isLatest = routeId === "latest";

  const list = useAnalyses(10, isLatest ? 5000 : undefined);
  const listed = list.data?.items ?? [];
  const resolved = isLatest
    ? (listed.find((item) => item.status === "completed") ?? listed[0])?.id
    : routeId;

  const status = useAnalysisStatus(resolved, 2500);
  const analysis = status.data?.id === resolved ? status.data : null;
  const results = useAnalysisResults(resolved, analysis?.status, 2500);
  const video = useVideo(analysis?.video_id);

  const failed = analysis?.status === "failed";
  const pending = !!analysis && analysis.status !== "completed" && !failed;
  const empty = isLatest && !list.loading && listed.length === 0;
  const resultData = results.data?.analysis_id === resolved && analysis?.status === "completed" ? results.data : null;

  const value: AnalysisContextValue = {
    id: resolved,
    analysis,
    results: resultData,
    video: video.data,
    pending,
    failed,
    empty,
    loading: (isLatest && list.loading) || (!!resolved && status.loading && !analysis),
    error: status.error && !analysis ? status.error : null,
    reload: results.reload,
  };

  return <AnalysisContext.Provider value={value}>{children}</AnalysisContext.Provider>;
}
