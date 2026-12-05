"use client";

import { AnalysisHeader, useGate } from "@/components/analysis/page-header";
import { useAnalysis } from "@/components/analysis/analysis-scope";
import {
  ConfidenceChart,
  ConfidenceOverTimeChart,
  PhaseDistributionChart,
  PhaseDurationChart,
  ProbabilityHeatmap,
} from "@/components/analytics/charts";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Stat } from "@/components/ui/stat";
import { CenterLoader } from "@/components/ui/spinner";
import { useModelStatus } from "@/hooks/use-api";
import { PHASE_FALLBACK } from "@/services/phases";
import { SurgicalTimeline } from "@/components/timeline/surgical-timeline";
import { formatDuration, percent } from "@/lib/format";

export function AnalyticsView() {
  const { results, analysis, loading } = useAnalysis();
  const gate = useGate();
  const { data: model } = useModelStatus();
  const definitions = model?.phases?.length ? model.phases : PHASE_FALLBACK;

  return (
    <>
      <AnalysisHeader eyebrow="Analytics" title="Model analytics" />
      {gate ??
        (!results ? (
          <Card>
            <CardBody>
              <CenterLoader
                label={loading ? "Loading analytics…" : (analysis?.message ?? "Analysing video — charts appear when decoding finishes")}
                progress={analysis?.progress}
              />
            </CardBody>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Duration" value={formatDuration(results.summary.duration_s)} note={`${results.processing.frames_analyzed} frames`} />
              <Stat label="Phases" value={`${results.summary.phases_detected} / 7`} note={`${results.summary.transitions} transitions`} />
              <Stat label="Mean confidence" value={percent(results.summary.mean_confidence)} note="over sampled frames" />
              <Stat label="Processing" value={`${results.processing.processing_seconds.toFixed(1)}s`} note={results.processing.device} />
            </div>

            <Card>
              <CardHeader title="Phase map" subtitle="when each phase happens, one lane per phase" />
              <CardBody>
                <SurgicalTimeline
                  phases={results.phases}
                  duration={results.summary.duration_s}
                  height="md"
                  lanes={definitions.map((d) => ({ id: d.id, name: d.name, color: d.color }))}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Probability heat-map" subtitle="model probability for each phase on every sampled frame" />
              <CardBody>
                <ProbabilityHeatmap results={results} phases={definitions.map((d) => ({ id: d.id, name: d.name, color: d.color }))} />
              </CardBody>
            </Card>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader title="Phase duration" subtitle="seconds per detected segment" />
                <CardBody><PhaseDurationChart results={results} /></CardBody>
              </Card>
              <Card>
                <CardHeader title="Mean confidence per phase" subtitle="softmax probability of the decided phase" />
                <CardBody><ConfidenceChart results={results} /></CardBody>
              </Card>
              <Card className="lg:col-span-2">
                <CardHeader title="Confidence over time" subtitle="per sampled frame, after temporal smoothing" />
                <CardBody><ConfidenceOverTimeChart results={results} /></CardBody>
              </Card>
              <Card>
                <CardHeader title="Phase distribution" />
                <CardBody><PhaseDistributionChart results={results} /></CardBody>
              </Card>
              <Card>
                <CardHeader title="Workflow sequence" />
                <CardBody className="flex h-full flex-col justify-center gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {results.phases.map((segment, index) => (
                      <span key={index} className="inline-flex items-center gap-1.5">
                        <span
                          className="rounded-lg border px-2.5 py-1 text-[13px] font-medium text-white"
                          style={{ borderColor: `${segment.color}77`, backgroundColor: `${segment.color}22` }}
                        >
                          {segment.phase_id}
                        </span>
                        {index < results.phases.length - 1 ? <span className="text-zinc-600">→</span> : null}
                      </span>
                    ))}
                  </div>
                  <p className="text-[13px] text-zinc-500">
                    {results.summary.phases_detected} of 7 phases observed · {results.summary.transitions} transitions ·{" "}
                    {formatDuration(results.summary.analysed_duration_s)} covered
                  </p>
                </CardBody>
              </Card>
            </div>
          </>
        ))}
    </>
  );
}
