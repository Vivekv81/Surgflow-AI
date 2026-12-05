"use client";

import { useRef, useState } from "react";
import { BadgeCheck, FileUp, ShieldAlert, ShieldCheck, ShieldQuestion, Trash2 } from "lucide-react";

import { useAnalysis } from "@/components/analysis/analysis-scope";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { percent } from "@/lib/format";
import { api } from "@/services/api";
import type { AnalysisResults } from "@/types/api";

const LEVELS = {
  high: { label: "High reliability", variant: "success" as const, icon: ShieldCheck, color: "#34d399" },
  medium: { label: "Medium reliability", variant: "warning" as const, icon: ShieldQuestion, color: "#fbbf24" },
  low: { label: "Low reliability", variant: "danger" as const, icon: ShieldAlert, color: "#fb7185" },
  unknown: { label: "Unknown", variant: "quiet" as const, icon: ShieldQuestion, color: "#a1a1aa" },
};

const TEMPLATE = "phase_id,start_s,end_s\nP1,0,45\nP2,45,120\n";

function Gauge({ value, color, label }: { value: number | null | undefined; color: string; label: string }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const fraction = Math.min(Math.max(value ?? 0, 0), 1);
  return (
    <div className="relative h-[150px] w-[150px] shrink-0">
      <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" />
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          style={{ filter: `drop-shadow(0 0 8px ${color}88)`, transition: "stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-white">{percent(value)}</span>
        <span className="mt-1 text-[11px] uppercase tracking-[0.1em] text-zinc-500">{label}</span>
      </div>
    </div>
  );
}

export function CorrectnessCard({ results }: { results: AnalysisResults }) {
  const { reload } = useAnalysis();
  const reliability = results.reliability;
  const verification = results.verification;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!reliability) return null;
  const level = LEVELS[reliability.level] ?? LEVELS.unknown;
  const LevelIcon = level.icon;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await api.verify(results.analysis_id, await file.text());
      reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Verification failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.clearVerification(results.analysis_id);
      reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Correctness"
        subtitle="How far this analysis can be trusted"
        action={
          <Pill variant={level.variant}>
            <LevelIcon className="h-3 w-3" /> {level.label}
          </Pill>
        }
      />
      <CardBody className="space-y-5">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <Gauge
            value={verification ? verification.accuracy : reliability.estimated_correctness}
            color={verification ? "#34d399" : level.color}
            label={verification ? "verified" : "estimated"}
          />
          <div className="grid w-full flex-1 grid-cols-2 gap-3">
            <Metric label="Estimated correctness" value={percent(reliability.estimated_correctness, 1)} note="model's own belief" />
            <Metric label="Raw ↔ smoothed agreement" value={percent(reliability.agreement, 1)} note="per-frame vs decoded" />
            <Metric label="Benchmark accuracy" value={percent(reliability.benchmark_accuracy, 1)} note="held-out test videos" />
            <Metric label="Confident frames" value={percent(reliability.high_confidence_share, 1)} note="probability ≥ 60%" />
          </div>
        </div>

        <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-[12.5px] leading-[19px] text-zinc-400">
          <span className="font-medium text-zinc-200">Estimated</span> is the average probability the model gave to the phase it
          chose — it is not a verified accuracy. To measure real correctness, upload the true phase segments for this video
          below; the accuracy is then computed frame by frame against your labels.
        </p>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-emerald-300" />
              <p className="text-[14px] font-medium text-white">Verify against ground truth</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
                download="ground_truth_template.csv"
                className="inline-flex h-8 items-center rounded-lg border border-white/10 px-3 text-[12.5px] text-zinc-300 transition hover:bg-white/10"
              >
                CSV template
              </a>
              <input ref={input} type="file" accept=".csv,.json,.txt" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
              <Button variant="primary" size="sm" disabled={busy} onClick={() => input.current?.click()}>
                <FileUp className="h-3.5 w-3.5" /> {busy ? "Checking…" : verification ? "Replace labels" : "Upload labels"}
              </Button>
              {verification ? (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove()}>
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              ) : null}
            </div>
          </div>
          <p className="mt-2 text-[12px] text-zinc-500">
            CSV rows <code className="text-zinc-300">phase_id,start_s,end_s</code> (P1–P7, seconds), or a JSON list of the same fields.
          </p>
          {error ? <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-[12.5px] text-rose-200">{error}</p> : null}

          {verification ? (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Verified accuracy" value={percent(verification.accuracy, 1)} note={`${verification.frames_compared} frames`} />
                <Metric label="Per-frame accuracy" value={percent(verification.frame_accuracy, 1)} note="before smoothing" />
                <Metric label="Within ±1 phase" value={percent(verification.adjacent_accuracy, 1)} note="adjacent accuracy" />
                <Metric label="Segments" value={`${verification.segments.length}`} note="ground truth" />
              </div>
              <div className="space-y-2">
                {Object.entries(verification.per_phase).map(([phase, entry]) => (
                  <div key={phase} className="flex items-center gap-3 text-[12.5px]">
                    <span className="w-8 font-semibold text-zinc-300">{phase}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300" style={{ width: `${entry.recall * 100}%` }} />
                    </div>
                    <span className="w-24 text-right text-zinc-400">
                      {percent(entry.recall)} · {entry.support} fr
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
      <p className="text-[11px] uppercase tracking-[0.08em] text-zinc-500">{label}</p>
      <p className="mt-1 text-[20px] font-semibold leading-none text-white">{value}</p>
      {note ? <p className="mt-1 text-[11.5px] text-zinc-500">{note}</p> : null}
    </div>
  );
}
