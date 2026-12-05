"use client";

import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import { formatDuration, formatTimestamp } from "@/lib/format";
import type { PhaseSegment } from "@/types/api";

export interface TimelineLane {
  id: string;
  name: string;
  color: string;
}

/** Lighter / shifted partner colour so every phase gets a soft two-tone gradient. */
const gradient = (color: string) => `linear-gradient(135deg, ${color} 0%, ${color}b8 100%)`;

function Tooltip({ segment }: { segment: PhaseSegment }) {
  return (
    <div className="pointer-events-none absolute -top-2 left-1/2 z-30 w-max max-w-[220px] -translate-x-1/2 -translate-y-full rounded-xl border border-white/10 bg-[#0b0b10]/95 px-3 py-2 text-left shadow-2xl backdrop-blur">
      <p className="flex items-center gap-2 text-[12px] font-semibold text-white">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: segment.color }} />
        {segment.phase_id} · {segment.phase_name}
      </p>
      <p className="mt-0.5 text-[11.5px] text-zinc-400">
        {formatTimestamp(segment.start_s)} → {formatTimestamp(segment.end_s)} · {formatDuration(segment.duration_s)}
      </p>
    </div>
  );
}

/**
 * Workflow timeline. A rounded, gapped overview bar on top and (optionally) a swim-lane
 * for each of the seven phases underneath, so unobserved phases stay visible as empty lanes.
 */
