"""Analysis pipeline: upload -> decode -> preprocess -> infer -> aggregate -> store."""

from __future__ import annotations

import time
from pathlib import Path

from app.core.config import Settings
from app.core.logging import get_logger
from app.inference.engine import PhaseInferenceEngine
from app.storage import files
from app.storage.repository import AnalysisRepository, VideoRepository, utc_now
from app.temporal.aggregation import aggregate_predictions
from app.video.frames import extract_sampled_frames, plan_timestamps
from ml.models.temporal import TemporalConfig

logger = get_logger(__name__)


class AnalysisPipeline:
    """Runs one analysis job. Executed in a worker thread by FastAPI background tasks."""

    def __init__(
        self,
        settings: Settings,
        videos: VideoRepository,
        analyses: AnalysisRepository,
        engine: PhaseInferenceEngine,
    ) -> None:
        self.settings = settings
        self.videos = videos
        self.analyses = analyses
        self.engine = engine

    def run(self, analysis_id: str) -> None:
        analysis = self.analyses.get(analysis_id)
        if analysis is None:
            logger.error("analysis_missing id=%s", analysis_id)
            return
        video = self.videos.get(analysis["video_id"])
        if video is None:
            self.analyses.update_status(
                analysis_id, status="failed", stage="failed", error="Video record not found", finished=True
            )
            return

        started = time.perf_counter()
        self.analyses.update_status(
            analysis_id, status="extracting", stage="extracting", progress=5,
            message="Decoding video and sampling frames", started=True,
        )
        analysis = self.analyses.get(analysis_id) or analysis
        try:
            params = analysis["params_json"]
            import json

            options = json.loads(params)
            duration_s = float(video["duration_s"] or 0.0)
            timestamps = plan_timestamps(
                duration_s, float(options.get("sample_interval_s", 2.0)), int(options.get("max_frames", 180))
            )
            frame_dir = files.analysis_frames_dir(self.settings, analysis_id)
            sampled = extract_sampled_frames(
                Path(video["stored_path"]),
                duration_s=duration_s,
                fps=video["fps"],
                timestamps=timestamps,
                thumbnail_dir=frame_dir,
            )
            self.analyses.update_status(
                analysis_id, stage="inferring", progress=25,
                message=f"Running inference on {len(sampled)} frames",
            )

            images = [frame.image for frame in sampled]
            probabilities, instrument_probabilities = self.engine.predict(images)
            self.analyses.update_status(
                analysis_id, stage="aggregating", progress=85, message="Aggregating surgical workflow"
            )

            config = TemporalConfig(
                smoothing_window=int(options.get("smoothing_window", 5)),
                min_segment_frames=int(options.get("min_segment_frames", 2)),
                use_viterbi=bool(options.get("use_viterbi", True)),
            )
            aggregated = aggregate_predictions(
                [frame.timestamp_s for frame in sampled],
                probabilities,
                config,
                transition_matrix=self.engine.transition_matrix,
                duration_s=duration_s,
                thumbnail_urls=[
                    f"/api/analyses/{analysis_id}/frames/{frame.index}.jpg" for frame in sampled
                ],
            )

            metadata = self.engine.metadata
            processing_seconds = round(time.perf_counter() - started, 3)
            results = {
                "analysis_id": analysis_id,
                "video_id": video["id"],
                "video_filename": video["filename"],
                "status": "completed",
                "created_at": analysis["created_at"],
                "video": {
                    "duration_s": video["duration_s"],
                    "fps": video["fps"],
                    "width": video["width"],
                    "height": video["height"],
                    "frame_count": video["frame_count"],
                    "codec": video["codec"],
                },
                "processing": {
                    "started_at": analysis["started_at"],
                    "finished_at": utc_now(),
                    "processing_seconds": processing_seconds,
                    "sample_interval_s": options.get("sample_interval_s", 2.0),
                    "frames_analyzed": len(sampled),
                    "device": self.settings.model_device,
                    "temporal": {
                        "smoothing_window": config.smoothing_window,
                        "min_segment_frames": config.min_segment_frames,
                        "viterbi": config.use_viterbi,
                    },
                },
                "model": {
                    "name": metadata.get("name", "phase_net"),
                    "version": metadata.get("version", "unknown"),
                    "backbone": metadata.get("backbone", "resnet18"),
                    "dataset": metadata.get("dataset", "unknown"),
                    "training_status": metadata.get("training_status", "unknown"),
                    "created_at": metadata.get("created_at", "unknown"),
                    "device": self.settings.model_device,
                    "notes": metadata.get("notes", ""),
                    "reported_metrics": {
                        key: metadata.get("metrics", {}).get(key, {}).get("raw", {}).get("accuracy")
                        for key in ("val", "test")
                    }
                    | {
                        "test_temporal_accuracy": metadata.get("metrics", {})
                        .get("test", {})
                        .get("temporal_per_video", {})
                        .get("accuracy")
                    },
                },
                "summary": aggregated.summary,
                "phases": aggregated.phases,
                "transitions": aggregated.transitions,
                "frames": aggregated.frames,
                "warnings": [],
                "instrument_presence_mean": {
                    name: round(float(value), 4)
                    for name, value in zip(
                        ("grasper", "bipolar", "hook", "scissors", "clipper", "irrigator", "specimen_bag"),
                        instrument_probabilities.mean(axis=0),
                    )
                },
            }
            files.write_results(self.settings, analysis_id, results)
            self.analyses.update_status(
                analysis_id,
                status="completed",
                stage="completed",
                progress=100,
                message="Analysis completed",
                summary=aggregated.summary,
                model=results["model"],
                finished=True,
            )
            logger.info(
                "analysis_completed id=%s frames=%d phases=%d seconds=%.2f",
                analysis_id,
                len(sampled),
                len(aggregated.phases),
                processing_seconds,
            )
        except Exception as exc:
            logger.exception("analysis_failed id=%s", analysis_id)
            self.analyses.update_status(
                analysis_id,
                status="failed",
                stage="failed",
                error=str(exc),
                message="Analysis failed",
                finished=True,
            )
