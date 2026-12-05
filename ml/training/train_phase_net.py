"""Train the multi-task phase network on CholecSeg8k frames.

Pipeline
--------
1. Extract frozen ResNet-18 (ImageNet) features for every manifest frame,
   cached per video so the run can resume after an interruption.
2. Fit a multinomial logistic-regression phase head and one binary
   logistic-regression per instrument (the same two tasks as EndoNet).
3. Copy the fitted weights into a ``PhaseNet`` and save a self-contained
   checkpoint (trunk + heads) plus measured metrics for the test videos.

Training data is split by video, never by frame, so a frame of a test video is
never seen during fitting.

Usage::

    python -m ml.training.train_phase_net \
        --manifest ml/data/manifest_cholecseg8k.csv \
        --frames-root /data/CholecSeg8k \
        --output ml/checkpoints/phase_net_seg8k.pt
"""

from __future__ import annotations

import argparse
import csv
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from sklearn.linear_model import LogisticRegression
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

from app.core.phases import PHASE_IDS
from ml.evaluation.metrics import classification_metrics
from ml.models.phase_net import (
    IMAGENET_MEAN,
    IMAGENET_STD,
    INPUT_SIZE,
    NUM_INSTRUMENTS,
    PhaseNet,
)
from ml.models.temporal import (
    TemporalConfig,
    estimate_transition_matrix,
    remove_short_segments,
    smooth_probabilities,
)

TOOL_COLUMNS = (
    "tool_grasper",
    "tool_bipolar",
    "tool_hook",
    "tool_scissors",
    "tool_clipper",
    "tool_irrigator",
    "tool_specimenbag",
)


class FrameDataset(Dataset):
    def __init__(self, rows: list[dict], frames_root: Path) -> None:
        self.rows = rows
        self.frames_root = frames_root
        self.transform = transforms.Compose(
            [
                transforms.Resize(256),
                transforms.CenterCrop(INPUT_SIZE),
                transforms.ToTensor(),
                transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
            ]
        )

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, index: int) -> torch.Tensor:
        with Image.open(self.frames_root / self.rows[index]["relative_path"]) as image:
            return self.transform(image.convert("RGB"))


def read_manifest(path: Path) -> list[dict]:
    with path.open() as handle:
        return list(csv.DictReader(handle))


def load_or_extract_features(
    rows: list[dict], frames_root: Path, cache_dir: Path, device: str
) -> np.ndarray:
    """Return one feature row per manifest row, caching features per video."""

    cache_dir.mkdir(parents=True, exist_ok=True)
    videos = sorted({row["video_id"] for row in rows})
    trunk = None
    per_video: dict[str, np.ndarray] = {}
    for video in videos:
        cache_path = cache_dir / f"{video}.npy"
        if cache_path.exists():
            per_video[video] = np.load(cache_path)
            print(f"  {video}: cached {per_video[video].shape[0]} frames", flush=True)
            continue
        if trunk is None:
            trunk = PhaseNet(backbone="resnet18", pretrained=True).backbone.to(device).eval()
        video_rows = [row for row in rows if row["video_id"] == video]
        loader = DataLoader(FrameDataset(video_rows, frames_root), batch_size=32, num_workers=0)
        chunks: list[np.ndarray] = []
        with torch.inference_mode():
            for batch in loader:
                chunks.append(trunk(batch.to(device)).cpu().numpy())
        features = np.concatenate(chunks, axis=0)
        np.save(cache_path, features)
        per_video[video] = features
        print(f"  {video}: extracted {features.shape[0]} frames", flush=True)

    offsets = {video: 0 for video in videos}
    rows_out = []
    for row in rows:
        video = row["video_id"]
        rows_out.append(per_video[video][offsets[video]])
        offsets[video] += 1
    return np.stack(rows_out)


