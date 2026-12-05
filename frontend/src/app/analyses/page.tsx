"use client";

import Link from "next/link";

import { Card, CardBody, CardHeader, Panel } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pill, StatusPill } from "@/components/ui/pill";
import { useAnalyses } from "@/hooks/use-api";
import { formatDuration, formatTimestamp, percent, relativeTime } from "@/lib/format";

export default function AnalysesPage() {
  const { data, loading, error } = useAnalyses(40, 8000);
  const analyses = data?.items ?? [];

  return (
    <div className="stagger grid grid-cols-1 gap-4">
      <div className="flex min-w-0 flex-col gap-2.5">
        <Card>
          <CardHeader
            title="All analyses"
            subtitle={`${analyses.length} analysis session${analyses.length === 1 ? "" : "s"} in this workspace`}
            action={
              <Link href="/analyze">
                <Button size="sm" variant="accent">
                  New analysis
                </Button>
              </Link>
            }
          />
          <CardBody className="space-y-1.5 pt-2.5">
            {error ? (
              <p className="rounded-lg border border-[#4a2027] bg-[#221014] px-2.5 py-2 text-[12px] text-[#ff9aa7]">
                {error}
              </p>
            ) : null}

            {loading && analyses.length === 0 ? (
              <p className="py-4 text-center text-[12px] text-[#5f5f67]">Loading analyses…</p>
            ) : null}

            {analyses.map((analysis) => (
              <Panel key={analysis.id} className="p-3 transition-colors hover:border-[#2a2a32]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/analyses/${analysis.id}`}
                      className="block truncate text-[13px] font-medium text-[#ededf0] hover:underline"
                    >
                      {analysis.video_filename ?? analysis.id.slice(0, 10)}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-[#5f5f67]">
                      {relativeTime(analysis.created_at)} · session {analysis.id.slice(0, 8)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {analysis.summary ? (
                      <Pill variant="violet">
                        {analysis.summary.dominant_phase} · {percent(analysis.summary.mean_confidence)}
                      </Pill>
                    ) : null}
                    <StatusPill status={analysis.status} />
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6f6f77]">
                  {analysis.summary ? (
                    <>
                      <span>{formatDuration(analysis.summary.duration_s)} video</span>
                      <span>{analysis.summary.frames_analyzed} frames</span>
                      <span>{analysis.summary.phases_detected} phases</span>
                      <span>{analysis.summary.transitions} transitions</span>
                      <span>ends {formatTimestamp(analysis.summary.analysed_duration_s)}</span>
                    </>
                  ) : (
                    <span>
                      {analysis.progress}% · {analysis.stage}
                    </span>
                  )}
                  <Link
                    href={`/analyses/${analysis.id}`}
                    className="ml-auto text-[11px] text-[#6f9fff] hover:underline"
                  >
                    open workspace →
                  </Link>
                </div>
              </Panel>
            ))}

            {!loading && analyses.length === 0 && !error ? (
              <p className="py-6 text-center text-[12px] text-[#5f5f67]">
                No analyses yet.{" "}
                <Link href="/analyze" className="text-[#6f9fff] hover:underline">
                  Upload a surgical video
                </Link>{" "}
                to create one.
              </p>
            ) : null}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