export function SurgicalTimeline({
  phases,
  duration,
  playhead,
  onSeek,
  height = "md",
  showLabels = true,
  lanes,
  activeId,
  className,
}: {
  phases: PhaseSegment[];
  duration: number;
  playhead?: number;
  onSeek?: (seconds: number) => void;
  height?: "sm" | "md" | "lg";
  showLabels?: boolean;
  lanes?: TimelineLane[];
  activeId?: string;
  className?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = duration || phases[phases.length - 1]?.end_s || 1;
  const heights = { sm: "h-7", md: "h-11", lg: "h-14" } as const;
  const playPct = playhead !== undefined ? Math.min(Math.max(playhead / total, 0), 1) * 100 : null;

  const ticks = useMemo(() => [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ fraction, time: total * fraction })), [total]);

  if (!phases.length) {
    return <div className={cn("rounded-2xl border border-dashed border-white/10 bg-white/[0.02]", heights[height], className)} />;
  }

  return (
    <div className={cn("w-full", className)}>
      {/* Overview bar */}
      <div className={cn("relative flex w-full gap-[3px] rounded-2xl border border-white/[0.08] bg-black/40 p-[3px]", heights[height])}>
        {phases.map((segment, index) => {
          const width = Math.max((segment.duration_s / total) * 100, 1.2);
          const wide = width > 11;
          const isHovered = hovered === index;
          const dimmed = hovered !== null && !isHovered;
          return (
            <button
              key={`${segment.phase_id}-${index}`}
              type="button"
              aria-label={`${segment.phase_name} from ${formatTimestamp(segment.start_s)} to ${formatTimestamp(segment.end_s)}`}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(index)}
              onBlur={() => setHovered(null)}
              onClick={() => onSeek?.(segment.start_s)}
              style={{
                width: `${width}%`,
                background: gradient(segment.color),
                boxShadow: isHovered ? `0 0 22px -2px ${segment.color}` : `inset 0 1px 0 rgba(255,255,255,0.28)`,
                animationDelay: `${index * 90}ms`,
              }}
              className={cn(
                "bar-grow relative h-full min-w-0 rounded-[13px] text-left transition-[opacity,box-shadow,transform] duration-200",
                onSeek && "cursor-pointer",
                dimmed ? "opacity-45" : "opacity-100",
              )}
            >
              {wide ? (
                <span className="flex h-full items-center justify-between gap-2 overflow-hidden px-3 text-[12px] font-semibold text-black/70">
                  <span>{segment.phase_id}</span>
                  <span className="font-medium opacity-70">{formatDuration(segment.duration_s)}</span>
                </span>
              ) : null}
              {isHovered ? <Tooltip segment={segment} /> : null}
            </button>
          );
        })}
        {playPct !== null ? (
          <div className="pointer-events-none absolute inset-0 overflow-visible">
            <div
              className="absolute inset-y-[-3px] z-20 w-[3px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_14px_3px_rgba(255,255,255,0.55)]"
              style={{ left: `${playPct}%` }}
            />
          </div>
        ) : null}
      </div>

      {showLabels ? (
        <div className="relative mt-2 flex justify-between text-[11px] text-zinc-500">
          {ticks.map((tick) => (
            <span key={tick.fraction}>{formatTimestamp(tick.time)}</span>
          ))}
        </div>
      ) : null}

      {/* Swim-lanes */}
      {lanes?.length ? (
        <div className="mt-4 grid grid-cols-[84px_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3 sm:grid-cols-[170px_minmax(0,1fr)]">
          {lanes.map((lane, laneIndex) => {
            const laneSegments = phases.filter((segment) => segment.phase_id === lane.id);
            const active = activeId === lane.id;
            return [
              <div
                key={`${lane.id}-label`}
                style={{ gridRow: laneIndex + 1, gridColumn: 1 }}
                className={cn("flex items-center gap-2 text-[12px] transition-colors", active ? "text-white" : laneSegments.length ? "text-zinc-300" : "text-zinc-600")}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: lane.color, opacity: laneSegments.length ? 1 : 0.35 }} />
                <span className="font-semibold">{lane.id}</span>
                <span className="hidden truncate sm:inline">{lane.name}</span>
              </div>,
              <div
                key={`${lane.id}-track`}
                style={{ gridRow: laneIndex + 1, gridColumn: 2 }}
                className="relative h-5 overflow-hidden rounded-full bg-white/[0.04]"
              >
                {ticks.slice(1, -1).map((tick) => (
                  <span key={tick.fraction} className="absolute inset-y-0 w-px bg-white/[0.06]" style={{ left: `${tick.fraction * 100}%` }} />
                ))}
                {laneSegments.map((segment, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => onSeek?.(segment.start_s)}
                    title={`${segment.phase_name} · ${formatTimestamp(segment.start_s)}–${formatTimestamp(segment.end_s)}`}
                    className="bar-grow absolute inset-y-[3px] rounded-full transition-[filter,box-shadow] hover:brightness-125"
                    style={{
                      left: `${(segment.start_s / total) * 100}%`,
                      width: `${Math.max((segment.duration_s / total) * 100, 1.2)}%`,
                      background: gradient(lane.color),
                      boxShadow: active ? `0 0 14px ${lane.color}` : "none",
                      animationDelay: `${laneIndex * 70}ms`,
                    }}
                  />
                ))}
                {laneSegments.length === 0 ? (
                  <span className="absolute inset-0 flex items-center pl-3 text-[10.5px] tracking-wide text-zinc-700">not observed</span>
                ) : null}
              </div>,
            ];
          })}
          {playPct !== null ? (
            <div style={{ gridColumn: 2, gridRow: `1 / span ${lanes.length}` }} className="pointer-events-none relative self-stretch">
              <div
                className="absolute inset-y-[-4px] w-0.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_2px_rgba(255,255,255,0.5)]"
                style={{ left: `${playPct}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function TimelineLegend({
  phases,
  activeId,
  onSelect,
}: {
  phases: { id: string; name: string; color: string; duration?: number }[];
  activeId?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {phases.map((phase) => {
        const active = activeId === phase.id;
        return (
          <button
            key={phase.id}
            type="button"
            onClick={() => onSelect?.(phase.id)}
            style={active ? { borderColor: `${phase.color}99`, backgroundColor: `${phase.color}1f` } : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-[12px] transition-all",
              onSelect ? "hover:bg-white/[0.07]" : "cursor-default",
              active ? "text-white" : "text-zinc-400",
            )}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: phase.color }} />
            <span className="whitespace-nowrap">{phase.name}</span>
            {phase.duration !== undefined ? <span className="text-[11px] text-zinc-500">{formatDuration(phase.duration)}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
