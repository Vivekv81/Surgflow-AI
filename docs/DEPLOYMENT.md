# Deployment

Surgflow AI is two services:

| Service | Host | Why |
| --- | --- | --- |
| **Backend** (FastAPI + CPU PyTorch + OpenCV) | **Render** (free Docker web service) | Needs a real container; cannot run on Vercel's serverless functions |
| **Frontend** (Next.js) | **Vercel** | Zero-config Next.js hosting |

The browser talks to the backend **directly** (`NEXT_PUBLIC_API_BASE_URL`), so uploads and video
streaming never pass through Vercel (whose functions cap request bodies at 4.5 MB).

## Why Render and not Railway

* **Render** has a genuinely free web-service plan that runs Docker, deploys from a
  `render.yaml` blueprint and gives you an HTTPS URL. This repo is configured for it.
* **Railway** has no permanent free tier any more (a one-off trial credit, then a paid plan), so it
  is not "free" for a project you leave running. It does give more RAM and persistent volumes, so it
  is the better *paid* upgrade path — the same `Dockerfile` works there unchanged (it honours `$PORT`).

### Free-plan limits you must accept

| Limit (Render free) | Effect on this app |
| --- | --- |
| **512 MB RAM** | A short clip runs fine (measured peak ≈ 450 MB on a 22 s demo). Long or high-resolution videos can exceed it and the instance is restarted. Keep uploads small (`MAX_UPLOAD_MB=50`, already set). |
| **Sleeps after 15 min idle** | First request after idle takes ~30–60 s (torch import). Ping `/api/health` every 10 min (e.g. UptimeRobot, free) to keep it awake. |
| **Ephemeral disk** | Uploads, the SQLite database and results are lost whenever the instance restarts or redeploys. Fine for a demo; for persistence use a paid plan with a disk (below). |
| **0.1 CPU** | Analysis of a short clip takes seconds to a minute. |

Need more headroom? Change `plan: free` to `plan: starter` in `render.yaml` and add

```yaml
    disk:
      name: analysis-data
      mountPath: /app/backend/data
      sizeGB: 5
```

## Step 1 — push the code to GitHub

```bash
git init && git add . && git commit -m "Surgflow AI"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

The trained checkpoint (`ml/checkpoints/phase_net.pt`, ~43 MB) is tracked in git on purpose, so the
image builds without retraining. `backend/data/`, `.env` and `node_modules` are git-ignored.

## Step 2 — backend on Render

1. Render dashboard → **New +** → **Blueprint** → pick the repository. It reads `render.yaml` and
   creates `surgflow-ai-api` (Docker, health check `/api/health`).
2. Wait for the first build (5–10 min: it installs CPU PyTorch). Copy the service URL, e.g.
   `https://surgflow-ai-api.onrender.com`.
3. Open `https://<service>/api/health` — expect `status: ok`, `model_available: true`.
4. After the frontend exists (Step 3) set `CORS_ORIGINS` on the service to the Vercel URL
   (e.g. `https://surgflow-ai.vercel.app`) and redeploy. Vercel preview URLs are already allowed by
   `CORS_ORIGIN_REGEX`.

## Step 3 — frontend on Vercel

1. Vercel → **Add New… → Project** → import the same repository.
2. Set **Root Directory** to `frontend`. Framework preset: Next.js (`frontend/vercel.json` already sets
   `npm ci --legacy-peer-deps`).
3. Add the environment variable (Production **and** Preview):

   `NEXT_PUBLIC_API_BASE_URL` = `https://surgflow-ai-api.onrender.com` (your Render URL, no trailing slash)

4. Deploy. Because this variable is baked in at build time, **redeploy after changing it**.
5. Go back to Render and set `CORS_ORIGINS` to the final Vercel URL (Step 2.4).

Optional: `NEXT_PUBLIC_API_DOCS_URL` overrides where the "Open Swagger UI" button on `/docs` points
(default `<API base>/docs`).

## Alternative: Railway (paid after trial)

1. New Project → **Deploy from GitHub repo** → root `Dockerfile` is detected.
2. Variables: `ENVIRONMENT=production`, `CORS_ORIGINS=https://<vercel-app>.vercel.app`,
   `CORS_ORIGIN_REGEX=https://.*\.vercel\.app`.
3. Add a **Volume** mounted at `/app/backend/data` for persistent uploads/results.
4. Generate a public domain and use it as `NEXT_PUBLIC_API_BASE_URL` on Vercel.

## Run everything locally with Docker

```bash
docker compose up --build
# frontend http://localhost:3000, API http://localhost:8000, docs http://localhost:8000/docs
```

## Environment matrix

| Variable | Service | Example / default |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | frontend (build time) | `https://surgflow-ai-api.onrender.com` |
| `NEXT_PUBLIC_API_DOCS_URL` | frontend (build time, optional) | `https://surgflow-ai-api.onrender.com/docs` |
| `CORS_ORIGINS` | backend | `https://surgflow-ai.vercel.app` |
| `CORS_ORIGIN_REGEX` | backend | `https://.*\.vercel\.app` |
| `PORT` | backend | injected by Render/Railway (default 8000) |
| `MAX_UPLOAD_MB` | backend | `50` on free, `200` default |
| `INFERENCE_BATCH_SIZE`, `MAX_SAMPLED_FRAMES` | backend | `4`, `120` on free |
| `DATA_DIR`, `MODEL_CHECKPOINT`, `MODEL_DEVICE` | backend | set by the Dockerfile |

## Verification checklist

1. `GET /api/health` → `status: ok`, `model_available: true`.
2. `GET /api/model/status` → checkpoint metadata and metrics.
3. `/docs` (backend) loads Swagger UI; the frontend `/docs` page links to it.
4. Open the Vercel site, upload `docs/samples/demo_cholec.mp4`, wait for **Completed**.
5. Timeline plays the video and shows the leader lines; Results shows correctness.
6. Download JSON, CSV and PDF exports.
7. Browser console shows no CORS errors (if it does, `CORS_ORIGINS` is wrong or the frontend was
   not redeployed after setting `NEXT_PUBLIC_API_BASE_URL`).
