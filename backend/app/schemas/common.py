"""Shared schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = Field(description="ok when the API and storage are healthy")
    version: str
    environment: str
    model_available: bool
    storage_writable: bool
    uptime_seconds: float


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: dict | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
