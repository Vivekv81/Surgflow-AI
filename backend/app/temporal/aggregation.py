"""Temporal aggregation: frame predictions -> phases, transitions and summary.

The chain is explicit and configurable:

1. centred moving average of the per-frame probabilities;
2. Viterbi decoding against the transition matrix estimated during training;
3. short-segment removal;
4. segment bookkeeping (start, end, duration, mean confidence);

Confidence is always the (averaged) probability of the decided phase, never a
recoded or hardcoded value.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from app.core.phases import PHASES, PHASE_BY_INDEX
from ml.models.temporal import (
    TemporalConfig,
    default_transition_matrix,
    moving_average,
    remove_short_segments,
    viterbi_decode,
)


@dataclass
class AggregatedAnalysis:
    frames: list[dict] = field(default_factory=list)
    phases: list[dict] = field(default_factory=list)
    transitions: list[dict] = field(default_factory=list)
    summary: dict = field(default_factory=dict)


def _segment_end(timestamps: list[float], start_index: int, end_index: int, duration_s: float | None) -> float:
    if end_index < len(timestamps):
        return float(timestamps[end_index])
    if duration_s:
        return float(duration_s)
    step = timestamps[-1] - timestamps[-2] if len(timestamps) > 1 else 1.0
    return float(timestamps[-1] + step)


def aggregate_predictions(
    timestamps: list[float],
    probabilities: np.ndarray,
    config: TemporalConfig,
    transition_matrix: np.ndarray | None = None,
    duration_s: float | None = None,
    thumbnail_urls: list[str | None] | None = None,
) -> AggregatedAnalysis:
    """Turn frame-level probabilities into a chronological surgical workflow."""

    if len(timestamps) != len(probabilities) or not len(timestamps):
        raise ValueError("Timestamps and probabilities must be non-empty and aligned")

    averaged = moving_average(np.asarray(probabilities, dtype=np.float64), config.smoothing_window)
    matrix = default_transition_matrix(len(PHASES)) if transition_matrix is None else transition_matrix
    if config.use_viterbi:
        decoded = viterbi_decode(averaged, matrix, config.transition_penalty).tolist()
    else:
        decoded = averaged.argmax(axis=1).tolist()
    labels = remove_short_segments(decoded, config.min_segment_frames)

    confidences = averaged[np.arange(len(labels)), np.asarray(labels)]
    frames: list[dict] = []
    for position, label in enumerate(labels):
        phase = PHASE_BY_INDEX[label]
        frames.append(
            {
                "index": position,
                "timestamp_s": round(float(timestamps[position]), 3),
                "phase_id": phase.id,
                "phase_name": phase.name,
                "confidence": round(float(confidences[position]), 4),
                "probabilities": {
                    definition.id: round(float(averaged[position, definition.index]), 4) for definition in PHASES
                },
                "thumbnail_url": (thumbnail_urls[position] if thumbnail_urls else None),
            }
        )

    phases: list[dict] = []
    transitions: list[dict] = []
    start = 0
    for index in range(1, len(labels) + 1):
        if index == len(labels) or labels[index] != labels[start]:
            phase = PHASE_BY_INDEX[labels[start]]
            end_s = _segment_end(timestamps, start, index, duration_s)
            segment_frames = frames[start:index]
            phases.append(
                {
                    "phase_id": phase.id,
                    "phase_name": phase.name,
                    "phase_index": phase.index,
                    "color": phase.color,
                    "start_s": round(float(timestamps[start]), 3),
                    "end_s": round(end_s, 3),
                    "duration_s": round(max(end_s - float(timestamps[start]), 0.0), 3),
                    "frame_count": len(segment_frames),
                    "mean_confidence": round(
                        float(np.mean([frame["confidence"] for frame in segment_frames])), 4
                    ),
                }
            )
            if phases.__len__() > 1:
                previous = phases[-2]
                transitions.append(
                    {
                        "from_phase": previous["phase_id"],
                        "from_phase_name": previous["phase_name"],
                        "to_phase": phase.id,
                        "to_phase_name": phase.name,
                        "at_s": round(float(timestamps[start]), 3),
                    }
                )
            start = index

    phase_durations: dict[str, float] = {}
    for segment in phases:
        phase_durations[segment["phase_id"]] = round(
            phase_durations.get(segment["phase_id"], 0.0) + segment["duration_s"], 3
        )
    dominant = max(phase_durations, key=phase_durations.get) if phase_durations else "P1"
    analysed_duration = phases[-1]["end_s"] - phases[0]["start_s"] if phases else 0.0
    summary = {
        "duration_s": round(float(duration_s or (timestamps[-1] + (timestamps[-1] - timestamps[0]) / max(len(timestamps) - 1, 1))), 3),
        "analysed_duration_s": round(float(analysed_duration), 3),
        "frames_analyzed": len(frames),
        "phases_detected": len({segment["phase_id"] for segment in phases}),
        "transitions": len(transitions),
        "mean_confidence": round(float(np.mean(confidences)) if len(confidences) else 0.0, 4),
        "dominant_phase": dominant,
        "dominant_phase_name": PHASE_BY_INDEX[int(dominant[1:]) - 1].name,
        "phase_durations": phase_durations,
    }
    return AggregatedAnalysis(frames=frames, phases=phases, transitions=transitions, summary=summary)
