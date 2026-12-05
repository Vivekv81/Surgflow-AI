# Architecture

## Responsibilities

The project is a modular monolith with a hard frontend/backend split.

* **Next.js (`frontend/`)** — presentation only: routing, upload UX, video playback, the
  timeline, charts and the report screen. It calls FastAPI through a single typed API client
  (`src/services/api.ts`). It contains no inference, no video decoding and no persistence.
* **FastAPI (`backend/`)** — every backend concern: validation, probing, decoding, sampling,
  preprocessing, model loading, inference, temporal decoding, aggregation, persistence,
  report generation and the OpenAPI contract.
* **ML (`ml/`)** — the model definition, dataset manifest builder, training loop and
  evaluation metrics. Imported by the backend (`PhaseNet`, temporal decoding) so training and
  serving share exactly the same code paths.

The optional `/api/*` rewrite in `frontend/next.config.ts` is a transport-level proxy used so
a single origin can serve both apps during development and in preview environments. It
forwards bytes to FastAPI and contains no logic.

## Request lifecycle

```
POST /api/videos/upload
  ├─ extension allow-list
  ├─ stream to disk with a hard size cap + SHA-256
  ├─ OpenCV probe: decode the first frame, read fps/size/duration/codec
  └─ INSERT videos → 201 VideoOut

POST /api/videos/{id}/analyze  → 202 AnalysisStatusOut (status=queued)
  └─ BackgroundTasks → AnalysisPipeline.run(analysis_id)
       ├─ status=extracting  → plan timestamps → decode sampled frames (+JPEG thumbnails)
       ├─ status=inferring   → PhaseNet batches → softmax probabilities
       ├─ status=aggregating → moving average → Viterbi → short-segment removal
       ├─ write data/analyses/{id}/results.json
       └─ status=completed   → summary stored in SQLite
```

Failures are caught in the pipeline, recorded as `status=failed` with the error message, and
surfaced by the status endpoint. A second analysis for a video with a running job returns
`409 Conflict`.

## Storage

```
backend/data/
├── app.db                       SQLite (videos, analyses) with WAL
├── uploads/{video_id}.{ext}     original uploads
└── analyses/{analysis_id}/
    ├── results.json             full frame + phase payload
    └── frames/0000.jpg …        sampled thumbnails served to the UI
```

SQLite is enough for a single-process research service: two tables, no joins across services,
and every query is parameterised in `backend/app/storage/repository.py`.

## Temporal decoding

`ml/models/temporal.py` implements the transparent chain used at inference:

1. centred moving average over the per-frame probability vector (`smoothing_window`);
2. Viterbi decoding of the most likely phase path against a first-order transition matrix
   estimated from the training videos (`transition_penalty` softens the matrix);
3. removal of segments shorter than `min_segment_frames`;
4. segment bookkeeping: start/end timestamps, duration, frame count, mean confidence.

Confidence is always the probability of the decided phase after step 1 — never a derived or
hardcoded value.

## Frontend structure

```
src/app/page.tsx                       dashboard (4-column template layout)
src/app/analyze/page.tsx               upload workspace + processing controls
src/app/analyses/page.tsx              analysis history
src/app/analyses/[id]/                 analysis workspace (player, timeline, analytics, report)
src/components/layout/                 top bar, sidebar, app shell, grid
src/components/dashboard/              workflow overview, video library, session, details panel
src/components/video/                  upload dropzone, player
src/components/timeline/               surgical timeline + legend
src/components/analytics/charts.tsx    Recharts visuals
src/hooks/use-api.ts                   fetch + polling hooks
src/services/api.ts                    typed API client (single source of HTTP truth)
```

Data flows one way: component → hook → `services/api.ts` → FastAPI. Nothing in the frontend
re-implements backend calculations; the timeline, durations, confidences and transitions are
all rendered from API payloads.

## Error handling

* Backend: `AppError` subclasses map to HTTP codes (404, 409, 422, 503) and a single handler
  produces `{"error": {"code", "message", "details"}}`; unexpected exceptions are logged and
  returned as 500 without leaking internals.
* Frontend: the API client throws `ApiError` with the server message; upload, analysis and
  page-level errors are rendered inline next to the relevant control.

## Security posture

Uploads are validated by decoding, stored under opaque UUID names outside the web root, and
streamed through a controlled endpoint. There is no authentication by design (single-tenant
research tool); do not expose it publicly with real patient video.
