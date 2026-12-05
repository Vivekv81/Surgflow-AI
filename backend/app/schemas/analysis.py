"""Analysis schemas: request parameters, job status, frame/phase results and reports."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.video import VideoMetadata


class AnalysisParams(BaseModel):
    sample_interval_s: float = Field(2.0, ge=0.5, le=60, description="Seconds between sampled frames")
    max_frames: int = Field(180, ge=8, le=600, description="Upper bound on analysed frames")
    smoothing_window: int = Field(5, ge=1, le=31, description="Moving-average window over time")
    min_segment_frames: int = Field(2, ge=1, le=20, description="Segments shorter than this are relabelled")
    use_viterbi: bool = Field(True, description="Apply HMM-style Viterbi decoding")
    notes: str | None = Field(None, max_length=280, description="Free-form note stored with the analysis")


class AnalysisStatusOut(BaseModel):
    id: str
    video_id: str
    status: str = Field(description="queued | extracting | inferring | aggregating | completed | failed")
    stage: str
    progress: int = Field(ge=0, le=100)
    message: str | None = None
    error: str | None = None
    created_at: str
    started_at: str | None = None
    finished_at: str | None = None
    video_filename: str | None = None
    summary: dict | None = None


class AnalysisList(BaseModel):
    items: list[AnalysisStatusOut]
    total: int


class FramePrediction(BaseModel):
    index: int
    timestamp_s: float
    phase_id: str
    phase_name: str
    confidence: float
    probabilities: dict[str, float]
    thumbnail_url: str | None = None


class PhaseSegment(BaseModel):
    phase_id: str
    phase_name: str
    phase_index: int
    color: str
    start_s: float
    end_s: float
    duration_s: float
    frame_count: int
    mean_confidence: float


class PhaseTransition(BaseModel):
    from_phase: str
    from_phase_name: str
    to_phase: str
    to_phase_name: str
    at_s: float


class AnalysisSummary(BaseModel):
    duration_s: float
    analysed_duration_s: float
    frames_analyzed: int
    phases_detected: int
    transitions: int
    mean_confidence: float
    dominant_phase: str
    dominant_phase_name: str
    phase_durations: dict[str, float] = Field(default_factory=dict)


class ModelInfo(BaseModel):
    name: str
    version: str
    backbone: str
    dataset: str
    training_status: str
    created_at: str
    device: str
    notes: str
    reported_metrics: dict | None = None


class AnalysisResults(BaseModel):
    analysis_id: str
    video_id: str
    status: str
    created_at: str
    video: VideoMetadata
    processing: dict
    model: ModelInfo
    summary: AnalysisSummary
    phases: list[PhaseSegment]
    transitions: list[PhaseTransition]
    frames: list[FramePrediction]
    warnings: list[str] = []
    reliability: dict | None = None
    verification: dict | None = None


class TimelineOut(BaseModel):
    analysis_id: str
    duration_s: float
    phases: list[PhaseSegment]
    transitions: list[PhaseTransition]


class ModelStatusOut(BaseModel):
    available: bool
    engine: str
    checkpoint: str
    device: str
    phases: list[dict]
    metadata: dict | None = None
    message: str
