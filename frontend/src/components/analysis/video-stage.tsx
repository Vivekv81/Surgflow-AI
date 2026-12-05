"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface StagePhase {
  id: string;
  name: string;
  color: string;
  /** Time range of the first detected segment, if the phase was observed. */
  range?: string;
  detected: boolean;
}

/** 4 cm in CSS pixels (96 dpi). The leader line ends this far from the video centre. */
const LEADER_PX = (4 * 96) / 2.54;

type Side = "left" | "right" | "top" | "bottom";
interface Line {
  d: string;
  len: number;
  end: { x: number; y: number };
  color: string;
}

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Video surrounded by the seven phase labels. The label of the phase detected at the
 * current second is connected to a point 4 cm from the middle of the video by an
 * animated leader line. On phones the labels sit above/below the video instead.
 */
export function VideoStage({
  phases,
  activeId,
  showLine,
  onSelect,
  children,
}: {
  phases: StagePhase[];
  activeId?: string;
  showLine: boolean;
  onSelect?: (id: string) => void;
  children: ReactNode;
}) {
  const wide = useWide();
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [line, setLine] = useState<Line | null>(null);

  const split = Math.ceil(phases.length / 2);
  const first = phases.slice(0, split);
  const second = phases.slice(split);

  const measure = useCallback(() => {
    const stage = stageRef.current;
    const video = videoRef.current;
    const label = activeId ? labelRefs.current[activeId] : null;
    const phase = phases.find((item) => item.id === activeId);
    if (!showLine || !stage || !video || !label || !phase) {
      setLine(null);
      return;
    }
    const s = stage.getBoundingClientRect();
    const v = video.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    const vx = v.left - s.left;
    const vy = v.top - s.top;
    const cx = vx + v.width / 2;
    const cy = vy + v.height / 2;
    const lx = l.left - s.left;
    const ly = l.top - s.top;

    let side: Side;
    if (wide) side = lx + l.width / 2 < cx ? "left" : "right";
    else side = ly + l.height / 2 < cy ? "top" : "bottom";

    const inset = 14;
    let anchor: { x: number; y: number };
    let elbow: { x: number; y: number };
    let end: { x: number; y: number };
    if (side === "left" || side === "right") {
      anchor = { x: side === "left" ? lx + l.width : lx, y: ly + l.height / 2 };
      elbow = { x: side === "left" ? vx : vx + v.width, y: anchor.y };
      end = {
        x: clamp(cx + (side === "left" ? -LEADER_PX : LEADER_PX), vx + inset, vx + v.width - inset),
        y: cy,
      };
    } else {
      anchor = { x: lx + l.width / 2, y: side === "top" ? ly + l.height : ly };
      elbow = { x: anchor.x, y: side === "top" ? vy : vy + v.height };
      end = {
        x: cx,
        y: clamp(cy + (side === "top" ? -LEADER_PX : LEADER_PX), vy + inset, vy + v.height - inset),
      };
    }
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
    setLine({
      d: `M ${anchor.x} ${anchor.y} L ${elbow.x} ${elbow.y} L ${end.x} ${end.y}`,
      len: Math.ceil(dist(anchor, elbow) + dist(elbow, end)) + 2,
      end,
      color: phase.color,
    });
  }, [activeId, phases, showLine, wide]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const renderLabel = (phase: StagePhase, align: "left" | "right" | "center") => {
    const active = phase.id === activeId;
    return (
      <button
        key={phase.id}
        ref={(element) => {
          labelRefs.current[phase.id] = element;
        }}
        type="button"
        disabled={!phase.detected}
        onClick={() => onSelect?.(phase.id)}
        style={
          active
            ? { borderColor: phase.color, boxShadow: `0 0 28px -4px ${phase.color}88`, backgroundColor: `${phase.color}1f` }
            : undefined
        }
        className={cn(
          "group relative min-w-0 rounded-xl border px-3 py-2 transition-all duration-300 disabled:cursor-default",
          wide ? "w-full" : "flex-1 basis-[calc(50%-4px)] sm:basis-auto",
          align === "right" && wide && "text-right",
          active
            ? "scale-[1.04] text-white"
            : phase.detected
              ? "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:bg-white/[0.07]"
              : "border-white/[0.05] bg-transparent text-zinc-600",
        )}
      >
        <span
          className={cn(
            "flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em]",
            align === "right" && wide && "flex-row-reverse",
          )}
        >
          <span
            className={cn("h-2 w-2 shrink-0 rounded-full transition-transform", active && "scale-125")}
            style={{ backgroundColor: phase.color, opacity: phase.detected ? 1 : 0.35 }}
          />
          {phase.id}
          {phase.range ? <span className="font-normal normal-case tracking-normal text-zinc-500">{phase.range}</span> : null}
        </span>
        <span className="mt-0.5 block text-[12.5px] font-medium leading-[16px] sm:text-[13px]">{phase.name}</span>
      </button>
    );
  };

  return (
    <div ref={stageRef} className="relative">
      {wide ? (
        <div className="grid grid-cols-[minmax(150px,210px)_minmax(0,1fr)_minmax(150px,210px)] items-stretch gap-10 xl:gap-14">
          <div className="flex flex-col justify-center gap-3">{first.map((phase) => renderLabel(phase, "right"))}</div>
          <div ref={videoRef} className="self-center">
            {children}
          </div>
          <div className="flex flex-col justify-center gap-3">{second.map((phase) => renderLabel(phase, "left"))}</div>
        </div>
      ) : (
        <div className="flex flex-col gap-10">
          <div className="flex flex-wrap gap-2">{first.map((phase) => renderLabel(phase, "center"))}</div>
          <div ref={videoRef}>{children}</div>
          <div className="flex flex-wrap gap-2">{second.map((phase) => renderLabel(phase, "center"))}</div>
        </div>
      )}

      <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible" aria-hidden>
        {line ? (
          <g key={`${activeId}-${wide}`} style={{ filter: `drop-shadow(0 0 5px ${line.color})` }}>
            <path
              d={line.d}
              fill="none"
              stroke={line.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="leader-path"
              style={{ ["--len" as string]: line.len } as React.CSSProperties}
            />
            <circle cx={line.end.x} cy={line.end.y} r={9} fill={line.color} opacity={0.35} className="leader-ripple" />
            <circle cx={line.end.x} cy={line.end.y} r={4.5} fill={line.color} stroke="#fff" strokeWidth={1.5} className="leader-dot" />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
