"""Video metadata extraction and content validation.

Uploads are validated by decoding them, never by trusting the file extension:
a file is accepted only if OpenCV can open it and read a non-degenerate frame.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path

import cv2

from app.core.errors import ValidationError
from app.core.logging import get_logger

logger = get_logger(__name__)

# OpenCV decodes by fourcc; these cover the supported clinical export formats.
SUPPORTED_FOURCC = {"avc1", "h264", "avc3", "mp4v", "XVID", "DIVX", "MJPG", "FFV1", "VP80", "VP90", "HEVC"}


@dataclass
class VideoProbe:
    duration_s: float | None
    fps: float | None
    width: int | None
    height: int | None
    frame_count: int | None
    codec: str | None

    def to_dict(self) -> dict:
        return asdict(self)


def probe_video(path: Path) -> VideoProbe:
    """Read the container metadata of a video file."""

    capture = cv2.VideoCapture(str(path))
    if not capture.isOpened():
        raise ValidationError("The uploaded file could not be decoded as a video.")

    try:
        fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0) or None
        frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0) or None
        width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0) or None
        height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0) or None
        fourcc_value = int(capture.get(cv2.CAP_PROP_FOURCC) or 0)
        codec = "".join(chr((fourcc_value >> (8 * index)) & 0xFF) for index in range(4)).strip() or None

        duration = float(frame_count / fps) if frame_count and fps else None
        if duration is None:
            msec = float(capture.get(cv2.CAP_PROP_POS_MSEC) or 0.0)
            duration = msec / 1000 if msec else None
        return VideoProbe(
            duration_s=round(duration, 3) if duration else None,
            fps=round(fps, 3) if fps else None,
            width=width,
            height=height,
            frame_count=frame_count,
            codec=codec,
        )
    finally:
        capture.release()


def validate_video_content(path: Path) -> VideoProbe:
    """Validate that the file is a readable video with sane dimensions."""

    probe = probe_video(path)
    if not probe.width or not probe.height:
        raise ValidationError("The uploaded file has no decodable video stream.")
    if probe.width < 64 or probe.height < 64:
        raise ValidationError("The video resolution is too small to analyse.")
    if not probe.duration_s or probe.duration_s < 1.0:
        raise ValidationError("The video is shorter than one second or has no readable duration.")
    if probe.codec and probe.codec not in SUPPORTED_FOURCC:
        logger.info("unrecognised_codec codec=%s (decoding still succeeded)", probe.codec)

    capture = cv2.VideoCapture(str(path))
    try:
        ok, frame = capture.read()
        if not ok or frame is None or frame.size == 0:
            raise ValidationError("The first video frame could not be decoded; the file may be corrupt.")
    finally:
        capture.release()
    return probe
