<div align="center">

# Surgflow AI

**AI-powered surgical workflow analysis for laparoscopic cholecystectomy**

Upload a surgery video. Get a full phase-by-phase breakdown with timestamps, confidence scores, analytics and exportable reports â€” in seconds.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-surgflowai.vercel.app-black?style=for-the-badge)](https://surgflowai.vercel.app)
[![API Docs](https://img.shields.io/badge/API%20Docs-Swagger%20UI-blue?style=for-the-badge)](https://surgflow-ai-api.onrender.com/docs)
[![License](https://img.shields.io/badge/License-CC--BY--NC--SA%204.0-lightgrey?style=for-the-badge)](https://creativecommons.org/licenses/by-nc-sa/4.0/)

> **Research and educational use only.** Not a medical device. Not clinically validated. Not for diagnosis or intra-operative decisions.

</div>

---

## What it does

Surgflow AI watches a laparoscopic cholecystectomy (gallbladder removal) video and automatically identifies which of the 7 surgical phases is happening at every moment â€” no manual annotation required.

| Phase | Name |
|-------|------|
| P1 | Preparation |
| P2 | Calot triangle dissection |
| P3 | Clipping and cutting |
| P4 | Gallbladder dissection |
| P5 | Gallbladder packaging |
| P6 | Cleaning and coagulation |
| P7 | Gallbladder retraction |

**What you get after uploading a video:**
- Interactive timeline with per-phase segments and transitions
- Confidence scores and phase duration breakdown
- Downloadable reports in JSON, CSV and PDF
- Estimated correctness score + verified accuracy if you provide ground truth

---

## System Design

```mermaid
graph TB
    subgraph Client["ðŸ–¥ï¸ Browser (Vercel)"]
        UI[Next.js Frontend]
    end

    subgraph API["âš™ï¸ Backend (Render)"]
        FE[FastAPI Server]
        BG[Background Worker]
        DB[(SQLite)]
        FS[File Storage]
    end

    subgraph ML["ðŸ§  ML Pipeline"]
        CV[OpenCV\nFrame Extraction]
        PP[Preprocessing\n224px crop + normalize]
        NN[ResNet-18\nPhase Head + Tool Head]
        TD[Temporal Decoder\nViterbi Smoothing]
    end

    UI -->|Upload video| FE
    UI -->|Poll status| FE
    FE -->|Queue job| BG
    BG --> CV
    CV --> PP
    PP --> NN
    NN --> TD
    TD -->|Save results| DB
    TD -->|Save frames| FS
    FE -->|Serve results| UI
    DB -->|Query| FE
    FS -->|Stream video| UI
```

---

## Processing Pipeline

```mermaid
flowchart LR
    A[ðŸ“¹ Upload Video\nMP4 Â· AVI Â· MOV Â· MKV] --> B[Validate & Probe\nOpenCV]
    B --> C[Extract Frames\nevery 2s]
    C --> D[Preprocess\nresize Â· normalize]
    D --> E[ResNet-18\nper-frame inference]
    E --> F[Temporal Smoothing\nViterbi decoder]
    F --> G[Phase Segments\nstart Â· end Â· confidence]
    G --> H[Dashboard\nTimeline Â· Analytics Â· Reports]
```

---

## Screenshots

| Dashboard Overview | Analyze | Timeline |
|---------------------|---------|----------|
| ![Dashboard](docs/screenshots/dashboard-desktop.png) | ![Analyze](docs/screenshots/analyze.png) | ![Analysis](docs/screenshots/analysis.png) |

---

## Model Performance

Trained on **3,192 frames from 30 surgical videos** (Cholec80 / CholecT50). Test splits are by video â€” no test frame is ever seen during training.

| Metric | Score |
|--------|-------|
| Test frame accuracy | 55% |
| **Test + temporal smoothing** | **80.5%** |
| Macro F1 | 0.60 |
| Adjacent accuracy (Â±1 phase) | 90.2% |

> Accuracy improves significantly with temporal smoothing (Viterbi decoding), which removes short spurious phase flips.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS v4, Recharts |
| Backend | Python 3.12, FastAPI, Uvicorn, OpenCV, SQLite |
| ML | PyTorch, ResNet-18, Viterbi decoder, scikit-learn |
| Deployment | Render (backend) + Vercel (frontend) |

---

## Quick Start

**Prerequisites:** Python 3.12, Node.js 20+, ~2 GB disk space. No GPU needed.

```bash
# 1. Clone and set up backend
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements-dev.txt \
    --extra-index-url https://download.pytorch.org/whl/cpu

# 2. Set up frontend
cd frontend && npm ci --legacy-peer-deps && cd ..

# 3. Run both services
PYTHONPATH=backend:. .venv/bin/uvicorn app.main:app --app-dir backend --port 8000 &
cd frontend && API_PROXY_TARGET=http://127.0.0.1:8000 npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and upload `docs/samples/demo_cholec.mp4` to try it out.

---

## Deployment

The app is split across two free-tier services:

| Service | Platform | Purpose |
|---------|----------|---------|
| Backend + ML | [Render](https://render.com) | Docker web service, free plan |
| Frontend | [Vercel](https://vercel.com) | Next.js hosting, free plan |

**Deploy in 3 steps:**

1. Push to GitHub
2. Connect repo to Render (Blueprint) â†’ auto-detects `render.yaml`
3. Connect repo to Vercel â†’ set Root Directory to `frontend`, add `NEXT_PUBLIC_API_BASE_URL=<your render url>`

Full step-by-step in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Project Structure

```
surgflow-ai/
â”œâ”€â”€ backend/          # FastAPI service + ML inference
â”‚   â”œâ”€â”€ app/
â”‚   â”‚   â”œâ”€â”€ api/      # REST endpoints
â”‚   â”‚   â”œâ”€â”€ inference/# PyTorch engine
â”‚   â”‚   â”œâ”€â”€ services/ # analysis pipeline
â”‚   â”‚   â”œâ”€â”€ temporal/ # Viterbi smoothing
â”‚   â”‚   â””â”€â”€ reports/  # CSV + PDF export
â”‚   â””â”€â”€ tests/
â”œâ”€â”€ frontend/         # Next.js dashboard
â”‚   â””â”€â”€ src/
â”‚       â”œâ”€â”€ app/      # pages (overview, analyze, timeline, analytics, reports)
â”‚       â””â”€â”€ components/
â”œâ”€â”€ ml/               # model definition, training, evaluation
â”‚   â”œâ”€â”€ models/
â”‚   â”œâ”€â”€ training/
â”‚   â””â”€â”€ checkpoints/  # trained model weights
â”œâ”€â”€ docs/             # architecture, ML protocol, deployment guide
â”œâ”€â”€ scripts/          # smoke test, dataset downloader
â”œâ”€â”€ Dockerfile
â””â”€â”€ render.yaml
```

---

## Limitations

- Model trained on a ~3k-frame subset â€” not full Cholec80. Per-phase recall for packaging (P5) is weak.
- CPU-only inference. A 30-minute video takes roughly 30â€“60 seconds to process.
- No authentication. Do not upload real patient data.
- Render free tier sleeps after 15 min idle; first request after sleep takes ~30s.
- Not clinically validated. No HIPAA/GDPR claim.

---

## References

- Twinanda et al., *EndoNet: A Deep Architecture for Recognition Tasks on Laparoscopic Videos*, IEEE TMI 2017 â€” [arxiv](https://arxiv.org/abs/1602.03012)
- CAMMA Cholec80 dataset â€” [camma.unistra.fr](https://camma.unistra.fr/datasets/)
- CholecT50 â€” [github.com/CAMMA-public/cholect50](https://github.com/CAMMA-public/cholect50)

---

<div align="center">
<sub>Built for research and education. Not for clinical use.</sub>
</div>
