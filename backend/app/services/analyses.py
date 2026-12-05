"""Analysis service: the API-facing operations around analysis jobs."""

from __future__ import annotations

import time
from pathlib import Path

from app.core.config import Settings
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.reports.export import build_csv, build_pdf
from app.schemas.analysis import AnalysisParams
from app.schemas.video import VideoMetadata, VideoOut
from app.services.reliability import compute_reliability, parse_ground_truth, verify_against_truth
from app.storage import files
from app.storage.repository import AnalysisRepository, VideoRepository

ACTIVE_STATUSES = {"queued", "extracting", "inferring", "aggregating"}


def video_to_out(video: dict, analyses: AnalysisRepository) -> VideoOut:
    related = analyses.list(limit=1, video_id=video["id"])
    all_analyses = analyses.list(limit=100, video_id=video["id"])
    return VideoOut(
        id=video["id"],
        filename=video["filename"],
        mime_type=video["mime_type"],
        size_bytes=video["size_bytes"],
        created_at=video["created_at"],
        metadata=VideoMetadata(
            duration_s=video["duration_s"],
            fps=video["fps"],
            width=video["width"],
            height=video["height"],
            frame_count=video["frame_count"],
            codec=video["codec"],
        ),
        analysis_count=len(all_analyses),
        latest_analysis_id=related[0]["id"] if related else None,
    )


def analysis_to_status(analysis: dict, video: dict | None) -> dict:
    import json

    return {
        "id": analysis["id"],
        "video_id": analysis["video_id"],
        "status": analysis["status"],
        "stage": analysis["stage"],
        "progress": analysis["progress"],
        "message": analysis["message"],
        "error": analysis["error"],
        "created_at": analysis["created_at"],
        "started_at": analysis["started_at"],
        "finished_at": analysis["finished_at"],
        "video_filename": video["filename"] if video else None,
        "summary": json.loads(analysis["summary_json"]) if analysis["summary_json"] else None,
    }


def create_analysis(
    analysis_id: str,
    video_id: str,
    params: AnalysisParams,
    videos: VideoRepository,
    analyses: AnalysisRepository,
) -> dict:
    video = videos.get(video_id)
    if video is None:
        raise NotFoundError(f"Video {video_id} not found")
    for existing in analyses.list(limit=20, video_id=video_id):
        if existing["status"] in ACTIVE_STATUSES:
            raise ConflictError(
                "An analysis is already running for this video", details={"analysis_id": existing["id"]}
            )
    if not params.use_viterbi and params.min_segment_frames > 1:
        raise ValidationError("min_segment_frames > 1 requires use_viterbi or manual smoothing")
    return analyses.create(analysis_id=analysis_id, video_id=video_id, params=params.model_dump())


def load_results(settings: Settings, analyses: AnalysisRepository, analysis_id: str) -> dict:
    analysis = analyses.get(analysis_id)
    if analysis is None:
        raise NotFoundError(f"Analysis {analysis_id} not found")
    if analysis["status"] != "completed":
        raise ConflictError(
            f"Analysis is {analysis['status']}; results are available once it completes",
            details={"status": analysis["status"], "progress": analysis["progress"]},
        )
    results = files.read_results(settings, analysis_id)
    if results is None:
        raise NotFoundError("Analysis results are no longer stored on disk")
    # Stored results are shared through an in-memory cache, so never mutate them.
    results = dict(results)
    results["reliability"] = compute_reliability(results)
    results["verification"] = files.read_verification(settings, analysis_id)
    return results


def verify_analysis(settings: Settings, analyses: AnalysisRepository, analysis_id: str, text: str) -> dict:
    results = load_results(settings, analyses, analysis_id)
    verification = verify_against_truth(results, parse_ground_truth(text))
    files.write_verification(settings, analysis_id, verification)
    return verification


def clear_verification(settings: Settings, analyses: AnalysisRepository, analysis_id: str) -> None:
    load_results(settings, analyses, analysis_id)
    files.delete_verification(settings, analysis_id)


def export_report(settings: Settings, analyses: AnalysisRepository, analysis_id: str, fmt: str) -> tuple[bytes, str, str]:
    results = load_results(settings, analyses, analysis_id)
    if fmt == "json":
        import json

        return json.dumps(results, indent=2).encode(), "application/json", f"{analysis_id}.json"
    if fmt == "csv":
        return build_csv(results).encode(), "text/csv", f"{analysis_id}.csv"
    if fmt == "pdf":
        return build_pdf(results), "application/pdf", f"{analysis_id}.pdf"
    raise ValidationError(f"Unsupported export format: {fmt}")


def analysis_runtime_seconds(analysis: dict) -> float | None:
    if not analysis["started_at"] or not analysis["finished_at"]:
        return None
    from datetime import datetime

    started = datetime.fromisoformat(analysis["started_at"])
    finished = datetime.fromisoformat(analysis["finished_at"])
    return round((finished - started).total_seconds(), 3)


def thumbnail_path(settings: Settings, analysis_id: str, index: int) -> Path:
    path = settings.analyses_dir / analysis_id / "frames" / f"{index:04d}.jpg"
    if not path.exists():
        raise NotFoundError(f"Frame {index} is not available for this analysis")
    return path


def uptime_seconds(start: float) -> float:
    return round(time.monotonic() - start, 3)
