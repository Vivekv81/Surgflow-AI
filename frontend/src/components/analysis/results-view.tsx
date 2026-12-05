"use client";

import Link from "next/link";

import { AnalysisHeader, useGate } from "@/components/analysis/page-header";
import { useAnalysis } from "@/components/analysis/analysis-scope";
import { SurgicalTimeline } from "@/components/timeline/surgical-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CorrectnessCard } from "@/components/analysis/correctness-card";
import { Stat } from "@/components/ui/stat";
import { CenterLoader } from "@/components/ui/spinner";
import { useModelStatus } from "@/hooks/use-api";
import { PHASE_FALLBACK } from "@/services/phases";
import { formatBytes, formatDuration, formatTimestamp, percent } from "@/lib/format";

export function ResultsView() {
  const { results, analysis, video, id, loading } = useAnalysis();
  const gate = useGate();
  const { data: model } = useModelStatus();
  const definitions = model?.phases?.length ? model.phases : PHASE_FALLBACK;

  return (
    <>
      <AnalysisHeader
        eyebrow="Results"
        title="Complete results"
        actions={
          <Link href={`/analyses/${id ?? "latest"}/timeline`}>
            <Button variant="outline" size="md">Open timeline</Button>
          </Link>
        }
      />
      {gate ??
        (!results ? (
          <Card>
            <CardBody>
              <CenterLoader
                label={loading ? "Loading results…" : (analysis?.message ?? "Analysing video — results appear when decoding finishes")}
                progress={analysis?.progress}
              />
            </CardBody>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Stat label="Duration" value={formatDuration(results.summary.duration_s)} note={`${results.processing.frames_analyzed} frames`} />
              <Stat label="Phases" value={results.summary.phases_detected} note={`${results.summary.transitions} transitions`} />
              <Stat label="Confidence" value={percent(results.summary.mean_confidence)} note="mean over frames" />
              <Stat label="Processing" value={`${results.processing.processing_seconds.toFixed(1)}s`} note={`${results.processing.device} · ${results.processing.sample_interval_s}s step`} />
              <Stat label="Dominant" value={results.summary.dominant_phase} note={results.summary.dominant_phase_name} className="col-span-2 lg:col-span-1" />
            </div>

            <Card>
              <CardHeader title="Phase breakdown" subtitle="every detected segment" />
              <CardBody className="space-y-4">
                <SurgicalTimeline phases={results.phases} duration={results.summary.duration_s} height="lg" lanes={definitions.map((d) => ({ id: d.id, name: d.name, color: d.color }))} />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {results.phases.slice(0, 8).map((segment, index) => (
                    <div key={`${segment.phase_id}-${index}`} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 transition hover:bg-white/[0.05]">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: segment.color }} />
                        <span className="text-[12px] font-semibold text-zinc-200">{segment.phase_id}</span>
                        <span className="ml-auto text-[12px] text-zinc-500">{formatDuration(segment.duration_s)}</span>
                      </div>
                      <p className="mt-1.5 truncate text-[13px] text-zinc-400">{segment.phase_name}</p>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full" style={{ width: `${Math.round(segment.mean_confidence * 100)}%`, backgroundColor: segment.color }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/[0.07]">
                  <table className="w-full min-w-[560px]">
                    <thead>
                      <tr className="bg-white/[0.04] text-left text-[11px] uppercase tracking-[0.08em] text-zinc-500">
                        <th className="px-3 py-2.5 font-medium">Phase</th>
                        <th className="px-2 py-2.5 font-medium">Start</th>
                        <th className="px-2 py-2.5 font-medium">End</th>
                        <th className="px-2 py-2.5 font-medium">Duration</th>
                        <th className="px-2 py-2.5 font-medium">Frames</th>
                        <th className="px-3 py-2.5 text-right font-medium">Confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.phases.map((segment, index) => (
                        <tr key={`${segment.phase_id}-${index}`} className="border-t border-white/[0.06] text-[13px] text-zinc-300 transition-colors hover:bg-white/[0.04]">
                          <td className="px-3 py-2.5">
                            <span className="inline-flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: segment.color }} />
                              {segment.phase_id} · {segment.phase_name}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-zinc-500">{formatTimestamp(segment.start_s)}</td>
                          <td className="px-2 py-2.5 text-zinc-500">{formatTimestamp(segment.end_s)}</td>
                          <td className="px-2 py-2.5 text-zinc-500">{formatDuration(segment.duration_s)}</td>
                          <td className="px-2 py-2.5 text-zinc-500">{segment.frame_count}</td>
                          <td className="px-3 py-2.5 text-right text-white">{percent(segment.mean_confidence)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Card>
                <CardHeader title="Session" />
                <CardBody className="space-y-2">
                  <Row label="Video" value={video?.filename ?? analysis?.video_filename ?? "—"} />
                  <Row label="Resolution" value={`${results.video.width}×${results.video.height}`} />
                  <Row label="FPS" value={results.video.fps ? `${results.video.fps}` : "—"} />
                  <Row label="File size" value={video ? formatBytes(video.size_bytes) : "—"} />
                  <Row label="Sample step" value={`${results.processing.sample_interval_s}s`} />
                  <Row label="Device" value={results.processing.device} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Model" subtitle={results.model.dataset} />
                <CardBody className="space-y-2">
                  <Row label="Name" value={results.model.name} />
                  <Row label="Backbone" value={results.model.backbone} />
                  <Row label="Version" value={`${results.model.version}`} />
                  <Row
                    label="Test accuracy"
                    value={typeof results.model.reported_metrics?.test === "number" ? percent(results.model.reported_metrics.test, 1) : "—"}
                  />
                  <Row
                    label="+ temporal"
                    value={typeof results.model.reported_metrics?.test_temporal_accuracy === "number" ? percent(results.model.reported_metrics.test_temporal_accuracy, 1) : "—"}
                  />
                  <p className="pt-1 text-[12px] leading-[17px] text-zinc-500">{results.model.notes}</p>
                </CardBody>
              </Card>
              <Card className="md:col-span-2 xl:col-span-1">
                <CardHeader title="Transitions" subtitle={`${results.transitions.length} detected`} />
                <CardBody className="space-y-1">
                  {results.transitions.length ? (
                    results.transitions.map((transition, index) => (
                      <div key={index} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px]">
                        <span className="truncate text-zinc-300">{transition.from_phase_name} → {transition.to_phase_name}</span>
                        <span className="shrink-0 text-zinc-500">{formatTimestamp(transition.at_s)}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[13px] text-zinc-500">No transitions.</p>
                  )}
                </CardBody>
              </Card>
            </div>

            <CorrectnessCard results={results} />
          </>
        ))}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-zinc-500">{label}</span>
      <span className="truncate text-zinc-200">{value}</span>
    </div>
  );
}
