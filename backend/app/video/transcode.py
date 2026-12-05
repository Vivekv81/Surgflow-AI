"""Browser-playable copies of uploaded videos.

OpenCV can decode codecs (MPEG-4 Part 2, MJPEG, ...) that browsers cannot play. For
streaming we therefore keep an H.264/yuv420p copy next to the original and serve that.
The original file is never modified and remains the input of the analysis pipeline.
"""

from __future__ import annotations

import logging
import subprocess
from pathlib import Path

import cv2

logger = logging.getLogger(__name__)

BROWSER_FOURCC = {"avc1", "h264", "x264", "hev1", "hvc1", "vp80", "vp90", "av01"}


def _fourcc(path: Path) -> str:
    capture = cv2.VideoCapture(str(path))
    try:
        code = int(capture.get(cv2.CAP_PROP_FOURCC))
    finally:
        capture.release()
    return "".join(chr((code >> (8 * i)) & 0xFF) for i in range(4)).lower().strip()


def web_copy_path(path: Path) -> Path:
    return path.with_name(f"{path.stem}.web.mp4")


def playable_path(path: Path) -> Path:
    """Return a path the browser can play, transcoding once and caching the result."""
    if path.suffix.lower() == ".mp4" and _fourcc(path) in BROWSER_FOURCC:
        return path
    target = web_copy_path(path)
    if target.exists() and target.stat().st_size > 0:
        return target
    try:
        import imageio_ffmpeg

        executable = imageio_ffmpeg.get_ffmpeg_exe()
        partial = target.with_suffix(".part.mp4")
        subprocess.run(
            [
                executable, "-y", "-loglevel", "error", "-i", str(path),
                "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-threads", "1",
                "-pix_fmt", "yuv420p", "-vf", "scale=-2:'min(720,ih)'",
                "-movflags", "+faststart", str(partial),
            ],
            check=True,
            timeout=900,
        )
        partial.replace(target)
        return target
    except Exception:  # noqa: BLE001 - fall back to the original file
        logger.exception("Could not create a browser-playable copy of %s", path)
        return path
