"""Unit tests: timestamp planning, frame extraction, aggregation, reports."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest

from app.preprocessing.transforms import frames_to_batch
from app.reports.export import DISCLAIMER, build_csv, build_pdf
from app.temporal.aggregation import aggregate_predictions
from app.video.frames import extract_sampled_frames, plan_timestamps
from app.video.probe import validate_video_content
from ml.models.temporal import TemporalConfig, moving_average, remove_short_segments


def test_plan_timestamps_preserves_interval_and_cap() -> None:
    timestamps = plan_timestamps(duration_s=60.0, interval_s=2.0, max_frames=100)
    assert timestamps[:3] == [0.0, 2.0, 4.0]
    assert timestamps[-1] <= 60.0
    assert len(timestamps) == 30

    capped = plan_timestamps(duration_s=3600.0, interval_s=2.0, max_frames=50)
    assert len(capped) <= 50
    assert capped[0] == 0.0


def test_probe_and_frame_extraction(synthetic_video: Path, tmp_path: Path) -> None:
    probe = validate_video_content(synthetic_video)
    assert probe.width == 160
    assert probe.height == 120
    assert probe.fps == pytest.approx(10.0, rel=0.01)
    assert probe.duration_s == pytest.approx(6.0, rel=0.05)

    timestamps = plan_timestamps(probe.duration_s or 6.0, 1.0, 10)
    frames = extract_sampled_frames(
        synthetic_video, probe.duration_s or 6.0, probe.fps, timestamps, tmp_path / "thumbs"
    )
    assert len(frames) == len(timestamps)
    assert [frame.timestamp_s for frame in frames] == timestamps
    assert all((tmp_path / "thumbs" / f"{frame.index:04d}.jpg").exists() for frame in frames)
    assert frames[0].image.shape[2] == 3


def test_frames_to_batch_normalises() -> None:
    batch = frames_to_batch([np.zeros((120, 160, 3), dtype=np.uint8)] * 2)
    assert batch.shape == (2, 3, 224, 224)
    assert batch.dtype.is_floating_point


def test_moving_average_and_short_segment_removal() -> None:
    probabilities = np.array([[0.9, 0.1], [0.8, 0.2], [0.1, 0.9]])
    smoothed = moving_average(probabilities, 3)
    assert smoothed.shape == probabilities.shape
    assert np.allclose(smoothed.sum(axis=1), 1.0, atol=1e-6)

    assert remove_short_segments([0, 0, 1, 0, 0], 2) == [0, 0, 0, 0, 0]
    assert remove_short_segments([0, 1, 1, 0], 1) == [0, 1, 1, 0]


def test_aggregate_predictions_builds_workflow() -> None:
    probabilities = np.array(
        [[0.85, 0.05, 0.02, 0.02, 0.02, 0.02, 0.02]] * 3
        + [[0.02, 0.85, 0.05, 0.03, 0.02, 0.02, 0.01]] * 4
    )
    timestamps = [float(index) for index in range(len(probabilities))]
    analysis = aggregate_predictions(
        timestamps, probabilities, TemporalConfig(smoothing_window=3), duration_s=6.0
    )

    assert analysis.summary["frames_analyzed"] == 7
    assert [segment["phase_id"] for segment in analysis.phases] == ["P1", "P2"]
    assert analysis.phases[0]["start_s"] == 0.0
    assert analysis.phases[0]["end_s"] == 3.0
    assert analysis.phases[1]["duration_s"] > 0
    assert len(analysis.transitions) == 1
    assert analysis.transitions[0]["from_phase"] == "P1"
    assert analysis.transitions[0]["to_phase"] == "P2"
    assert 0.0 <= analysis.summary["mean_confidence"] <= 1.0
    assert analysis.summary["dominant_phase"] in {"P1", "P2"}
    assert sum(frame["probabilities"]["P1"] for frame in analysis.frames) > 0


def test_aggregate_requires_aligned_input() -> None:
    with pytest.raises(ValueError):
        aggregate_predictions([0.0, 1.0], np.zeros((3, 7)), TemporalConfig())


def _results_payload() -> dict:
    probabilities = np.array([[0.8, 0.05, 0.03, 0.03, 0.03, 0.03, 0.03]] * 4)
    timestamps = [0.0, 1.0, 2.0, 3.0]
    aggregated = aggregate_predictions(timestamps, probabilities, TemporalConfig(), duration_s=4.0)
    return {
        "analysis_id": "abc123",
        "video_id": "video1",
        "video_filename": "case.avi",
        "status": "completed",
        "created_at": "2026-01-01T00:00:00+00:00",
        "video": {"duration_s": 4.0, "fps": 10.0, "width": 160, "height": 120, "frame_count": 40, "codec": "MJPG"},
        "processing": {"processing_seconds": 1.2},
        "model": {
            "name": "phase_net",
            "version": "1.0.0",
            "backbone": "resnet18",
            "dataset": "CholecT50 subset",
            "training_status": "trained",
            "created_at": "2026-01-01",
            "device": "cpu",
            "notes": "research",
            "reported_metrics": {},
        },
        "summary": aggregated.summary,
        "phases": aggregated.phases,
        "transitions": aggregated.transitions,
        "frames": aggregated.frames,
        "warnings": [],
    }


def test_csv_report_contains_probabilities() -> None:
    csv_text = build_csv(_results_payload())
    header = csv_text.splitlines()[0]
    assert header.startswith("frame_index,timestamp_s,phase_id,phase_name,confidence")
    assert "probability_P7" in header
    assert len(csv_text.splitlines()) == 5


def test_pdf_report_is_valid_pdf() -> None:
    pdf = build_pdf(_results_payload())
    assert pdf.startswith(b"%PDF")
    assert len(pdf) > 1000
    assert "Not a medical device" in DISCLAIMER
