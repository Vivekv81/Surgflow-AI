"""Frame sampling: seek, decode, downscale and persist representative frames.

Timestamps are planned up-front so the model always sees frames at a known,
reported time, and the original video timeline is preserved in the results.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from app.core.logging import get_logger

logger = get_logger(__name__)
THUMBNAIL_MAX_WIDTH = 640


@dataclass
class SampledFrame:
    index: int
    timestamp_s: float
    frame_id: int
    image: np.ndarray  # BGR, full decoded frame
    thumbnail_path: Path | None = None


def plan_timestamps(duration_s: float, interval_s: float, max_frames: int) -> list[float]:
    """Return evenly spaced timestamps across the video, capped at ``max_frames``."""

    if duration_s <= 0:
        return []
    interval = max(interval_s, duration_s / max_frames)
    count = int(duration_s // interval)
    timestamps = [round(index * interval, 3) for index in range(count)]
    if not timestamps:
        timestamps = [0.0]
        return timestamps
    if timestamps[-1] > duration_s - interval * 0.5:
        timestamps.pop()
    return timestamps[:max_frames] or [0.0]


def extract_sampled_frames(
    video_path: Path,
    duration_s: float,
    fps: float | None,
    timestamps: list[float],
    thumbnail_dir: Path | None = None,
    jpeg_quality: int = 80,
) -> list[SampledFrame]:
    """Decode the frame closest to each timestamp; corrupted frames are skipped."""

    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        raise RuntimeError("Unable to open the stored video for frame extraction")

    sampled: list[SampledFrame] = []
    if thumbnail_dir is not None:
        thumbnail_dir.mkdir(parents=True, exist_ok=True)
    try:
        for index, timestamp in enumerate(timestamps):
            if fps and fps > 0:
                capture.set(cv2.CAP_PROP_POS_FRAMES, int(round(timestamp * fps)))
            else:
                capture.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
            ok, frame = capture.read()
            if not ok or frame is None or frame.size == 0:
                logger.warning("frame_decode_failed timestamp=%.3f", timestamp)
                continue
            thumbnail_path = None
            if thumbnail_dir is not None:
                thumbnail_path = thumbnail_dir / f"{index:04d}.jpg"
                height, width = frame.shape[:2]
                if width > THUMBNAIL_MAX_WIDTH:
                    scale = THUMBNAIL_MAX_WIDTH / width
                    thumbnail = cv2.resize(
                        frame, (THUMBNAIL_MAX_WIDTH, int(height * scale)), interpolation=cv2.INTER_AREA
                    )
                else:
                    thumbnail = frame
                cv2.imwrite(str(thumbnail_path), thumbnail, [cv2.IMWRITE_JPEG_QUALITY, jpeg_quality])
            sampled.append(
                SampledFrame(
                    index=index,
                    timestamp_s=float(timestamp),
                    frame_id=int(round(timestamp * (fps or 25))),
                    image=frame,
                    thumbnail_path=thumbnail_path,
                )
            )
    finally:
        capture.release()

    if not sampled:
        raise RuntimeError("No frame could be decoded from the stored video")
    return sampled
