"use client";

import { useId, useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatDuration, formatTimestamp } from "@/lib/format";
import type { AnalysisResults } from "@/types/api";

const AXIS = { stroke: "#52525b", fontSize: 11, tickLine: false, axisLine: false } as const;
const GRID = { stroke: "rgba(255,255,255,0.06)", strokeDasharray: "3 6", vertical: false } as const;

interface TipPayload {
  name?: string;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

/** Glass tooltip shared by every chart. */
function GlassTip({
  active,
  payload,
  label,
  format,
  title,
}: {
  active?: boolean;
  payload?: TipPayload[];
  label?: string | number;
  format: (value: number, item: TipPayload) => string;
  title?: (label: string | number | undefined, item: TipPayload) => string;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const color = (item.payload?.color as string | undefined) ?? item.color ?? "#818cf8";
  return (
    <div className="rounded-xl border border-white/10 bg-[#0b0b10]/95 px-3 py-2 shadow-2xl backdrop-blur">
      <p className="flex items-center gap-2 text-[11.5px] text-zinc-400">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        {title ? title(label, item) : String(item.payload?.label ?? item.payload?.name ?? label ?? "")}
      </p>
      <p className="mt-0.5 text-[14px] font-semibold text-white">{format(Number(item.value), item)}</p>
    </div>
  );
}

/** Gradient definitions: one per colour, referenced as url(#id-<hex>). */
function Gradients({ id, colors, vertical = true }: { id: string; colors: string[]; vertical?: boolean }) {
  return (
    <defs>
      {[...new Set(colors)].map((color) => (
        <linearGradient key={color} id={`${id}-${color.slice(1)}`} x1="0" y1="0" x2={vertical ? "0" : "1"} y2={vertical ? "1" : "0"}>
          <stop offset="0%" stopColor={color} stopOpacity={1} />
          <stop offset="100%" stopColor={color} stopOpacity={0.45} />
        </linearGradient>
      ))}
    </defs>
  );
}

export function PhaseDurationChart({ results }: { results: AnalysisResults }) {
  const id = useId().replace(/:/g, "");
  const data = results.phases.map((segment, index) => ({
    name: `${segment.phase_id}${results.phases.filter((s) => s.phase_id === segment.phase_id).length > 1 ? `·${index + 1}` : ""}`,
    label: segment.phase_name,
    seconds: Number(segment.duration_s.toFixed(1)),
    color: segment.color,
  }));

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }} barCategoryGap={10}>
          <Gradients id={id} colors={data.map((d) => d.color)} vertical={false} />
          <CartesianGrid {...GRID} horizontal={false} vertical />
          <XAxis type="number" {...AXIS} tickFormatter={(value: number) => `${value}s`} />
          <YAxis type="category" dataKey="name" width={44} {...AXIS} stroke="#a1a1aa" />
          <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<GlassTip format={(value) => formatDuration(value)} />} />
          <Bar dataKey="seconds" radius={[0, 10, 10, 0]} barSize={18} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={`url(#${id}-${entry.color.slice(1)})`} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ConfidenceChart({ results }: { results: AnalysisResults }) {
  const id = useId().replace(/:/g, "");
  const data = results.phases.map((segment, index) => ({
    name: `${segment.phase_id}${results.phases.filter((s) => s.phase_id === segment.phase_id).length > 1 ? `·${index + 1}` : ""}`,
    label: segment.phase_name,
    confidence: Number((segment.mean_confidence * 100).toFixed(1)),
    color: segment.color,
  }));

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <Gradients id={id} colors={data.map((d) => d.color)} />
          <CartesianGrid {...GRID} />
          <XAxis dataKey="name" {...AXIS} stroke="#a1a1aa" />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value: number) => `${value}%`} {...AXIS} />
          <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<GlassTip format={(value) => `${value}% confidence`} />} />
          <Bar dataKey="confidence" radius={[10, 10, 4, 4]} barSize={34} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={`url(#${id}-${entry.color.slice(1)})`} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ConfidenceOverTimeChart({ results }: { results: AnalysisResults }) {
  const id = useId().replace(/:/g, "");
  const data = results.frames.map((frame) => ({
    time: Number(frame.timestamp_s.toFixed(2)),
    confidence: Number((frame.confidence * 100).toFixed(1)),
  }));
  const end = results.summary.duration_s || data[data.length - 1]?.time || 1;

  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.5} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
          <CartesianGrid {...GRID} />
          {/* Coloured bands show which phase was active in each stretch of time */}
          {results.phases.map((segment, index) => (
            <ReferenceArea key={index} x1={segment.start_s} x2={segment.end_s} fill={segment.color} fillOpacity={0.09} stroke="none" ifOverflow="hidden" />
          ))}
          <XAxis dataKey="time" type="number" domain={[0, end]} {...AXIS} tickFormatter={(value: number) => formatTimestamp(value)} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value: number) => `${value}%`} {...AXIS} />
          <Tooltip
            cursor={{ stroke: "rgba(255,255,255,0.25)", strokeDasharray: "3 4" }}
            content={<GlassTip title={(label) => `t = ${formatTimestamp(Number(label))}`} format={(value) => `${value}% confidence`} />}
          />
          <Area
            type="monotone"
            dataKey="confidence"
            stroke={`url(#${id}-stroke)`}
            strokeWidth={2.5}
            fill={`url(#${id}-fill)`}
            dot={false}
            activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2, fill: "#22d3ee" }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PhaseDistributionChart({ results }: { results: AnalysisResults }) {
  const id = useId().replace(/:/g, "");
  const data = Object.entries(results.summary.phase_durations).map(([phaseId, duration]) => {
    const segment = results.phases.find((item) => item.phase_id === phaseId);
    return { name: phaseId, label: segment?.phase_name ?? phaseId, value: Number(duration.toFixed(1)), color: segment?.color ?? "#818cf8" };
  });
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
      <div className="relative h-[190px] w-[190px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Gradients id={id} colors={data.map((d) => d.color)} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} cornerRadius={8} stroke="none" isAnimationActive={false}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={`url(#${id}-${entry.color.slice(1)})`} />
              ))}
            </Pie>
            <Tooltip content={<GlassTip format={(value) => `${formatDuration(value)} · ${Math.round((value / total) * 100)}%`} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[24px] font-semibold leading-none text-white">{formatDuration(total)}</span>
          <span className="mt-1 text-[11px] uppercase tracking-[0.1em] text-zinc-500">analysed</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2">
        {data.map((entry) => (
          <li key={entry.name} className="flex items-center gap-2.5 text-[13px]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="truncate text-zinc-300">{entry.label}</span>
            <span className="ml-auto shrink-0 text-zinc-500">{Math.round((entry.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Heat-map of the model's probability for each phase on every sampled frame. */
export function ProbabilityHeatmap({
  results,
  phases,
}: {
  results: AnalysisResults;
  phases: { id: string; name: string; color: string }[];
}) {
  const frames = results.frames;
  const cell = useMemo(() => ({ rowH: 22, gap: 3 }), []);
  const rows = phases.length;
  const height = rows * cell.rowH + (rows - 1) * cell.gap;
  const columns = Math.max(frames.length, 1);
  const end = results.summary.duration_s;

  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 sm:grid-cols-[150px_minmax(0,1fr)]">
      <div className="flex flex-col" style={{ gap: cell.gap }}>
        {phases.map((phase) => (
          <div key={phase.id} className="flex items-center gap-2 text-[12px] text-zinc-400" style={{ height: cell.rowH }}>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: phase.color }} />
            <span className="font-semibold text-zinc-300">{phase.id}</span>
            <span className="hidden truncate sm:inline">{phase.name}</span>
          </div>
        ))}
      </div>
      <div>
        <svg viewBox={`0 0 ${columns} ${height}`} preserveAspectRatio="none" className="w-full rounded-lg" style={{ height }} role="img" aria-label="Phase probability heat-map">
          {frames.map((frame, x) =>
            phases.map((phase, y) => {
              const value = frame.probabilities[phase.id] ?? 0;
              return (
                <rect key={`${x}-${y}`} x={x} y={y * (cell.rowH + cell.gap)} width={1.02} height={cell.rowH} rx={0.15} fill={phase.color} fillOpacity={0.06 + value * 0.94}>
                  <title>{`${formatTimestamp(frame.timestamp_s)} · ${phase.id} ${Math.round(value * 100)}%`}</title>
                </rect>
              );
            }),
          )}
        </svg>
        <div className="mt-2 flex justify-between text-[11px] text-zinc-500">
          <span>0:00</span>
          <span>{formatTimestamp(end / 2)}</span>
          <span>{formatTimestamp(end)}</span>
        </div>
      </div>
    </div>
  );
}
