"""Dependency wiring: settings, repositories, engine and pipeline singletons."""

from __future__ import annotations

from functools import lru_cache

from app.core.config import Settings, get_settings
from app.inference.engine import PhaseInferenceEngine
from app.services.pipeline import AnalysisPipeline
from app.storage.db import Database
from app.storage.repository import AnalysisRepository, VideoRepository


@lru_cache
def get_database() -> Database:
    database = Database(get_settings().database_path)
    database.initialise()
    return database


def get_video_repository() -> VideoRepository:
    return VideoRepository(get_database())


def get_analysis_repository() -> AnalysisRepository:
    return AnalysisRepository(get_database())


@lru_cache
def get_engine() -> PhaseInferenceEngine:
    settings = get_settings()
    return PhaseInferenceEngine(
        checkpoint_path=settings.model_checkpoint,
        device=settings.model_device,
        batch_size=settings.inference_batch_size,
    )


def get_pipeline() -> AnalysisPipeline:
    settings: Settings = get_settings()
    return AnalysisPipeline(settings, get_video_repository(), get_analysis_repository(), get_engine())
