# Surgflow AI

AI-powered surgical workflow analysis for laparoscopic cholecystectomy videos. Upload a
recording, and the system decodes it, samples frames, scores every frame with a trained
PyTorch model, temporally decodes the probabilities and returns the seven-phase workflow
with timestamps, durations, confidences, transitions and downloadable reports.

> **Research and educational system.** It is not a medical device, is not clinically
> validated and must not be used for diagnosis or intra-operative decisions.

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router), TypeScript, React 19, Tailwind CSS v4, Recharts, Lucide |
| Backend | Python 3.12, FastAPI, Pydantic v2, Uvicorn, OpenCV, NumPy, SQLite |
| ML | PyTorch 2.15 (CPU), Torchvision ResNet-18, scikit-learn, NumPy |
| Storage | SQLite + local filesystem (`backend/data`) |

---

## What it actually does

```
Upload → FastAPI validation → OpenCV probe → frame sampling → preprocessing
      → PyTorch inference → temporal decoding → phase aggregation → SQLite + JSON
      → Next.js dashboard / timeline / analytics → JSON, CSV, PDF export
```

* **Upload**: MP4/AVI/MOV/MKV up to 200 MB (configurable). The file is validated by
  decoding it, never by trusting its extension.
* **Sampling**: frames are sampled on a configurable interval, capped at a configurable
  frame count, and every prediction keeps the original video timestamp.
* **Inference**: a real multi-task CNN (ResNet-18 trunk with a 7-way phase head and a
  7-way instrument-presence head) runs on every sampled frame; the returned probabilities
  are genuine forward passes, never hardcoded values.
* **Temporal decoding**: moving average → Viterbi decoding against a transition matrix
  estimated from the training videos → short-segment removal.
* **Output**: frame predictions with all seven class probabilities, phase segments
  (start/end/duration/mean confidence), transitions and a summary — served as typed JSON
  and exportable as JSON, CSV and PDF.

---

## Measured model performance

Trained (not fine-tuned end to end) on **3,192 frames from 30 Cholec80 videos** sampled from
the CholecT50 frame release, labelled with the official CAMMA phase annotations. Splits are
**by video** (20 train / 5 validation / 5 test), so no frame of a test video is ever seen
during fitting.

| Split | Frame accuracy | Macro F1 | Adjacent accuracy (±1 phase) |
| --- | --- | --- | --- |
| Validation (470 frames) | 0.560 | 0.401 | 0.689 |
| Validation + temporal decoding | 0.740 | 0.563 | 0.851 |
| **Test (522 frames)** | **0.550** | **0.423** | **0.701** |
| **Test + temporal decoding (per video)** | **0.805** | **0.602** | **0.902** |

Per-phase F1 on the test videos: P1 0.44, P2 0.64, P3 0.40, P4 0.61, P5 0.10, P6 0.39,
P7 0.39. The packaging phase (P5) is the weakest class and has the fewest training frames.

These numbers are measured, not estimated, and they are **not** state of the art: they come
from a frozen ImageNet trunk with linear task heads, a deliberately small training set and a
single 224 px view per frame. See `docs/ML.md` for the full protocol, the metrics artefact
(`ml/checkpoints/metrics.json`) and how this differs from the original EndoNet.

---

## Quick start

Prerequisites: Python 3.12, Node.js 20+, ~2 GB free disk, no GPU required.

```bash
# 1. Backend dependencies (CPU torch wheel)
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements-dev.txt \
    --extra-index-url https://download.pytorch.org/whl/cpu

# 2. Frontend dependencies
cd frontend && npm ci --legacy-peer-deps && cd ..

# 3. Train (or install) a checkpoint - see docs/DATASET.md
.venv/bin/python -m ml.training.train_phase_net \
    --manifest ml/data/manifest_cholect50.csv \
    --frames-root data/cholect50_frames \
    --output ml/checkpoints/phase_net.pt

# 4. Run both services
PYTHONPATH=backend:. .venv/bin/uvicorn app.main:app --app-dir backend --port 8000 &
cd frontend && API_PROXY_TARGET=http://127.0.0.1:8000 npm run dev
```

Then open <http://localhost:3000> (frontend) and <http://localhost:8000/docs> (Swagger).

`.env.example` documents every setting. The backend also accepts a `backend/.env` file.

### Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | frontend | Absolute FastAPI URL. Empty = same origin + rewrite proxy |
| `API_PROXY_TARGET` | frontend (dev) | Where `/api/*` is forwarded when the base URL is empty |
| `DATA_DIR` | backend | Uploads, SQLite database and analysis artefacts |
| `MODEL_CHECKPOINT` | backend | Trained checkpoint path |
| `MODEL_DEVICE` | backend | `cpu` or `cuda` |
| `MAX_UPLOAD_MB` | backend | Upload size limit |
| `SAMPLE_INTERVAL_S`, `MAX_SAMPLED_FRAMES` | backend | Default frame sampling |
| `SMOOTHING_WINDOW`, `MIN_SEGMENT_FRAMES`, `USE_VITERBI` | backend | Temporal decoding defaults |
| `CORS_ORIGINS` | backend | Allowed browser origins (comma separated) |

---

## API

