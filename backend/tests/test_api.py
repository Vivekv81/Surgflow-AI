"""API tests: health, upload validation, analysis lifecycle, exports."""

from __future__ import annotations

import time
from pathlib import Path

from fastapi.testclient import TestClient


def test_health(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["storage_writable"] is True
    assert payload["version"]


def test_model_status(client: TestClient) -> None:
    response = client.get("/api/model/status")
    assert response.status_code == 200
    payload = response.json()
    assert payload["engine"] == "phase_net"
    assert payload["device"] == "cpu"
    assert len(payload["phases"]) == 7
    assert [phase["id"] for phase in payload["phases"]] == ["P1", "P2", "P3", "P4", "P5", "P6", "P7"]
    if payload["available"]:
        assert payload["metadata"]["backbone"] == "resnet18"
        assert "metrics" in payload["metadata"]


def test_upload_rejects_wrong_extension(client: TestClient) -> None:
    response = client.post(
        "/api/videos/upload", files={"file": ("notes.txt", b"not a video", "text/plain")}
    )
    assert response.status_code == 422
    assert "Unsupported file type" in response.json()["error"]["message"]


def test_upload_rejects_non_video_content(client: TestClient) -> None:
    response = client.post(
        "/api/videos/upload",
        files={"file": ("broken.mp4", b"\x00\x01\x02 not really an mp4", "video/mp4")},
    )
    assert response.status_code == 422
    assert "error" in response.json()


def test_upload_unknown_video(client: TestClient) -> None:
    assert client.get("/api/videos/does-not-exist").status_code == 404
    assert client.get("/api/analyses/does-not-exist").status_code == 404


def test_upload_and_analyse_full_flow(client: TestClient, synthetic_video: Path) -> None:
    with synthetic_video.open("rb") as handle:
        upload = client.post(
            "/api/videos/upload", files={"file": (synthetic_video.name, handle, "video/x-msvideo")}
        )
    assert upload.status_code == 201, upload.text
    video = upload.json()
    assert video["metadata"]["width"] == 160
    assert video["metadata"]["duration_s"] == 6.0
    assert video["analysis_count"] == 0

    started = client.post(
        f"/api/videos/{video['id']}/analyze",
        json={"sample_interval_s": 1.0, "max_frames": 8, "smoothing_window": 3},
    )
    assert started.status_code == 202, started.text
    analysis_id = started.json()["id"]

    deadline = time.time() + 120
    status = "queued"
    while time.time() < deadline and status not in {"completed", "failed"}:
        status = client.get(f"/api/analyses/{analysis_id}").json()["status"]
        time.sleep(0.5)
    assert status == "completed", client.get(f"/api/analyses/{analysis_id}").json()

    results = client.get(f"/api/analyses/{analysis_id}/results")
    assert results.status_code == 200
    payload = results.json()
    assert payload["analysis_id"] == analysis_id
    assert payload["summary"]["frames_analyzed"] >= 4
    assert payload["frames"]
    assert payload["phases"]
    frame = payload["frames"][0]
    assert frame["phase_id"] in {f"P{index}" for index in range(1, 8)}
    assert 0.0 <= frame["confidence"] <= 1.0
    assert abs(sum(frame["probabilities"].values()) - 1.0) < 0.05
    assert payload["model"]["name"]
    assert payload["processing"]["processing_seconds"] >= 0

    timeline = client.get(f"/api/analyses/{analysis_id}/timeline").json()
    assert timeline["duration_s"] > 0
    assert timeline["phases"][0]["start_s"] == 0.0

    thumb = client.get(f"/api/analyses/{analysis_id}/frames/0.jpg")
    assert thumb.status_code == 200
    assert thumb.headers["content-type"] == "image/jpeg"

    for fmt, content_type in (
        ("json", "application/json"),
        ("csv", "text/csv"),
        ("pdf", "application/pdf"),
    ):
        export = client.get(f"/api/analyses/{analysis_id}/export?format={fmt}")
        assert export.status_code == 200
        assert export.headers["content-type"].startswith(content_type)
        assert len(export.content) > 200
        assert "attachment" in export.headers["content-disposition"]

    listing = client.get("/api/analyses").json()
    assert listing["total"] >= 1

    video_after = client.get(f"/api/videos/{video['id']}").json()
    assert video_after["analysis_count"] == 1
    assert video_after["latest_analysis_id"] == analysis_id


def test_analysis_requires_completed_results(client: TestClient, synthetic_video: Path) -> None:
    with synthetic_video.open("rb") as handle:
        video = client.post(
            "/api/videos/upload", files={"file": (synthetic_video.name, handle, "video/x-msvideo")}
        ).json()
    started = client.post(f"/api/videos/{video['id']}/analyze", json={"sample_interval_s": 2.0})
    assert started.status_code == 202
    # Results are not readable before completion (or immediately conflicts).
    response = client.get(f"/api/analyses/{started.json()['id']}/results")
    assert response.status_code in {409, 200}


def test_openapi_document(client: TestClient) -> None:
    document = client.get("/openapi.json").json()
    paths = document["paths"]
    for path in (
        "/api/health",
        "/api/model/status",
        "/api/videos/upload",
        "/api/videos/{video_id}",
        "/api/videos/{video_id}/analyze",
        "/api/analyses/{analysis_id}",
        "/api/analyses/{analysis_id}/results",
        "/api/analyses/{analysis_id}/timeline",
        "/api/analyses/{analysis_id}/export",
    ):
        assert path in paths, path
