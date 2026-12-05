#!/usr/bin/env python
"""Rebuild a demo clip from the frames stored with a completed analysis.

The analysis pipeline writes its sampled frames (JPEG) plus ``results.json`` into
``DATA_DIR/analyses/<id>/``. Those frames are real frames from the source video, so a short
clip can be regenerated from them after temporary files (such as the original upload) are
lost. Each frame is held until the timestamp of the next one, which keeps the original pacing.

Example
-------
    python scripts/build_demo_video.py \
        --analysis backend/data/analyses/5e40609650e04ab5bc797f73a511c4d8 \
        --output docs/samples/demo_cholec.mp4
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2


def hold_counts(timestamps: list[float], duration_s: float, fps: float) -> list[int]:
    """Number of output frames each sampled frame is shown for."""
    bounds = [*timestamps, duration_s]
    counts = [max(1, round((bounds[i + 1] - bounds[i]) * fps)) for i in range(len(timestamps))]
    return counts


def build(analysis_dir: Path, output: Path, fps: float = 5.0) -> dict:
    results = json.loads((analysis_dir / "results.json").read_text())
    frames = sorted(results["frames"], key=lambda f: f["timestamp_s"])
    if not frames:
        raise SystemExit(f"no frames recorded in {analysis_dir / 'results.json'}")

    duration_s = float(results["video"]["duration_s"])
    timestamps = [float(frame["timestamp_s"]) for frame in frames]
    counts = hold_counts(timestamps, duration_s, fps)

    first = cv2.imread(str(analysis_dir / "frames" / "0000.jpg"))
    if first is None:
        raise SystemExit("frame 0000.jpg is missing or unreadable")
    height, width = first.shape[:2]

    output.parent.mkdir(parents=True, exist_ok=True)
    writer = cv2.VideoWriter(
        str(output), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height)
    )
    if not writer.isOpened():
        raise SystemExit(f"could not open a video writer for {output}")

    written = 0
    try:
        for index, count in enumerate(counts):
            image = cv2.imread(str(analysis_dir / "frames" / f"{index:04d}.jpg"))
            if image is None:
                raise SystemExit(f"frame {index:04d}.jpg is missing or unreadable")
            for _ in range(count):
                writer.write(image)
                written += 1
    finally:
        writer.release()

    return {
        "output": str(output),
        "frames_written": written,
        "fps": fps,
        "duration_s": round(written / fps, 2),
        "size_bytes": output.stat().st_size,
        "source_frames": len(frames),
        "source": str(analysis_dir),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--analysis",
        required=True,
        type=Path,
        help="analysis directory containing results.json and frames/",
    )
    parser.add_argument("--output", required=True, type=Path, help="destination .mp4")
    parser.add_argument("--fps", type=float, default=5.0, help="output frame rate")
    args = parser.parse_args()

    info = build(args.analysis, args.output, args.fps)
    for key, value in info.items():
        print(f"{key}: {value}")


if __name__ == "__main__":
    main()
