"""FastAPI application: the only backend of the Surgflow AI."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import analyses, health, model, videos
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging, get_logger
from app.storage.db import Database

DESCRIPTION = """
AI-powered surgical workflow analysis for laparoscopic cholecystectomy videos.

The service decodes an uploaded video, samples frames on a fixed interval, scores
every frame with a trained PyTorch model (EndoNet-inspired multi-task network),
temporally decodes the probabilities and returns the seven-phase workflow with
confidences, transitions and downloadable reports.

**Research and educational use only.** Not a medical device and not clinically
validated.
"""


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)
    logger = get_logger(__name__)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        Database(settings.database_path).initialise()
        logger.info(
            "api_started environment=%s data_dir=%s checkpoint=%s",
            settings.environment,
            settings.data_dir,
            settings.model_checkpoint,
        )
        yield

    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        description=DESCRIPTION,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )
    register_exception_handlers(app)

    for router in (health.router, model.router, videos.router, analyses.router):
        app.include_router(router, prefix="/api")

    return app


app = create_app()
