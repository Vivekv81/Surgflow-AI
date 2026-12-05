"""Model information endpoint."""

from __future__ import annotations

from fastapi import Response, APIRouter, Depends

from app.api.deps import get_engine
from app.core.config import Settings, get_settings
from app.core.errors import ModelUnavailableError
from app.inference.engine import PhaseInferenceEngine
from app.schemas.analysis import ModelStatusOut
from app.core.phases import PHASES

router = APIRouter(prefix="/model", tags=["model"])


@router.get("/status", response_model=ModelStatusOut, summary="Inference model status")
def model_status(
    response: Response,
    engine: PhaseInferenceEngine = Depends(get_engine),
    settings: Settings = Depends(get_settings),
) -> ModelStatusOut:
    response.headers["Cache-Control"] = "private, max-age=30"
    phases = [
        {
            "id": phase.id,
            "index": phase.index,
            "name": phase.name,
            "slug": phase.slug,
            "color": phase.color,
            "description": phase.description,
        }
        for phase in PHASES
    ]
    checkpoint = str(settings.model_checkpoint)
    if not engine.available:
        return ModelStatusOut(
            available=False,
            engine="phase_net",
            checkpoint=checkpoint,
            device=settings.model_device,
            phases=phases,
            metadata=None,
            message="No checkpoint installed. Train one with ml/training/train_phase_net.py.",
        )
    try:
        metadata = engine.metadata
    except ModelUnavailableError as exc:
        return ModelStatusOut(
            available=False,
            engine="phase_net",
            checkpoint=checkpoint,
            device=settings.model_device,
            phases=phases,
            metadata=None,
            message=exc.message,
        )
    return ModelStatusOut(
        available=True,
        engine="phase_net",
        checkpoint=checkpoint,
        device=settings.model_device,
        phases=phases,
        metadata=metadata,
        message="Checkpoint loaded",
    )
