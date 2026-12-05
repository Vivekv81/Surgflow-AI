"""End-to-end smoke test against a running FastAPI instance.

Runs the real workflow: health -> model status -> upload -> analyse -> poll ->
results -> timeline -> exports. Intended for local verification and CI::

    python scripts/smoke_test_api.py --base-url http://localhost:8000 --video /tmp/demo.mp4
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import httpx


def main() -> int:
    parser = argparse.ArgumentParser(description="Smoke test the Surgflow AI API")
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--video", type=Path, required=True)
    parser.add_argument("--timeout", type=float, default=180.0)
    args = parser.parse_args()

    base = args.base_url.rstrip("/")
    with httpx.Client(base_url=base, timeout=120.0) as client:
        health = client.get("/api/health").json()
        print("health:", health)
        assert health["status"] == "ok", "service is not healthy"

        status = client.get("/api/model/status").json()
        print("model:", status["available"], status["engine"], status["device"])
        assert status["available"], "no checkpoint installed"
        print("model metrics:", status["metadata"]["metrics"]["test"]["raw"]["accuracy"])

        with args.video.open("rb") as handle:
            response = client.post(
                "/api/videos/upload", files={"file": (args.video.name, handle, "video/mp4")}
            )
        assert response.status_code == 201, response.text
        video = response.json()
        print("uploaded:", video["id"], video["metadata"])

        response = client.post(
            f"/api/videos/{video['id']}/analyze",
            json={"sample_interval_s": 2.0, "max_frames": 60, "smoothing_window": 5},
        )
        assert response.status_code == 202, response.text
        analysis_id = response.json()["id"]
        print("analysis queued:", analysis_id)

        deadline = time.time() + args.timeout
        final: dict = {}
        while time.time() < deadline:
            final = client.get(f"/api/analyses/{analysis_id}").json()
            print(f"  status={final['status']} progress={final['progress']} stage={final['stage']}")
            if final["status"] in {"completed", "failed"}:
                break
            time.sleep(2.0)
        assert final.get("status") == "completed", f"analysis did not complete: {final}"

        results = client.get(f"/api/analyses/{analysis_id}/results").json()
        print("summary:", results["summary"])
        print("phases:", [(p["phase_id"], round(p["start_s"], 1), round(p["duration_s"], 1)) for p in results["phases"]])
        assert results["frames"], "no frame predictions stored"

        timeline = client.get(f"/api/analyses/{analysis_id}/timeline").json()
        assert timeline["phases"], "timeline is empty"

        for fmt in ("json", "csv", "pdf"):
            export = client.get(f"/api/analyses/{analysis_id}/export", params={"format": fmt})
            assert export.status_code == 200, export.text
            assert len(export.content) > 200, f"{fmt} export is suspiciously small"
            print(f"export {fmt}: {len(export.content)} bytes")

        frame = client.get(f"/api/analyses/{analysis_id}/frames/0.jpg")
        assert frame.status_code == 200 and frame.headers["content-type"] == "image/jpeg"
        print("thumbnail bytes:", len(frame.content))

        docs = client.get("/openapi.json")
        assert docs.status_code == 200 and "paths" in docs.json()
        print("openapi paths:", len(docs.json()["paths"]))

    print("SMOKE TEST PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
