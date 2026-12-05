"use client";

import { Download, FileJson, FileSpreadsheet, FileText } from "lucide-react";

import { AnalysisHeader, useGate } from "@/components/analysis/page-header";
import { useAnalysis } from "@/components/analysis/analysis-scope";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CenterLoader } from "@/components/ui/spinner";
import { formatBytes, percent } from "@/lib/format";
import { api } from "@/services/api";

const EXPORTS = [
  { format: "json" as const, label: "JSON", icon: FileJson, hint: "Full predictions, every frame" },
  { format: "csv" as const, label: "CSV", icon: FileSpreadsheet, hint: "Frame table for spreadsheets" },
  { format: "pdf" as const, label: "PDF", icon: FileText, hint: "Printable summary with correctness" },
];

export function ReportsView() {
  const { results, analysis, video, loading } = useAnalysis();
  const gate = useGate();

  return (
    <>
      <AnalysisHeader eyebrow="Reports" title="Export reports" />
      {gate ??
        (!results ? (
          <Card>
            <CardBody>
              <CenterLoader
                label={loading ? "Loading report…" : (analysis?.message ?? "Analysing video — reports unlock when decoding finishes")}
                progress={analysis?.progress}
              />
            </CardBody>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {EXPORTS.map(({ format, label, icon: Icon, hint }) => (
                <a
                  key={format}
                  href={api.exportUrl(results.analysis_id, format)}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400/40 hover:bg-white/[0.06]"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/25 to-cyan-400/15 text-indigo-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-white">Export {label}</p>
                    <p className="text-[12px] text-zinc-500">{hint}</p>
                  </div>
                  <Download className="ml-auto h-4 w-4 text-zinc-500 transition-transform group-hover:translate-y-0.5 group-hover:text-white" />
                </a>
              ))}
            </div>

            <Card>
              <CardHeader title="Processing details" />
              <CardBody>
                <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-3">
                  <Item label="Analysis" value={results.analysis_id.slice(0, 12)} />
                  <Item label="Video" value={`${results.video.width}×${results.video.height}`} />
                  <Item label="Size" value={video ? formatBytes(video.size_bytes) : "—"} />
                  <Item label="Frames" value={`${results.processing.frames_analyzed}`} />
                  <Item label="Sampling" value={`${results.processing.sample_interval_s}s`} />
                  <Item label="Smoothing" value={`${results.processing.temporal.smoothing_window} frames`} />
                  <Item label="Viterbi" value={results.processing.temporal.viterbi ? "enabled" : "disabled"} />
                  <Item label="Processing" value={`${results.processing.processing_seconds.toFixed(1)}s`} />
                  <Item label="Device" value={results.processing.device} />
                  <Item label="Estimated correctness" value={percent(results.reliability?.estimated_correctness, 1)} />
                  <Item label="Benchmark accuracy" value={percent(results.reliability?.benchmark_accuracy, 1)} />
                  <Item
                    label="Verified accuracy"
                    value={results.verification ? percent(results.verification.accuracy, 1) : "not verified"}
                  />
                </div>
              </CardBody>
            </Card>

            <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] px-5 py-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-amber-300">Research use only</p>
              <p className="mt-1.5 text-[13px] leading-[19px] text-amber-100/70">
                Predictions are model outputs on research data, not clinical findings. This system is not a medical
                device, is not clinically validated and must not be used for diagnosis or intra-operative decisions.
              </p>
            </div>
          </>
        ))}
    </>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.08em] text-zinc-500">{label}</p>
      <p className="mt-0.5 truncate text-zinc-200">{value}</p>
    </div>
  );
}
