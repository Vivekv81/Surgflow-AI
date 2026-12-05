"""Per-video correctness estimates and verification against ground truth.

Two different things are reported, and they must not be confused:

* ``reliability`` - computed for *every* analysis without any labels. The headline
  ``estimated_correctness`` is the mean probability the model assigned to the phase it
  finally decided on. It is the model's own belief, not a verified accuracy. It is shown
  next to the accuracy measured on held-out test videos (``benchmark_accuracy``) and to
  ``agreement`` (how often the raw per-frame reading equals the smoothed decision).
* ``verification`` - computed only when the user supplies ground-truth phase segments
  (CSV ``phase_id,start_s,end_s``). Then accuracy is a real, measured number.
"""

from __future__ import annotations

import csv
import io
import json
import re

from app.core.errors import ValidationError

METHOD = (
    "estimated_correctness = mean probability of the decided phase over all sampled frames "
    "(model-estimated, not verified). agreement = share of frames whose raw top phase equals "
    "the smoothed phase. benchmark_accuracy = accuracy measured on held-out test videos."
)


def _top(probabilities: dict[str, float]) -> str:
    return max(probabilities, key=probabilities.get) if probabilities else ""


def _phase_index(phase_id: str) -> int | None:
    match = re.fullmatch(r"P(\d+)", phase_id.strip().upper())
    return int(match.group(1)) - 1 if match else None


def compute_reliability(results: dict) -> dict:
    frames = results.get("frames") or []
    count = len(frames)
    if not count:
        return {"estimated_correctness": None, "level": "unknown", "method": METHOD}
    mean_confidence = sum(f["confidence"] for f in frames) / count
    agreement = sum(1 for f in frames if _top(f["probabilities"]) == f["phase_id"]) / count
    high_share = sum(1 for f in frames if f["confidence"] >= 0.6) / count
    metrics = (results.get("model") or {}).get("reported_metrics") or {}
    benchmark = metrics.get("test_temporal_accuracy")
    if benchmark is None:
        benchmark = metrics.get("test")

    if mean_confidence >= 0.75 and agreement >= 0.8:
        level = "high"
    elif mean_confidence >= 0.55 and agreement >= 0.6:
        level = "medium"
    else:
        level = "low"

    return {
        "estimated_correctness": round(mean_confidence, 4),
        "agreement": round(agreement, 4),
        "high_confidence_share": round(high_share, 4),
        "benchmark_accuracy": round(float(benchmark), 4) if benchmark is not None else None,
        "level": level,
        "frames": count,
        "method": METHOD,
    }


def parse_ground_truth(text: str) -> list[dict]:
    """Accept CSV (phase_id,start_s,end_s with optional header) or a JSON list of segments."""

    text = text.strip().lstrip("﻿")
    if not text:
        raise ValidationError("The ground-truth file is empty")
    segments: list[dict] = []
    try:
        if text.startswith("["):
            for item in json.loads(text):
                segments.append(
                    {"phase_id": str(item["phase_id"]).upper(), "start_s": float(item["start_s"]), "end_s": float(item["end_s"])}
                )
        else:
            for row in csv.reader(io.StringIO(text)):
                if not row or row[0].strip().startswith("#"):
                    continue
                if len(row) < 3:
                    raise ValueError("expected three columns")
                if _phase_index(row[0]) is None:
                    if segments:
                        raise ValueError(f"unknown phase '{row[0]}'")
                    continue  # header row
                segments.append({"phase_id": row[0].strip().upper(), "start_s": float(row[1]), "end_s": float(row[2])})
    except (ValueError, KeyError, TypeError) as error:
        raise ValidationError(
            "Ground truth must be CSV rows 'phase_id,start_s,end_s' (e.g. P1,0,45.5) or a JSON list of such objects",
            details={"reason": str(error)},
        ) from error
    segments = [s for s in segments if _phase_index(s["phase_id"]) is not None and s["end_s"] > s["start_s"]]
    if not segments:
        raise ValidationError("No valid ground-truth segments found (phases must be P1..P7 and end_s > start_s)")
    return segments


def verify_against_truth(results: dict, segments: list[dict]) -> dict:
    frames = results.get("frames") or []

    def truth_at(t: float) -> str | None:
        for segment in segments:
            if segment["start_s"] <= t < segment["end_s"]:
                return segment["phase_id"]
        return None

    compared = smoothed_ok = raw_ok = adjacent_ok = 0
    per_phase: dict[str, dict[str, int]] = {}
    for frame in frames:
        truth = truth_at(frame["timestamp_s"])
        if truth is None:
            continue
        compared += 1
        raw = _top(frame["probabilities"])
        decided = frame["phase_id"]
        smoothed_ok += decided == truth
        raw_ok += raw == truth
        a, b = _phase_index(decided), _phase_index(truth)
        adjacent_ok += a is not None and b is not None and abs(a - b) <= 1
        entry = per_phase.setdefault(truth, {"support": 0, "correct": 0})
        entry["support"] += 1
        entry["correct"] += decided == truth
    if not compared:
        raise ValidationError("The ground-truth segments do not overlap any analysed frame")
    return {
        "frames_compared": compared,
        "accuracy": round(smoothed_ok / compared, 4),
        "frame_accuracy": round(raw_ok / compared, 4),
        "adjacent_accuracy": round(adjacent_ok / compared, 4),
        "per_phase": {
            phase: {"support": v["support"], "recall": round(v["correct"] / v["support"], 4)}
            for phase, v in sorted(per_phase.items())
        },
        "segments": segments,
    }
