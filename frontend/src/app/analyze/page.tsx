"use client";

import Link from "next/link";

import { UploadDropzone } from "@/components/video/upload-dropzone";
import { Card, CardBody, CardHeader, Panel } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pill, StatusPill } from "@/components/ui/pill";
import { useAnalyses, useModelStatus } from "@/hooks/use-api";
import { formatDuration, relativeTime } from "@/lib/format";

export default function AnalyzePage() {
  const { data: model } = useModelStatus();
  const { data: analysesData } = useAnalyses(6, 6000);
  const analyses = analysesData?.items ?? [];

  return (
    <div className="stagger grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <UploadDropzone />
      </div>

      <div className="flex min-w-0 flex-col gap-2.5">
        <Card>
          <CardHeader
            title="Inference model"
            action={<Pill variant={model?.available ? "success" : "warning"}>{model?.available ? "ready" : "offline"}</Pill>}
          />
          <CardBody className="space-y-1.5 pt-2">
            <Row label="Checkpoint" value={model?.metadata?.name ?? "—"} />
            <Row label="Backbone" value={model?.metadata?.backbone ?? "resnet18"} />
            <Row label="Trained on" value={model?.metadata?.dataset ?? "—"} />
            <Row label="Device" value={model?.device ?? "cpu"} />
            <Row
              label="Test accuracy"
              value={
                model?.metadata?.metrics?.test?.raw
                  ? `${(model.metadata.metrics.test.raw.accuracy * 100).toFixed(1)}%`
                  : "—"
              }
            />
            <Row
              label="Temporal accuracy"
              value={
                model?.metadata?.metrics?.test?.temporal_per_video
                  ? `${(model.metadata.metrics.test.temporal_per_video.accuracy * 100).toFixed(1)}%`
                  : "—"
              }
            />
          </CardBody>
        </Card>

        <Card className="flex-1">
          <CardHeader title="Recent sessions" action={<Link href="/analyses"><Button size="sm">All</Button></Link>} />
          <CardBody className="space-y-1.5 pt-2">
            {analyses.length === 0 ? (
              <p className="py-3 text-[12px] text-[#5f5f67]">No analyses yet.</p>
            ) : (
              analyses.map((analysis) => (
                <Panel key={analysis.id} className="p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/analyses/${analysis.id}`}
                      className="min-w-0 truncate text-[12px] text-[#dcdce1] hover:text-white"
                    >
                      {analysis.video_filename ?? analysis.id.slice(0, 8)}
                    </Link>
                    <StatusPill status={analysis.status} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#5f5f67]">
                    <span>{relativeTime(analysis.created_at)}</span>
                    <span>
                      {analysis.summary
                        ? `${analysis.summary.phases_detected} phases · ${formatDuration(analysis.summary.duration_s)}`
                        : `${analysis.progress}% · ${analysis.stage}`}
                    </span>
                  </div>
                </Panel>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[12px] text-[#5f5f67]">{label}</span>
      <span className="max-w-[62%] truncate text-[12px] text-[#c9c9cf]">{value}</span>
    </div>
  );
}
