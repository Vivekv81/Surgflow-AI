import { ArrowUpRight } from "lucide-react";

import { Card, CardBody, CardHeader } from "@/components/ui/card";

const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
const SWAGGER_URL = process.env.NEXT_PUBLIC_API_DOCS_URL ?? `${BASE || "http://127.0.0.1:8000"}/docs`;
const OPENAPI_URL = SWAGGER_URL.replace(/\/docs$/, "/openapi.json");

const GROUPS = [
  {
    title: "System",
    rows: [
      ["GET", "/api/health", "Service, storage and model readiness"],
      ["GET", "/api/model/status", "Checkpoint metadata, phases, measured metrics"],
    ],
  },
  {
    title: "Videos",
    rows: [
      ["POST", "/api/videos/upload", "Multipart upload with content validation"],
      ["GET", "/api/videos", "List uploaded videos"],
      ["GET", "/api/videos/{video_id}", "Video metadata and analysis count"],
      ["GET", "/api/videos/{video_id}/file", "Stream the video (browser-playable H.264, range requests)"],
      ["DELETE", "/api/videos/{video_id}", "Delete a video"],
      ["POST", "/api/videos/{video_id}/analyze", "Queue an analysis (202 + job id)"],
    ],
  },
  {
    title: "Analyses",
    rows: [
      ["GET", "/api/analyses", "List analyses"],
      ["GET", "/api/analyses/{id}", "Status, stage, progress, summary"],
      ["GET", "/api/analyses/{id}/results", "Frames, phases, transitions, model"],
      ["GET", "/api/analyses/{id}/timeline", "Phase segments and transitions"],
      ["GET", "/api/analyses/{id}/export?format=json|csv|pdf", "Downloadable report"],
      ["GET", "/api/analyses/{id}/frames/{index}.jpg", "Sampled frame thumbnail"],
    ],
  },
] as const;

const COLORS: Record<string, string> = {
  GET: "bg-emerald-400/15 text-emerald-300",
  POST: "bg-indigo-400/15 text-indigo-300",
  DELETE: "bg-rose-400/15 text-rose-300",
};

export default function DocsPage() {
  return (
    <div className="stagger grid grid-cols-1 gap-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-indigo-300/80">Developers</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.03em] text-white sm:text-[34px]">API reference</h1>
          <p className="mt-1 max-w-xl text-[14px] text-zinc-400">
            Surgflow AI exposes a typed REST API. Browse the endpoints below or open the interactive Swagger UI.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={SWAGGER_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-medium text-black transition hover:bg-zinc-200 active:scale-95"
          >
            Open Swagger UI <ArrowUpRight className="h-4 w-4" />
          </a>
          <a
            href={OPENAPI_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-[13px] text-zinc-200 transition hover:bg-white/10 active:scale-95"
          >
            openapi.json
          </a>
        </div>
      </div>

      {GROUPS.map((group) => (
        <Card key={group.title}>
          <CardHeader title={group.title} />
          <CardBody className="space-y-1">
            {group.rows.map(([method, path, description]) => (
              <div
                key={method + path}
                className="flex flex-col gap-1 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/[0.04] sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="flex min-w-0 items-center gap-3 sm:w-[46%]">
                  <span className={`w-[58px] shrink-0 rounded-md px-2 py-0.5 text-center text-[11px] font-semibold ${COLORS[method]}`}>
                    {method}
                  </span>
                  <code className="min-w-0 break-all text-[12.5px] text-zinc-200">{path}</code>
                </span>
                <span className="text-[13px] text-zinc-500">{description}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
