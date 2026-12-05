"use client";

import { useMemo, useRef, useState } from "react";
import { Info } from "lucide-react";

import { AnalysisHeader, useGate } from "@/components/analysis/page-header";
import { useAnalysis } from "@/components/analysis/analysis-scope";
import { VideoStage, type StagePhase } from "@/components/analysis/video-stage";
import { SurgicalTimeline, TimelineLegend } from "@/components/timeline/surgical-timeline";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CenterLoader } from "@/components/ui/spinner";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/video/video-player";
import { useModelStatus } from "@/hooks/use-api";
import { formatDuration, formatTimestamp, percent } from "@/lib/format";
import { SegmentedTabs } from "@/components/ui/tabs";
import { frameSegments, segmentTransitions, topPhase } from "@/lib/segments";
import { PHASE_FALLBACK } from "@/services/phases";
import { api } from "@/services/api";

export function TimelineView() {
  const { analysis, results, pending, id } = useAnalysis();
  const gate = useGate();
  const { data: model } = useModelStatus();
  const [playhead, setPlayhead] = useState(0);
  const playerRef = useRef<VideoPlayerHandle>(null);

  const definitions = model?.phases?.length ? model.phases : PHASE_FALLBACK;

  const [mode, setMode] = useState<"frame" | "smoothed">("frame");
  const segments = useMemo(
    () => (!results ? [] : mode === "frame" ? frameSegments(results, definitions) : results.phases),
    [results, definitions, mode],
  );
  const transitions = useMemo(
    () => (mode === "frame" ? segmentTransitions(segments) : (results?.transitions ?? [])),
    [mode, segments, results],
  );

  const stagePhases: StagePhase[] = useMemo(
    () =>
      definitions.map((definition) => {
        const segment = segments.find((item) => item.phase_id === definition.id);
        return {
          id: definition.id,
          name: definition.name,
          color: definition.color,
          detected: !!segment,
          range: segment ? `${formatTimestamp(segment.start_s)}–${formatTimestamp(segment.end_s)}` : undefined,
        };
      }),
    [definitions, segments],
  );

  const currentFrame = useMemo(() => {
    if (!results?.frames.length) return null;
    let candidate = results.frames[0];
    for (const frame of results.frames) {
      if (frame.timestamp_s <= playhead) candidate = frame;
      else break;
    }
    return candidate;
  }, [playhead, results]);

  const active = currentFrame
    ? mode === "frame"
      ? (() => {
          const top = topPhase(currentFrame.probabilities);
          const definition = definitions.find((item) => item.id === top.id);
          return { id: top.id, name: definition?.name ?? top.id, confidence: top.value };
        })()
      : { id: currentFrame.phase_id, name: currentFrame.phase_name, confidence: currentFrame.confidence }
    : null;

  const seek = (seconds: number) => playerRef.current?.seek(seconds);
  const duration = results?.summary.duration_s ?? analysis?.summary?.duration_s;

  return (
    <>
      <AnalysisHeader eyebrow="Timeline" title="Surgical workflow timeline" />
      {gate ?? (
        <>
          <Card>
            <CardHeader
              title="Live phase tracking"
              subtitle={
                results
                  ? mode === "frame"
                    ? "Per-frame: the model's raw reading of each sampled frame"
                    : "Smoothed: after temporal decoding, which removes short blips"
                  : "The video is playable while the model finishes decoding"
              }
              action={
                results ? (
                  <SegmentedTabs
                    items={[
                      { id: "frame" as const, label: "Per-frame" },
                      { id: "smoothed" as const, label: "Smoothed" },
                    ]}
                    value={mode}
                    onChange={setMode}
                  />
                ) : null
              }
            />
            <CardBody>
              <VideoStage
                phases={stagePhases}
                activeId={active?.id}
                showLine={!!results && !!active}
                onSelect={(phaseId) => {
                  const segment = segments.find((item) => item.phase_id === phaseId);
                  if (segment) seek(segment.start_s);
                }}
              >
                <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black shadow-[0_20px_60px_-20px_rgba(79,70,229,0.45)]">
                  {analysis ? (
                    <VideoPlayer
                      ref={playerRef}
                      src={api.streamUrl(analysis.video_id)}
                      poster={results?.frames[0] && id ? api.thumbnailUrl(id, 0) : undefined}
                      onTimeUpdate={setPlayhead}
                      className="aspect-video w-full bg-black"
                    />
                  ) : (
                    <div className="aspect-video w-full" />
                  )}
                  {!analysis || pending ? (
                    <CenterLoader
                      overlay
                      label={analysis ? (analysis.message ?? `Processing · ${analysis.stage}`) : "Opening session…"}
                      progress={analysis?.progress}
                    />
                  ) : null}
                  <div className="pointer-events-none absolute bottom-12 right-2 rounded-full bg-black/70 px-2.5 py-1 text-[12px] text-white/80 backdrop-blur">
                    {formatTimestamp(playhead)} / {formatTimestamp(duration)}
                  </div>
                </div>
              </VideoStage>

              {active ? (
                <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-[13px] text-zinc-400">
                  <Info className="h-4 w-4 text-indigo-300" />
                  <span>
                    At <span className="text-white">{formatTimestamp(playhead)}</span> the model sees{" "}
                    <span className="font-medium text-white">
                      {active?.id} · {active?.name}
                    </span>{" "}
                    ({percent(active?.confidence)} {mode === "frame" ? "probability" : "confidence"})
                  </span>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {results ? (
            <>
              <Card>
                <CardHeader
                  title="Workflow"
                  subtitle="Overview bar and one lane per phase · click to jump"
                  action={
                    <SegmentedTabs
                      items={[
                        { id: "frame" as const, label: "Per-frame" },
                        { id: "smoothed" as const, label: "Smoothed" },
                      ]}
                      value={mode}
                      onChange={setMode}
                    />
                  }
                />
                <CardBody className="space-y-3">
                  <SurgicalTimeline
                    phases={segments}
                    duration={results.summary.duration_s}
                    playhead={playhead}
                    onSeek={seek}
                    height="lg"
                    activeId={active?.id}
                    lanes={definitions.map((definition) => ({ id: definition.id, name: definition.name, color: definition.color }))}
                  />
                  <TimelineLegend
                    activeId={active?.id}
                    phases={segments.map((segment) => ({
                      id: segment.phase_id,
                      name: segment.phase_name,
                      color: segment.color,
                      duration: segment.duration_s,
                    }))}
                  />
                </CardBody>
              </Card>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <Card>
                  <CardHeader title="Detected phases" subtitle={`${segments.length} segments`} />
                  <CardBody className="space-y-2">
                    {segments.map((segment, index) => {
                      const isActive = active?.id === segment.phase_id && playhead >= segment.start_s && playhead <= segment.end_s;
                      return (
                        <button
                          key={`${segment.phase_id}-${index}`}
                          onClick={() => seek(segment.start_s)}
                          style={isActive ? { borderColor: segment.color } : undefined}
                          className="flex w-full items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-3 text-left transition-all duration-200 hover:-translate-y-px hover:bg-white/[0.06]"
                        >
                          <span className="h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-medium text-white">
                              {segment.phase_id} · {segment.phase_name}
                            </p>
                            <p className="text-[12px] text-zinc-500">
                              {formatTimestamp(segment.start_s)} → {formatTimestamp(segment.end_s)} ·{" "}
                              {formatDuration(segment.duration_s)}
                            </p>
                          </div>
                          <span className="shrink-0 text-[13px] text-zinc-300">{percent(segment.mean_confidence)}</span>
                        </button>
                      );
                    })}
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader title="Transitions" subtitle={`${transitions.length} detected`} />
                  <CardBody className="space-y-1">
                    {transitions.length ? (
                      transitions.map((transition, index) => (
                        <button
                          key={index}
                          onClick={() => seek(transition.at_s)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-[13px] transition-colors hover:bg-white/[0.06]"
                        >
                          <span className="truncate text-zinc-300">
                            {transition.from_phase} → {transition.to_phase}
                          </span>
                          <span className="shrink-0 text-zinc-500">{formatTimestamp(transition.at_s)}</span>
                        </button>
                      ))
                    ) : (
                      <p className="py-2 text-[13px] text-zinc-500">No transitions.</p>
                    )}
                  </CardBody>
                </Card>
              </div>
            </>
          ) : null}
        </>
      )}
    </>
  );
}
