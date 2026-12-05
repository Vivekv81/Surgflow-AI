"""Shared test fixtures: isolated storage, a temporary app and a synthetic video."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"
for path in (str(BACKEND_ROOT), str(REPO_ROOT)):
    if path not in sys.path:
        sys.path.insert(0, path)


@pytest.fixture(scope="session")
def synthetic_video(tmp_path_factory) -> Path:
    """A short H.264-free AVI with distinct colour bands, decodable by OpenCV."""

    path = tmp_path_factory.mktemp("videos") / "sample.avi"
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 10.0, (160, 120))
    colours = [(48, 48, 48), (120, 120, 120), (200, 180, 160), (90, 110, 90), (30, 60, 120)]
    for index in range(60):
        frame = np.full((120, 160, 3), colours[index // 12], dtype=np.uint8)
        cv2.circle(frame, (80, 60), 18, (255, 255, 255), -1)
        writer.write(frame)
    writer.release()
    return path


@pytest.fixture()
def client(tmp_path, monkeypatch) -> TestClient:
    """A TestClient backed by a throwaway data directory and the real checkpoint."""

    from app.core.config import get_settings

    monkeypatch.setenv("DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("ENVIRONMENT", "test")
    get_settings.cache_clear()

    from app.api import deps

    deps.get_database.cache_clear()
    deps.get_engine.cache_clear()

    from app.main import create_app

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()
    deps.get_database.cache_clear()
    deps.get_engine.cache_clear()
    os.environ.pop("DATA_DIR", None)
