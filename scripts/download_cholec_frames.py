"""Download a balanced frame subset of CholecT50 (derived from Cholec80 videos).

Cholec80 itself is a 75 GB archive; the CholecT50 release republishes the same
videos as 1 fps frames, which is exactly the rate the phase annotations use and
is small enough to train on. This script lists the frames from the public
HuggingFace mirror, samples ``--per-video`` frames evenly across every video and
downloads them in parallel.

The download is a development convenience: nothing here ships in the repository.
See ``docs/DATASET.md`` for licensing (CC-BY-NC-SA 4.0, research use only).

Example::

    python scripts/download_cholec_frames.py \
        --output-dir data/cholect50_frames \
        --records data/cholect50_records.csv \
        --per-video 140
"""

from __future__ import annotations

import argparse
import csv
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REPO = "https://huggingface.co/datasets/Voxel51/cholect50/resolve/main"
SAMPLES_URL = f"{REPO}/samples.json"


def list_samples(destination: Path) -> list[dict[str, str]]:
    """Stream the dataset index and return ``{video_id, frame_number, filepath}`` rows."""

    import re

    pattern = re.compile(
        rb'"filepath": "([^"]+)",.{0,400}?"video_id": "([^"]+)", "frame_number": (\d+)', re.S
    )
    rows: list[dict[str, str]] = []
    if destination.exists():
        with destination.open() as handle:
            return list(csv.DictReader(handle))
    destination.parent.mkdir(parents=True, exist_ok=True)
    buffer = b""
    with urllib.request.urlopen(SAMPLES_URL, timeout=300) as response, destination.open(
        "w", newline=""
    ) as handle:
        writer = csv.writer(handle)
        writer.writerow(["filepath", "video_id", "frame_number"])
        while chunk := response.read(8 << 20):
            buffer += chunk
            consumed = 0
            for match in pattern.finditer(buffer):
                writer.writerow([match.group(1).decode(), match.group(2).decode(), int(match.group(3))])
                rows.append(
                    {
                        "filepath": match.group(1).decode(),
                        "video_id": match.group(2).decode(),
                        "frame_number": match.group(3).decode(),
                    }
                )
                consumed = match.end()
            buffer = buffer[consumed:]
    return rows


def select_frames(rows: list[dict[str, str]], per_video: int) -> list[dict[str, str]]:
    grouped: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        grouped[row["video_id"]].append(row)
    selected: list[dict[str, str]] = []
    for video in sorted(grouped):
        frames = sorted(grouped[video], key=lambda item: int(item["frame_number"]))
        step = max(1, len(frames) // per_video)
        selected.extend(frames[::step][:per_video])
    return selected


def download(row: dict[str, str], output_dir: Path) -> str:
    video = row["video_id"]
    frame = int(row["frame_number"])
    target = output_dir / video / f"{frame:06d}.png"
    if target.exists() and target.stat().st_size > 0:
        return str(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    url = f"{REPO}/{row['filepath'].lstrip('./')}"
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=120) as response, target.open("wb") as handle:
                handle.write(response.read())
            return str(target)
        except (urllib.error.URLError, TimeoutError) as exc:
            target.unlink(missing_ok=True)
            if attempt == 2:
                print(f"failed {url}: {exc}", file=sys.stderr)
            else:
                # The HuggingFace mirror answers 429 when hit with too many
                # parallel requests; back off and retry instead of failing.
                time.sleep(2.0 * (attempt + 1))
    return ""


def main() -> None:
    parser = argparse.ArgumentParser(description="Download a CholecT50 frame subset")
    parser.add_argument("--output-dir", type=Path, default=Path("data/cholect50_frames"))
    parser.add_argument("--records", type=Path, default=Path("data/cholect50_records.csv"))
    parser.add_argument("--index-cache", type=Path, default=Path("/tmp/cholect50_samples.csv"))
    parser.add_argument("--per-video", type=int, default=140)
    parser.add_argument("--workers", type=int, default=12)
    args = parser.parse_args()

    rows = list_samples(args.index_cache)
    selected = select_frames(rows, args.per_video)
    print(f"{len(rows)} frames indexed, {len(selected)} selected from {len({r['video_id'] for r in rows})} videos")

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        results = list(pool.map(lambda row: download(row, args.output_dir), selected))
    downloaded = [path for path in results if path]
    print(f"downloaded {len(downloaded)}/{len(selected)} frames into {args.output_dir}")

    args.records.parent.mkdir(parents=True, exist_ok=True)
    with args.records.open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["video_id", "frame_id", "relative_path"])
        for row, path in zip(selected, results):
            if not path:
                continue
            video_number = int(row["video_id"].removeprefix("VID"))
            writer.writerow(
                [
                    f"video{video_number:02d}",
                    int(row["frame_number"]) * 25,  # 1 fps index -> 25 fps frame id
                    f"{row['video_id']}/{int(row['frame_number']):06d}.png",
                ]
            )
    print(f"records written to {args.records}")


if __name__ == "__main__":
    main()
