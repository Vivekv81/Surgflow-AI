"""Health and readiness endpoints."""

from __future__ import annotations

import os
import time

from fastapi import APIRouter, Depends

from app.api.deps import get_engine
from app.core.config import Settings, get_settings
from app.schemas.common import HealthResponse

router = APIRouter(tags=["health"])
_START_TIME = time.monotonic()


@router.get("/health", response_model=HealthResponse, summary="Service health")
def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    storage_writable = os.access(settings.data_dir, os.W_OK)
    engine = get_engine()
    return HealthResponse(
        status="ok" if storage_writable else "degraded",
        version=settings.version,
        environment=settings.environment,
        model_available=engine.available,
        storage_writable=storage_writable,
        uptime_seconds=round(time.monotonic() - _START_TIME, 3),
    )
