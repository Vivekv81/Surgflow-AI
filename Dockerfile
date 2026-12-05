# Backend image: FastAPI + PyTorch (CPU) inference.
# The Next.js frontend is deployed separately (Vercel).
FROM python:3.12-slim

# OMP_NUM_THREADS / MALLOC_ARENA_MAX keep memory low on small (512 MB - 1 GB) hosts.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/backend:/app \
    DATA_DIR=/app/backend/data \
    MODEL_CHECKPOINT=/app/ml/checkpoints/phase_net.pt \
    MODEL_DEVICE=cpu \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    MALLOC_ARENA_MAX=2 \
    PORT=8000

WORKDIR /app

# OpenCV needs these runtime libraries; ffmpeg is bundled by imageio-ffmpeg.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu \
    -r backend/requirements.txt

COPY backend backend
COPY ml/__init__.py ml/__init__.py
COPY ml/models ml/models
COPY ml/checkpoints ml/checkpoints

RUN mkdir -p /app/backend/data/uploads /app/backend/data/analyses

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
    CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

# Render/Railway inject $PORT; locally it defaults to 8000.
CMD ["sh", "-c", "exec uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