Swagger UI: `/docs`, OpenAPI schema: `/openapi.json`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Service, storage and model readiness |
| GET | `/api/model/status` | Checkpoint metadata, phases, measured metrics |
| POST | `/api/videos/upload` | Multipart upload, content validation, metadata extraction |
| GET | `/api/videos` | List uploaded videos |
| GET | `/api/videos/{video_id}` | Video metadata and analysis count |
| GET | `/api/videos/{video_id}/file` | Stream the stored video (range requests) |
| DELETE | `/api/videos/{video_id}` | Delete a video |
| POST | `/api/videos/{video_id}/analyze` | Queue an analysis (202 + job id) |
| GET | `/api/analyses` | List analyses |
| GET | `/api/analyses/{id}` | Status, stage, progress, summary |
| GET | `/api/analyses/{id}/results` | Full results (frames, phases, transitions, model) |
| GET | `/api/analyses/{id}/timeline` | Phase segments and transitions |
| GET | `/api/analyses/{id}/export?format=json\|csv\|pdf` | Downloadable report |
| GET | `/api/analyses/{id}/frames/{index}.jpg` | Sampled frame thumbnail |

Processing runs in a FastAPI background task; the frontend polls the status endpoint and
shows the stage (`extracting → inferring → aggregating → completed`).

---

## Project structure

```
backend/                 Python FastAPI service (all backend logic lives here)
  app/api/routes/        health, model, videos, analyses
  app/core/              settings, logging, errors, phase definitions
  app/inference/         PyTorch inference engine
  app/preprocessing/     frame -> tensor pipeline
  app/reports/           CSV and PDF reports
  app/schemas/           Pydantic request/response models
  app/services/          analysis pipeline and API-facing services
  app/storage/           SQLite repositories and filesystem helpers
  app/temporal/          temporal aggregation
  app/video/             probing and frame extraction
  tests/                 pytest suite
frontend/                Next.js frontend only (no backend logic)
  src/app/               dashboard, analyze workspace, analyses, analysis workspace
  src/components/        layout, dashboard, video, timeline, analytics, ui
  src/hooks, lib, services, types
ml/                      PyTorch model, dataset loading, training, evaluation
  models/                phase_net (inference), endonet (reference), temporal
  datasets/              manifest builder, video-level splits
  training/              training + checkpoint export
  evaluation/            metrics
  checkpoints/           trained checkpoint + measured metrics
scripts/                 dataset downloader, API smoke test, local runner
docs/                    architecture, ML, dataset, deployment
```

---

## Testing

```bash
# Backend + ML (22 tests)
PYTHONPATH=backend:. .venv/bin/pytest

# Frontend components (10 tests)
cd frontend && npx vitest run

# Type checking and production build
cd frontend && npx tsc --noEmit && npm run build

# End-to-end API flow against a running backend
PYTHONPATH=backend:. .venv/bin/python scripts/smoke_test_api.py --video docs/samples/demo_cholec.mp4
```

`docs/samples/demo_cholec.mp4` is a 22 s / 640×358 clip rebuilt from real CholecT50 frames of
`video52` (the frames stored with a completed analysis, held for their original 2 s spacing).
Rebuild it from any stored analysis without re-downloading anything:

```bash
.venv/bin/python scripts/build_demo_video.py \
    --analysis backend/data/analyses/<analysis_id> --output docs/samples/demo_cholec.mp4
```

Backend tests cover the health/model endpoints, upload rejection (wrong extension, non-video
bytes), the full upload → analyse → results → timeline → export flow, frame extraction with
timestamp preservation, temporal aggregation, phase mapping, checkpoint loading, Viterbi
decoding, the metrics implementation and PDF/CSV generation. Frontend tests cover formatting,
timeline rendering/seeking and status rendering.

---

## Deployment

The backend (FastAPI + PyTorch) deploys as a Docker web service on **Render's free plan**
(`render.yaml`) and the frontend on **Vercel** (root directory `frontend`). Railway uses the same
`Dockerfile` but is no longer free long-term. Free-plan limits (512 MB RAM, sleeping, ephemeral
disk) and the exact click-by-click steps are in `docs/DEPLOYMENT.md`.

Short version: push to GitHub → Render **Blueprint** from the repo → Vercel project with Root
Directory `frontend` and `NEXT_PUBLIC_API_BASE_URL=<render url>` → set `CORS_ORIGINS=<vercel url>`
on Render.

## Known limitations

* The model is trained on a ~3.2k-frame subset, not the full Cholec80 release (75 GB behind a
  registration form). Accuracy is therefore modest and per-phase recall for packaging (P5)
  is weak.
* Only frame-level visual features are used; no optical flow, no fine-tuned trunk, no
  hierarchical HMM, and instrument heads are trained but not surfaced in the UI.
* Instrument detection is a research output of the multi-task head; no bounding boxes.
* Processing is CPU-only and single-process; a 30-minute video at a 2 s interval takes
  seconds to a minute depending on the host.
* Uploads are stored unencrypted on the local filesystem; there is no authentication, no
  multi-user isolation and no retention policy. Do not upload real patient data.
* No clinical validation, no regulatory clearance, no HIPAA/GDPR claim.

## Dataset and licensing

Frames come from the CholecT50 frame release (derived from Cholec80, CAMMA, University of
Strasbourg) and phase/instrument annotations from the official CAMMA Cholec80 label bundle.
Cholec80 is released under **CC-BY-NC-SA 4.0** (non-commercial, share-alike, attribution) —
this project therefore cannot be used commercially. `docs/DATASET.md` documents access,
licensing and the expected on-disk layout.

## References

* A. P. Twinanda et al., *EndoNet: A Deep Architecture for Recognition Tasks on Laparoscopic
  Videos*, IEEE TMI 36(1), 2017. <https://arxiv.org/abs/1602.03012>
* CAMMA Cholec80 dataset: <https://camma.unistra.fr/datasets/>
* CholecT50: <https://github.com/CAMMA-public/cholect50>
