"use client";

import Link from "next/link";
import { ArrowRight, BrainCircuit, Film, LineChart, ScanSearch, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/pill";
import { CenterLoader } from "@/components/ui/spinner";
import { Stat, Skeleton } from "@/components/ui/stat";
import { useAnalyses, useAnalysisResults, useModelStatus } from "@/hooks/use-api";
import { formatDuration, percent, relativeTime } from "@/lib/format";
import { PHASE_FALLBACK } from "@/services/phases";

const STEPS = [
  { icon: Film, title: "Upload", text: "Drop in a laparoscopic cholecystectomy recording (MP4, AVI, MOV, MKV)." },
  { icon: ScanSearch, title: "Sample & score", text: "Frames are sampled and scored by a ResNet-18 multi-task network." },
  { icon: BrainCircuit, title: "Decode", text: "Smoothing and Viterbi decoding turn noisy scores into clean phases." },
  { icon: LineChart, title: "Review", text: "Follow the live phase callouts, analytics and exportable reports." },
];

export default function OverviewPage() {
  const { data, loading } = useAnalyses(8, 4000);
  const { data: model } = useModelStatus();
  const items = data?.items ?? [];
  const latest = items.find((item) => item.status === "completed") ?? items[0];
  const { data: results } = useAnalysisResults(latest?.id, latest?.status);
  const pending = latest && latest.status !== "completed" && latest.status !== "failed";
  const done = latest?.status === "completed" && results?.analysis_id === latest.id ? results : null;
  const phases = model?.phases?.length ? model.phases : PHASE_FALLBACK;
  const testMetrics = model?.metadata?.metrics?.test;

  return (
    <div className="stagger grid grid-cols-1 gap-4">
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-indigo-500/[0.12] via-white/[0.02] to-cyan-400/[0.07] px-5 py-8 sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-[90px]" />
        <p className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[12px] text-zinc-300">
          <Sparkles className="h-3.5 w-3.5 text-indigo-300" /> Surgflow AI · surgical workflow analysis
        </p>
        <h1 className="mt-4 max-w-2xl text-[34px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[52px]">
          <span className="text-gradient">Understand every phase</span> of the operation.
        </h1>
        <p className="mt-4 max-w-xl text-[15px] leading-[24px] text-zinc-400 sm:text-[16px]">
          Upload a laparoscopic cholecystectomy recording and get a timestamped seven-phase workflow,
          confidences and exportable reports.
        </p>
        <div className="mt-6">
          <Link href="/analyze">
            <Button variant="primary" size="lg" pill>
              Analyze a video <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <Card>
        <CardHeader
          title="Latest result"
          subtitle={latest ? `${latest.video_filename ?? latest.id.slice(0, 8)} · ${relativeTime(latest.created_at)}` : undefined}
          action={latest ? <StatusPill status={latest.status} /> : null}
        />
        <CardBody>
          {loading && !latest ? (
            <Skeleton className="h-24 w-full" />
          ) : !latest ? (
            <div className="flex min-h-[140px] flex-col items-center justify-center text-center">
              <p className="text-[15px] font-medium text-white">No analyses yet</p>
              <p className="mt-1 text-[13px] text-zinc-500">Your most recent result will appear here.</p>
            </div>
          ) : pending ? (
            <CenterLoader label={latest.message ?? `Processing · ${latest.stage}`} progress={latest.progress} />
          ) : latest.status === "failed" ? (
            <p className="text-[13px] text-rose-300">Failed: {latest.error ?? "unknown error"}</p>
          ) : done ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Duration" value={formatDuration(done.summary.duration_s)} />
                <Stat label="Phases" value={`${done.summary.phases_detected} / 7`} />
                <Stat label="Confidence" value={percent(done.summary.mean_confidence)} />
                <Stat label="Dominant" value={done.summary.dominant_phase} note={done.summary.dominant_phase_name} />
              </div>
              <Link href={`/analyses/${latest.id}/results`}>
                <Button variant="outline" size="md">Full results <ArrowRight className="h-3.5 w-3.5" /></Button>
              </Link>
            </div>
          ) : (
            <CenterLoader label="Loading result…" />
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, index) => (
          <div
            key={title}
            className="group rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-indigo-400/40 hover:bg-white/[0.06]"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/25 to-cyan-400/15 text-indigo-200">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[12px] font-medium text-zinc-600">0{index + 1}</span>
            </div>
            <p className="mt-3 text-[14px] font-medium text-white">{title}</p>
            <p className="mt-1 text-[12.5px] leading-[18px] text-zinc-500">{text}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="The seven phases" subtitle="Laparoscopic cholecystectomy workflow" />
          <CardBody className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {phases.map((phase) => (
              <div key={phase.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: phase.color }} />
                <span className="text-[12px] font-semibold text-zinc-500">{phase.id}</span>
                <span className="truncate text-[13px] text-zinc-200">{phase.name}</span>
              </div>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Model" subtitle={model?.metadata?.name ?? "phase_net"} />
          <CardBody className="space-y-3">
            <Info label="Backbone" value={model?.metadata?.backbone ?? "resnet18"} />
            <Info label="Test accuracy" value={testMetrics?.raw ? percent(testMetrics.raw.accuracy, 1) : "—"} />
            <Info label="With temporal decoding" value={testMetrics?.temporal_per_video ? percent(testMetrics.temporal_per_video.accuracy, 1) : "—"} />
            <p className="text-[12px] leading-[17px] text-zinc-600">
              Research system — not a medical device and not clinically validated.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-zinc-500">{label}</span>
      <span className="font-medium text-zinc-100">{value}</span>
    </div>
  );
}
