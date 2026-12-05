"""Build a frame-level manifest for phase / instrument learning.

Two public frame sources are supported, both derived from Cholec80 videos and
both joined against the official CAMMA phase / instrument annotations
(``ch80_labels.zip``, 1 fps pickles):

``cholect50``
    CholecT50 frames (1 fps, one JPEG/PNG per second of each video) published as
    a HuggingFace dataset. ``scripts/download_cholec_frames.py`` fetches a
    balanced subset of them.

``seg8k``
    CholecSeg8k frames (25 fps frame ids preserved in the file name) for 17
    Cholec80 videos.

Splits are always by video, never by frame. The chosen videos are written to
``ml/data/dataset_split.json`` so training runs are reproducible.

Usage::

    python -m ml.datasets.cholec80 --source cholect50 \
        --images /data/cholect50_frames --records /data/cholect50_records.csv \
        --labels /data/labels --output ml/data/manifest_cholect50.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import pickle
import re
from pathlib import Path

from app.core.phases import INSTRUMENTS, product_index_from_cholec80_index

FRAME_PATTERN = re.compile(r"frame_(\d+)_endo\.png$")
SPLIT_SIZES = {"train": 20, "val": 5, "test": 5}
SPLIT_FILE = Path("ml/data/dataset_split.json")

MANIFEST_COLUMNS = (
    "video_id",
    "frame_id",
    "split",
    "relative_path",
    "phase_index",
    "phase_id",
    "cholec80_phase_index",
    *(f"tool_{name.lower()}" for name in INSTRUMENTS),
)


def entry_frame_id(entry: dict) -> int | None:
    """Frame id of an annotation entry, whatever variant of the release produced it.

    The CAMMA pickles come in several flavours: some store ``Original_frame_id``,
    others only a ``unique_id`` that encodes ``video * 1e8 + frame_index``.
    """

    for key in ("Original_frame_id", "Frame_id"):
        if entry.get(key) is not None:
            return int(entry[key])
    unique_id = entry.get("unique_id")
    if unique_id is not None:
        return int(unique_id) % 100_000_000
    return None


def load_phase_annotations(labels_dir: Path) -> dict[str, dict[int, dict]]:
    """Return ``{video: {original_frame_id: annotation}}`` from the 1 fps pickles."""

    annotations: dict[str, dict[int, dict]] = {}
    candidates = sorted(labels_dir.rglob("1fps*.pickle"))
    if not candidates:
        raise FileNotFoundError(f"No 1fps*.pickle label files found under {labels_dir}")
    for path in candidates:
        with path.open("rb") as handle:
            payload = pickle.load(handle)
        if not isinstance(payload, dict):
            continue
        for video, sequence in payload.items():
            if not isinstance(sequence, list) or not sequence:
                continue
            frame_map = annotations.setdefault(video, {})
            for entry in sequence:
                if not isinstance(entry, dict) or "Phase_gt" not in entry:
                    continue
                frame_id = entry_frame_id(entry)
                if frame_id is None:
                    continue
                frame_map[frame_id] = entry
    return annotations


def nearest_annotation(frame_map: dict[int, dict], frame_id: int) -> dict | None:
    """Annotations are stored at 1 fps; look up the closest annotated frame."""

    if not frame_map:
        return None
    if frame_id in frame_map:
        return frame_map[frame_id]
    return frame_map[min(frame_map, key=lambda candidate: abs(candidate - frame_id))]


def select_split_videos(available: list[str]) -> dict[str, list[str]]:
    """Deterministic video-level split: train / val / test, 20 / 5 / 5 videos."""

    videos = sorted(available)
    needed = sum(SPLIT_SIZES.values())
    if len(videos) < needed:
        raise ValueError(f"Need at least {needed} annotated videos, found {len(videos)}")
    videos = videos[:needed]
    train_end = SPLIT_SIZES["train"]
    val_end = train_end + SPLIT_SIZES["val"]
    return {
        "train": videos[:train_end],
        "val": videos[train_end:val_end],
        "test": videos[val_end:],
    }


def split_lookup(splits: dict[str, list[str]]) -> dict[str, str]:
    lookup: dict[str, str] = {}
    for name, videos in splits.items():
        for video in videos:
            lookup[video] = name
    return lookup


def cholect50_records(records_csv: Path) -> list[dict[str, object]]:
    """Read the downloader's record file listing the sampled CholecT50 frames."""

    with records_csv.open() as handle:
        rows = list(csv.DictReader(handle))
    return [
        {
            "video_id": row["video_id"],
            "frame_id": int(row["frame_id"]),
            "relative_path": row["relative_path"],
        }
        for row in rows
    ]


