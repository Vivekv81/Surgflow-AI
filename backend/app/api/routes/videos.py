"""Video endpoints: upload, metadata, streaming and deletion."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import get_analysis_repository, get_settings, get_video_repository
from app.core.config import Settings
from app.core.errors import NotFoundError, ValidationError
from app.schemas.video import VideoList, VideoOut
from app.services.analyses import video_to_out
from app.storage import files
from app.storage.repository import AnalysisRepository, VideoRepository
from app.video.probe import validate_video_content
from app.video.transcode import playable_path, web_copy_path

router = APIRouter(prefix="/videos", tags=["videos"])

MIME_BY_EXTENSION = {
    ".mp4": "video/mp4",
    ".avi": "video/x-msvideo",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
}


@router.post(
    "/upload",
    response_model=VideoOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a laparoscopic video",
)
def upload_video(
    background: BackgroundTasks,
    file: UploadFile = File(..., description="MP4, AVI, MOV or MKV laparoscopic video"),
    settings: Settings = Depends(get_settings),
    videos: VideoRepository = Depends(get_video_repository),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> VideoOut:
    filename = Path(file.filename or "upload").name
    extension = Path(filename).suffix.lower()
    if extension not in settings.allowed_extensions:
        raise ValidationError(
            f"Unsupported file type '{extension or 'unknown'}'. Allowed: {', '.join(settings.allowed_extensions)}"
        )

    video_id = uuid.uuid4().hex
    destination = settings.uploads_dir / f"{video_id}{extension}"
    try:
        size_bytes, sha256 = files.stream_to_disk(
            file.file, destination, settings.max_upload_mb * 1024 * 1024
        )
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc
    finally:
        file.file.close()

    if size_bytes == 0:
        destination.unlink(missing_ok=True)
        raise ValidationError("The uploaded file is empty")

    try:
        probe = validate_video_content(destination)
    except ValidationError:
        destination.unlink(missing_ok=True)
        raise

    video = videos.create(
        video_id=video_id,
        filename=filename,
        stored_path=str(destination),
        mime_type=MIME_BY_EXTENSION.get(extension, file.content_type or "application/octet-stream"),
        size_bytes=size_bytes,
        sha256=sha256,
        duration_s=probe.duration_s,
        fps=probe.fps,
        width=probe.width,
        height=probe.height,
        frame_count=probe.frame_count,
        codec=probe.codec,
    )
    # Build the browser-playable copy now so the first playback is not delayed.
    background.add_task(playable_path, destination)
    return video_to_out(video, analyses)


@router.get("", response_model=VideoList, summary="List uploaded videos")
def list_videos(
    limit: int = 50,
    videos: VideoRepository = Depends(get_video_repository),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> VideoList:
    rows = videos.list(limit=max(1, min(limit, 100)))
    items = [video_to_out(row, analyses) for row in rows]
    return VideoList(items=items, total=len(items))


@router.get("/{video_id}", response_model=VideoOut, summary="Video metadata")
def get_video(
    video_id: str,
    videos: VideoRepository = Depends(get_video_repository),
    analyses: AnalysisRepository = Depends(get_analysis_repository),
) -> VideoOut:
    video = videos.get(video_id)
    if video is None:
        raise NotFoundError(f"Video {video_id} not found")
    return video_to_out(video, analyses)


@router.get("/{video_id}/file", summary="Stream the stored video (supports range requests)")
def stream_video(
    video_id: str,
    videos: VideoRepository = Depends(get_video_repository),
) -> FileResponse:
    video = videos.get(video_id)
    if video is None:
        raise NotFoundError(f"Video {video_id} not found")
    path = Path(video["stored_path"])
    if not path.exists():
        raise NotFoundError("The stored video file is missing")
    playable = playable_path(path)
    media_type = "video/mp4" if playable != path else video["mime_type"]
    return FileResponse(
        playable,
        media_type=media_type,
        filename=video["filename"],
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.delete("/{video_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a video")
def delete_video(
    video_id: str,
    videos: VideoRepository = Depends(get_video_repository),
) -> None:
    video = videos.get(video_id)
    if video is None:
        raise NotFoundError(f"Video {video_id} not found")
    stored = Path(video["stored_path"])
    stored.unlink(missing_ok=True)
    web_copy_path(stored).unlink(missing_ok=True)
    videos.delete(video_id)