def main() -> None:
    parser = argparse.ArgumentParser(description="Train PhaseNet on CholecSeg8k")
    parser.add_argument("--manifest", type=Path, default=Path("ml/data/manifest_cholecseg8k.csv"))
    parser.add_argument("--frames-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("ml/checkpoints/phase_net_seg8k.pt"))
    parser.add_argument("--cache-dir", type=Path, default=Path("/tmp/cholec/features"))
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args()

    rows = read_manifest(args.manifest)
    splits = {
        name: [row for row in rows if row["split"] == name] for name in ("train", "val", "test")
    }
    print(f"rows: train={len(splits['train'])} val={len(splits['val'])} test={len(splits['test'])}")

    features = load_or_extract_features(rows, args.frames_root, args.cache_dir, args.device)
    print(f"feature matrix {features.shape}")

    row_position = {position: row for position, row in enumerate(rows)}
    split_positions = {
        name: np.array([p for p, row in row_position.items() if row["split"] == name], dtype=np.int64)
        for name in ("train", "val", "test")
    }
    y_phase = np.array([int(row["phase_index"]) for row in rows])
    y_tools = np.array([[int(row[column]) for column in TOOL_COLUMNS] for row in rows])

    train_pos, val_pos, test_pos = (
        split_positions["train"],
        split_positions["val"],
        split_positions["test"],
    )

    phase_model = LogisticRegression(max_iter=3000, C=1.0, class_weight="balanced")
    phase_model.fit(features[train_pos], y_phase[train_pos])
    print(f"phase head trained on {len(train_pos)} frames, classes={phase_model.classes_.tolist()}")

    tool_models = []
    for instrument_index in range(NUM_INSTRUMENTS):
        model = LogisticRegression(max_iter=1000, C=0.5, class_weight="balanced")
        model.fit(features[train_pos], y_tools[train_pos, instrument_index])
        tool_models.append(model)

    def phase_proba(positions: np.ndarray) -> np.ndarray:
        probabilities = np.zeros((len(positions), len(PHASE_IDS)))
        probabilities[:, phase_model.classes_] = phase_model.predict_proba(features[positions])
        return probabilities

    train_sequences = [
        [int(row["phase_index"]) for row in splits["train"] if row["video_id"] == video]
        for video in sorted({row["video_id"] for row in splits["train"]})
    ]
    transition = estimate_transition_matrix(train_sequences)

    def temporal_decode_per_video(positions: np.ndarray) -> np.ndarray:
        """Smooth each video independently: predictions never cross video boundaries."""

        decoded = np.zeros(len(positions), dtype=np.int64)
        videos = [str(row_position[p]["video_id"]) for p in positions]
        cursor = 0
        while cursor < len(positions):
            video = videos[cursor]
            end = cursor
            while end < len(positions) and videos[end] == video:
                end += 1
            block = positions[cursor:end]
            decoded[cursor:end] = smooth_probabilities(
                phase_proba(block), TemporalConfig(), transition
            ).argmax(axis=1)
            cursor = end
        return decoded

    def evaluate(positions: np.ndarray, label: str) -> dict:
        raw = phase_proba(positions).argmax(axis=1)
        raw_metrics = classification_metrics(y_phase[positions], raw)
        smoothed = temporal_decode_per_video(positions)
        smoothed_metrics = classification_metrics(y_phase[positions], smoothed)
        print(
            f"{label}: acc={raw_metrics['accuracy']:.4f} macroF1={raw_metrics['macro_f1']:.4f} "
            f"adjacent={raw_metrics['adjacent_accuracy']:.4f} | "
            f"temporal acc={smoothed_metrics['accuracy']:.4f} macroF1={smoothed_metrics['macro_f1']:.4f}",
            flush=True,
        )
        return {
            "frames": int(len(positions)),
            "videos": len({str(row_position[p]["video_id"]) for p in positions}),
            "raw": raw_metrics,
            "temporal_per_video": smoothed_metrics,
        }

    val_metrics = evaluate(val_pos, "val")
    test_metrics = evaluate(test_pos, "test")

    filtered = remove_short_segments(phase_proba(test_pos).argmax(axis=1).tolist(), 2)
    filtered_metrics = classification_metrics(y_phase[test_pos], np.array(filtered))
    print(f"test with short-segment filter: acc={filtered_metrics['accuracy']:.4f}")

    metadata = {
        "name": "phase_net_seg8k",
        "version": "1.0.0",
        "backbone": "resnet18",
        "dataset": "CholecSeg8k (17 Cholec80 videos) + CAMMA ch80_labels annotations",
        "training_status": "trained",
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sample_count": int(len(rows)),
        "train_frames": int(len(train_pos)),
        "trained_videos": len({row["video_id"] for row in splits["train"]}),
        "split": {
            "train_videos": sorted({row["video_id"] for row in splits["train"]}),
            "val_videos": sorted({row["video_id"] for row in splits["val"]}),
            "test_videos": sorted({row["video_id"] for row in splits["test"]}),
        },
        "metrics": {
            "val": val_metrics,
            "test": test_metrics,
            "test_segment_filtered": filtered_metrics,
        },
        "transition_matrix": transition.round(4).tolist(),
        "notes": (
            "EndoNet-inspired multi-task network (ResNet-18 trunk, phase + instrument heads) "
            "trained on a public subset of Cholec80 frames. Research use only, not clinical grade."
        ),
    }

    model = PhaseNet(backbone="resnet18", pretrained=True)
    with torch.no_grad():
        model.phase_head.weight.copy_(torch.tensor(phase_model.coef_, dtype=torch.float32))
        model.phase_head.bias.copy_(torch.tensor(phase_model.intercept_, dtype=torch.float32))
        weight = np.stack([m.coef_[0] for m in tool_models]).astype(np.float32)
        bias = np.array([m.intercept_[0] for m in tool_models], dtype=np.float32)
        model.tool_head.weight.copy_(torch.tensor(weight))
        model.tool_head.bias.copy_(torch.tensor(bias))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"state_dict": model.state_dict(), "metadata": metadata}, args.output)
    metrics_path = args.output.with_name("metrics.json")
    metrics_path.write_text(json.dumps(metadata, indent=2))
    size_mb = args.output.stat().st_size / (1024 * 1024)
    print(f"saved checkpoint {args.output} ({size_mb:.1f} MB) and {metrics_path}")


if __name__ == "__main__":
    main()