def cholecseg8k_records(frames_dir: Path) -> list[dict[str, object]]:
    records: list[dict[str, object]] = []
    for frame_path in sorted(frames_dir.rglob("frame_*_endo.png")):
        match = FRAME_PATTERN.search(frame_path.name)
        if match is None:
            continue
        records.append(
            {
                "video_id": frame_path.parent.parent.name,
                "frame_id": int(match.group(1)),
                "relative_path": str(frame_path.relative_to(frames_dir)),
            }
        )
    return records


def build_manifest(
    records: list[dict[str, object]],
    annotations: dict[str, dict[int, dict]],
    splits: dict[str, list[str]],
) -> list[dict[str, object]]:
    lookup = split_lookup(splits)
    rows: list[dict[str, object]] = []
    for record in records:
        video_id = str(record["video_id"])
        if video_id not in lookup or video_id not in annotations:
            continue
        annotation = nearest_annotation(annotations[video_id], int(record["frame_id"]))
        if annotation is None:
            continue
        raw_phase = int(annotation["Phase_gt"])
        product_index = product_index_from_cholec80_index(raw_phase)
        row: dict[str, object] = {
            "video_id": video_id,
            "frame_id": int(record["frame_id"]),
            "split": lookup[video_id],
            "relative_path": record["relative_path"],
            "phase_index": product_index,
            "phase_id": f"P{product_index + 1}",
            "cholec80_phase_index": raw_phase,
        }
        tools = list(annotation.get("Tool_gt") or [])
        for position, name in enumerate(INSTRUMENTS):
            row[f"tool_{name.lower()}"] = int(tools[position]) if position < len(tools) else 0
        rows.append(row)
    rows.sort(key=lambda item: (str(item["split"]), str(item["video_id"]), int(item["frame_id"])))
    return rows


def write_manifest(rows: list[dict[str, object]], output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=MANIFEST_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the phase recognition manifest")
    parser.add_argument("--source", choices=("cholect50", "seg8k"), default="cholect50")
    parser.add_argument("--images", type=Path, required=True, help="Root directory of the frames")
    parser.add_argument("--records", type=Path, help="Record CSV produced by the downloader (cholect50)")
    parser.add_argument("--labels", type=Path, required=True, help="Directory with the CAMMA 1fps pickles")
    parser.add_argument("--output", type=Path, default=Path("ml/data/manifest.csv"))
    parser.add_argument("--split-file", type=Path, default=SPLIT_FILE)
    args = parser.parse_args()

    annotations = load_phase_annotations(args.labels)
    records = (
        cholect50_records(args.records)
        if args.source == "cholect50" and args.records
        else cholecseg8k_records(args.images)
    )
    available = sorted({str(record["video_id"]) for record in records} & set(annotations))
    splits = select_split_videos(available)
    rows = build_manifest(records, annotations, splits)
    write_manifest(rows, args.output)
    args.split_file.parent.mkdir(parents=True, exist_ok=True)
    args.split_file.write_text(json.dumps({"source": args.source, "splits": splits}, indent=2))

    per_split: dict[str, int] = {}
    per_phase: dict[str, int] = {}
    for row in rows:
        per_split[str(row["split"])] = per_split.get(str(row["split"]), 0) + 1
        per_phase[str(row["phase_id"])] = per_phase.get(str(row["phase_id"]), 0) + 1
    print(f"wrote {len(rows)} rows to {args.output}")
    print(f"per split: {per_split}")
    print(f"per phase: {dict(sorted(per_phase.items()))}")
    print(f"split file: {args.split_file}")


if __name__ == "__main__":
    main()
