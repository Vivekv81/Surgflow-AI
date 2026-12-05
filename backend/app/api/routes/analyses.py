"""Analysis endpoints."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from pydantic import BaseModel
from fastapi.responses import FileResponse, Response

from app.api.deps import (
    get_analysis_repository,
    get_pipeline,
    get_settings,
    get_video_repository,
)
from app.core.config import Settings
from app.core.errors import NotFoundError
from app.schemas.analysis import (
    AnalysisList,
    AnalysisParams,
    AnalysisResults,
    AnalysisStatusOut,
    TimelineOut,
)
from app.services import analyses as analysis_service
from app.services.pipeline import AnalysisPipeline
from app.storage.repository import AnalysisRepository, VideoRepository

router = APIRouter(tags=["analyses"])


@router.post(
    "/videos/{video_id}/analyze",
    response_model=AnalysisStatusOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start a phase recognition analysis",
)
def start_analysis(
    video_id: str,
    background_tasks: BackgroundTasks,
    params: AnalysisParams = AnalysisParams(),
    videos: VideoRepository = Depends(get_video_repository),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
    pipeline: AnalysisPipeline = Depends(get_pipeline),
) -> AnalysisStatusOut:
    analysis_id = uuid.uuid4().hex
    created = analysis_service.create_analysis(analysis_id, video_id, params, videos, analyses)
    background_tasks.add_task(pipeline.run, analysis_id)
    video = videos.get(video_id)
    return AnalysisStatusOut(**analysis_service.analysis_to_status(created, video))


@router.get("/analyses", response_model=AnalysisList, summary="List analyses")
def list_analyses(
    limit: int = Query(20, ge=1, le=100),
    video_id: str | None = None,
    analyses: AnalysisRepository = Depends(get_analysis_repository),
    videos: VideoRepository = Depends(get_video_repository),
) -> AnalysisList:
    rows = analyses.list(limit=limit, video_id=video_id)
    items = [
        AnalysisStatusOut(**analysis_service.analysis_to_status(row, videos.get(row["video_id"])))
        for row in rows
    ]
    return AnalysisList(items=items, total=len(items))


@router.get("/analyses/{analysis_id}", response_model=AnalysisStatusOut, summary="Analysis status")
def get_analysis(
    analysis_id: str,
    analyses: AnalysisRepository = Depends(get_analysis_repository),
    videos: VideoRepository = Depends(get_video_repository),
) -> AnalysisStatusOut:
    analysis = analyses.get(analysis_id)
    if analysis is None:
        raise NotFoundError(f"Analysis {analysis_id} not found")
    return AnalysisStatusOut(**analysis_service.analysis_to_status(analysis, videos.get(analysis["video_id"])))


@router.get("/analyses/{analysis_id}/results", response_model=AnalysisResults, summary="Full analysis results")
def get_results(
    analysis_id: str,
    response: Response,
    settings: Settings = Depends(get_settings),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> AnalysisResults:
    response.headers["Cache-Control"] = "private, no-cache"
    return AnalysisResults(**analysis_service.load_results(settings, analyses, analysis_id))


@router.get("/analyses/{analysis_id}/timeline", response_model=TimelineOut, summary="Surgical timeline")
def get_timeline(
    analysis_id: str,
    response: Response,
    settings: Settings = Depends(get_settings),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> TimelineOut:
    response.headers["Cache-Control"] = "private, max-age=300"
    results = analysis_service.load_results(settings, analyses, analysis_id)
    return TimelineOut(
        analysis_id=analysis_id,
        duration_s=results["summary"]["duration_s"],
        phases=results["phases"],
        transitions=results["transitions"],
    )


class GroundTruthIn(BaseModel):
    text: str


@router.put("/analyses/{analysis_id}/verification", summary="Verify an analysis against ground-truth phase segments")
def put_verification(
    analysis_id: str,
    body: GroundTruthIn,
    settings: Settings = Depends(get_settings),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> dict:
    return analysis_service.verify_analysis(settings, analyses, analysis_id, body.text)


@router.delete(
    "/analyses/{analysis_id}/verification",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove stored ground-truth verification",
)
def delete_verification(
    analysis_id: str,
    settings: Settings = Depends(get_settings),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> None:
    analysis_service.clear_verification(settings, analyses, analysis_id)


@router.get("/analyses/{analysis_id}/export", summary="Export the analysis report")
def export(
    analysis_id: str,
    format: Literal["json", "csv", "pdf"] = Query("json"),
    settings: Settings = Depends(get_settings),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> Response:
    payload, media_type, filename = analysis_service.export_report(settings, analyses, analysis_id, format)
    return Response(
        content=payload,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/analyses/{analysis_id}/frames/{index}.jpg", summary="Sampled frame thumbnail")
def get_frame(
    analysis_id: str,
    index: int,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    path = analysis_service.thumbnail_path(settings, analysis_id, index)
    return FileResponse(
        path,
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )
