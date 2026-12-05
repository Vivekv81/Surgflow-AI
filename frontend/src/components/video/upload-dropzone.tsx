"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, FileVideo, Loader2, Play, UploadCloud, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Panel } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { formatBytes, formatDuration, formatTimestamp } from "@/lib/format";
import { api } from "@/services/api";
import type { AnalysisParams, AnalysisStatusResponse, Video } from "@/types/api";
import { cn } from "@/lib/utils";

const ACCEPTED = [".mp4", ".avi", ".mov", ".mkv"];
const MAX_MB = 200;

const DEFAULT_PARAMS: AnalysisParams = {
  sample_interval_s: 2,
  max_frames: 180,
  smoothing_window: 5,
  min_segment_frames: 2,
  use_viterbi: true,
};

export function UploadDropzone() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [video, setVideo] = useState<Video | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useState<AnalysisParams>(DEFAULT_PARAMS);
  const [analysis, setAnalysis] = useState<AnalysisStatusResponse | null>(null);

  const pickFile = useCallback((candidate: File) => {
    setError(null);
    setAnalysis(null);
    setVideo(null);
    const extension = candidate.name.slice(candidate.name.lastIndexOf(".")).toLowerCase();
    if (!ACCEPTED.includes(extension)) {
      setError(`Unsupported format "${extension}". Upload MP4, AVI, MOV or MKV.`);
      setFile(null);
      return;
    }
    if (candidate.size > MAX_MB * 1024 * 1024) {
      setError(`File is ${formatBytes(candidate.size)}. The limit is ${MAX_MB} MB.`);
      setFile(null);
      return;
    }
    setFile(candidate);
  }, []);

  const upload = useCallback(async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setProgress(0);
    try {
      const uploaded = await api.uploadVideo(file, setProgress);
      setVideo(uploaded);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }, [file]);

  const analyse = useCallback(async () => {
    if (!video) return;
    setError(null);
    setBusy(true);
    try {
      const started = await api.startAnalysis(video.id, params);
      setAnalysis(started);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the analysis");
      setBusy(false);
    }
  }, [params, video]);

  useEffect(() => {
    if (!analysis || analysis.status === "completed" || analysis.status === "failed") return;
    const timer = setInterval(async () => {
      try {
        const next = await api.analysis(analysis.id);
        setAnalysis(next);
        if (next.status === "completed") {
          setBusy(false);
          router.push(`/analyses/${next.id}`);
        }
        if (next.status === "failed") setBusy(false);
      } catch {
        /* keep polling */
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [analysis, router]);

  const active = analysis && analysis.status !== "completed" && analysis.status !== "failed";

  return (
    <div className="space-y-2.5">
      <Card>
        <CardHeader
          title="Video analysis workspace"
          subtitle="Upload a laparoscopic cholecystectomy recording to map its surgical workflow"
          action={<Pill variant="quiet">max {MAX_MB} MB</Pill>}
        />
        <CardBody className="pt-2.5">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const dropped = event.dataTransfer.files?.[0];
              if (dropped) pickFile(dropped);
            }}
            className={cn(
              "flex min-h-[148px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed px-4 py-6 text-center transition-colors duration-150",
              dragging
                ? "border-[#3f65ff] bg-[#141a33]"
                : "border-[#24242b] bg-[#101013] hover:border-[#34343d] hover:bg-[#121217]",
            )}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#26262e] bg-[#16161b]">
              <UploadCloud className="h-4 w-4 text-[#9c9ca4]" strokeWidth={1.7} />
            </span>
            <div>
              <p className="text-[13px] font-medium text-[#e6e6e9]">
                {file ? file.name : "Drag and drop a surgical video"}
              </p>
              <p className="mt-0.5 text-[12px] text-[#6f6f77]">
                {file
                  ? `${formatBytes(file.size)} · ready to upload`
                  : "or click to browse · MP4, AVI, MOV, MKV"}
              </p>
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED.join(",")}
            className="hidden"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) pickFile(selected);
            }}
          />

          {error ? (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#4a2027] bg-[#221014] px-2.5 py-2 text-[12px] text-[#ff9aa7]">
              <AlertCircle className="mt-[1px] h-3 w-3 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {file && !video ? (
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="primary" size="md" onClick={upload} disabled={busy}>
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <UploadCloud className="h-3 w-3" />}
                {busy ? "Uploading" : "Upload video"}
              </Button>
              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setFile(null);
                  setProgress(0);
                }}
                disabled={busy}
              >
                <X className="h-3 w-3" /> Clear
              </Button>
              {busy || progress > 0 ? (
                <div className="ml-auto flex items-center gap-2">
                  <div className="h-[3px] w-24 overflow-hidden rounded-full bg-[#1e1e24]">
                    <div className="h-full bg-[#2f56f6] transition-[width]" style={{ width: `${progress}%` }} />
                  </div>
                  <span className="text-[12px] text-[#84848c]">{Math.round(progress)}%</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {video ? (
            <div className="mt-3 rounded-[12px] border border-[#1b1b20] bg-[#101013] p-2.5">
              <div className="flex items-start gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#26262e] bg-[#16161b]">
                  <FileVideo className="h-3.5 w-3.5 text-[#9c9ca4]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-[#e6e6e9]">{video.filename}</p>
                  <p className="mt-0.5 text-[11px] text-[#6f6f77]">
                    {video.metadata.width}×{video.metadata.height} · {video.metadata.fps} fps ·{" "}
                    {formatDuration(video.metadata.duration_s)} · {video.metadata.codec ?? "codec n/a"}
                  </p>
                </div>
                <Pill variant="success">
                  <CheckCircle2 className="h-2.5 w-2.5" /> stored
                </Pill>
              </div>
              <video
                src={api.streamUrl(video.id)}
                controls
                className="mt-2.5 w-full rounded-lg border border-[#1b1b20] bg-black"
              />
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Processing controls"
          subtitle="Sampling and temporal decoding parameters"
          action={
            <Button size="sm" variant="accent" onClick={analyse} disabled={!video || busy}>
              {busy && active ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              Run analysis
            </Button>
          }
        />
        <CardBody className="grid grid-cols-1 gap-2 pt-2.5 sm:grid-cols-2">
          <ControlRow label="Sample interval">
            <select
              value={params.sample_interval_s}
              onChange={(event) =>
                setParams({ ...params, sample_interval_s: Number(event.target.value) })
              }
              className="rounded-md border border-[#23232a] bg-[#141418] px-1.5 py-1 text-[12px] text-[#d6d6dc] outline-none"
            >
              {[1, 2, 5, 10].map((value) => (
                <option key={value} value={value}>
                  {value}s
                </option>
              ))}
            </select>
          </ControlRow>
          <ControlRow label="Max frames">
            <input
              type="number"
              min={8}
              max={600}
              value={params.max_frames}
              onChange={(event) => setParams({ ...params, max_frames: Number(event.target.value) })}
              className="w-16 rounded-md border border-[#23232a] bg-[#141418] px-1.5 py-1 text-[12px] text-[#d6d6dc] outline-none"
            />
          </ControlRow>
          <ControlRow label="Smoothing window">
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={1}
                max={21}
                step={2}
                value={params.smoothing_window}
                onChange={(event) => setParams({ ...params, smoothing_window: Number(event.target.value) })}
                className="w-24"
              />
              <span className="text-[12px] text-[#84848c]">{params.smoothing_window}</span>
            </div>
          </ControlRow>
          <ControlRow label="Viterbi decoding">
            <button
              type="button"
              onClick={() => setParams({ ...params, use_viterbi: !params.use_viterbi })}
              className={cn(
                "h-4 w-7 rounded-full border transition-colors",
                params.use_viterbi ? "border-[#2f56f6] bg-[#2f56f6]" : "border-[#2a2a32] bg-[#1a1a1f]",
              )}
              aria-pressed={params.use_viterbi}
            >
              <span
                className={cn(
                  "block h-3 w-3 rounded-full bg-white transition-transform",
                  params.use_viterbi ? "translate-x-3.5" : "translate-x-0.5",
                )}
              />
            </button>
          </ControlRow>
        </CardBody>
      </Card>

      {analysis ? (
        <Panel className="p-3">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-medium text-[#e6e6e9]">{analysis.message ?? analysis.status}</p>
            <Pill variant={analysis.status === "failed" ? "danger" : analysis.status === "completed" ? "success" : "accent"}>
              {analysis.status}
            </Pill>
          </div>
          <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#1e1e24]">
            <div
              className="h-full bg-[#2f56f6] transition-[width] duration-500"
              style={{ width: `${analysis.progress}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6f6f77]">
            <span>{analysis.stage}</span>
            <span>
              {analysis.summary
                ? `${analysis.summary.frames_analyzed} frames · ${analysis.summary.phases_detected} phases · ${formatTimestamp(analysis.summary.duration_s)}`
                : `${analysis.progress}%`}
            </span>
          </div>
          {analysis.error ? <p className="mt-1.5 text-[12px] text-[#ff9aa7]">{analysis.error}</p> : null}
          {analysis.status === "completed" ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => router.push(`/analyses/${analysis.id}`)}
            >
              Open analysis
            </Button>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}

function ControlRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1b1b20] bg-[#111113] px-2.5 py-1.5">
      <span className="text-[12px] text-[#8b8b93]">{label}</span>
      {children}
    </div>
  );
}
