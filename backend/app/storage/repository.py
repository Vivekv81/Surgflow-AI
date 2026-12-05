"""Repositories: every SQL statement of the application lives here."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from app.storage.db import Database


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class VideoRepository:
    def __init__(self, database: Database) -> None:
        self.database = database

    def create(
        self,
        *,
        video_id: str,
        filename: str,
        stored_path: str,
        mime_type: str,
        size_bytes: int,
        sha256: str,
        duration_s: float | None,
        fps: float | None,
        width: int | None,
        height: int | None,
        frame_count: int | None,
        codec: str | None,
    ) -> dict:
        with self.database.connect() as connection:
            connection.execute(
                """
                INSERT INTO videos (id, filename, stored_path, mime_type, size_bytes, sha256,
                                    duration_s, fps, width, height, frame_count, codec, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    video_id,
                    filename,
                    stored_path,
                    mime_type,
                    size_bytes,
                    sha256,
                    duration_s,
                    fps,
                    width,
                    height,
                    frame_count,
                    codec,
                    utc_now(),
                ),
            )
        return self.get(video_id)

    def get(self, video_id: str) -> dict | None:
        with self.database.connect() as connection:
            row = connection.execute("SELECT * FROM videos WHERE id = ?", (video_id,)).fetchone()
        return dict(row) if row else None

    def list(self, limit: int = 50) -> list[dict]:
        with self.database.connect() as connection:
            rows = connection.execute(
                "SELECT * FROM videos ORDER BY created_at DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(row) for row in rows]

    def delete(self, video_id: str) -> None:
        with self.database.connect() as connection:
            connection.execute("DELETE FROM videos WHERE id = ?", (video_id,))


class AnalysisRepository:
    def __init__(self, database: Database) -> None:
        self.database = database

    def create(self, *, analysis_id: str, video_id: str, params: dict) -> dict:
        with self.database.connect() as connection:
            connection.execute(
                """
                INSERT INTO analyses (id, video_id, status, progress, stage, message,
                                      params_json, created_at)
                VALUES (?, ?, 'queued', 0, 'queued', 'Queued for processing', ?, ?)
                """,
                (analysis_id, video_id, json.dumps(params), utc_now()),
            )
        return self.get(analysis_id)

    def get(self, analysis_id: str) -> dict | None:
        with self.database.connect() as connection:
            row = connection.execute(
                "SELECT * FROM analyses WHERE id = ?", (analysis_id,)
            ).fetchone()
        return dict(row) if row else None

    def list(self, limit: int = 30, video_id: str | None = None) -> list[dict]:
        query = "SELECT * FROM analyses"
        params: tuple = ()
        if video_id:
            query += " WHERE video_id = ?"
            params = (video_id,)
        query += " ORDER BY created_at DESC LIMIT ?"
        with self.database.connect() as connection:
            rows = connection.execute(query, (*params, limit)).fetchall()
        return [dict(row) for row in rows]

    def update_status(
        self,
        analysis_id: str,
        *,
        status: str | None = None,
        progress: int | None = None,
        stage: str | None = None,
        message: str | None = None,
        error: str | None = None,
        started: bool = False,
        finished: bool = False,
        summary: dict | None = None,
        model: dict | None = None,
    ) -> None:
        assignments: list[str] = []
        values: list = []
        for column, value in (
            ("status", status),
            ("progress", progress),
            ("stage", stage),
            ("message", message),
            ("error", error),
        ):
            if value is not None:
                assignments.append(f"{column} = ?")
                values.append(value)
        if started:
            assignments.append("started_at = ?")
            values.append(utc_now())
        if finished:
            assignments.append("finished_at = ?")
            values.append(utc_now())
        if summary is not None:
            assignments.append("summary_json = ?")
            values.append(json.dumps(summary))
        if model is not None:
            assignments.append("model_json = ?")
            values.append(json.dumps(model))
        if not assignments:
            return
        values.append(analysis_id)
        with self.database.connect() as connection:
            connection.execute(
                f"UPDATE analyses SET {', '.join(assignments)} WHERE id = ?", tuple(values)
            )

    def delete(self, analysis_id: str) -> None:
        with self.database.connect() as connection:
            connection.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,))
