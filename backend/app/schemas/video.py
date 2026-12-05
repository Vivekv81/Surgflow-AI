"""Video schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class VideoMetadata(BaseModel):
    duration_s: float | None = Field(None, description="Duration in seconds")
    fps: float | None = Field(None, description="Frames per second reported by the decoder")
    width: int | None = None
    height: int | None = None
    frame_count: int | None = None
    codec: str | None = None


class VideoOut(BaseModel):
    id: str
    filename: str
    mime_type: str
    size_bytes: int = Field(description="Size of the stored upload in bytes")
    created_at: str
    metadata: VideoMetadata
    analysis_count: int = Field(0, description="Number of analyses created for this video")
    latest_analysis_id: str | None = None


class VideoList(BaseModel):
    items: list[VideoOut]
    total: int
