"""Filesystem storage: uploads, analysis artefacts and frame thumbnails."""

from __future__ import annotations

import hashlib
import json
from functools import lru_cache
import shutil
from pathlib import Path

from app.core.config import Settings

CHUNK_SIZE = 1 << 20


def stream_to_disk(source, destination: Path, max_bytes: int) -> tuple[int, str]:
    """Copy an upload stream to disk, enforcing a hard size limit and hashing it."""

    destination.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    written = 0
    with destination.open("wb") as handle:
        while chunk := source.read(CHUNK_SIZE):
            written += len(chunk)
            if written > max_bytes:
                handle.close()
                destination.unlink(missing_ok=True)
                raise ValueError(f"File exceeds the {max_bytes // (1024 * 1024)} MB limit")
            digest.update(chunk)
            handle.write(chunk)
    return written, digest.hexdigest()


def analysis_dir(settings: Settings, analysis_id: str) -> Path:
    directory = settings.analyses_dir / analysis_id
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def analysis_results_path(settings: Settings, analysis_id: str) -> Path:
    return analysis_dir(settings, analysis_id) / "results.json"


def analysis_frames_dir(settings: Settings, analysis_id: str) -> Path:
    directory = analysis_dir(settings, analysis_id) / "frames"
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def write_results(settings: Settings, analysis_id: str, payload: dict) -> Path:
    path = analysis_results_path(settings, analysis_id)
    path.write_text(json.dumps(payload, indent=2))
    return path


@lru_cache(maxsize=32)
def _parse_results(path: str, mtime_ns: int) -> dict:
    """Parsed results are immutable once written, so cache them per (path, mtime)."""
    return json.loads(Path(path).read_text())


def read_results(settings: Settings, analysis_id: str) -> dict | None:
    path = analysis_results_path(settings, analysis_id)
    if not path.exists():
        return None
    return _parse_results(str(path), path.stat().st_mtime_ns)


def verification_path(settings: Settings, analysis_id: str) -> Path:
    return analysis_dir(settings, analysis_id) / "verification.json"


def write_verification(settings: Settings, analysis_id: str, payload: dict) -> None:
    verification_path(settings, analysis_id).write_text(json.dumps(payload, indent=2), encoding="utf-8")


def read_verification(settings: Settings, analysis_id: str) -> dict | None:
    path = verification_path(settings, analysis_id)
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def delete_verification(settings: Settings, analysis_id: str) -> None:
    verification_path(settings, analysis_id).unlink(missing_ok=True)


def delete_analysis_artifacts(settings: Settings, analysis_id: str) -> None:
    shutil.rmtree(settings.analyses_dir / analysis_id, ignore_errors=True)
