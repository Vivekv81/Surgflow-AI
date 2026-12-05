"""Frame preprocessing: identical geometry and normalisation as training."""

from __future__ import annotations

import cv2
import numpy as np
import torch

from ml.models.phase_net import IMAGENET_MEAN, IMAGENET_STD, INPUT_SIZE


def bgr_to_rgb_tensor(image: np.ndarray) -> np.ndarray:
    """Convert an OpenCV BGR frame to a resized, centre-cropped RGB float array."""

    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    height, width = rgb.shape[:2]
    scale = 256 / min(height, width)
    resized = cv2.resize(rgb, (int(round(width * scale)), int(round(height * scale))), interpolation=cv2.INTER_AREA)
    new_height, new_width = resized.shape[:2]
    top = max((new_height - INPUT_SIZE) // 2, 0)
    left = max((new_width - INPUT_SIZE) // 2, 0)
    cropped = resized[top : top + INPUT_SIZE, left : left + INPUT_SIZE]
    return cropped


def frames_to_batch(images: list[np.ndarray]) -> torch.Tensor:
    """Stack frames into a normalised ``(N, 3, 224, 224)`` tensor."""

    batch = np.empty((len(images), INPUT_SIZE, INPUT_SIZE, 3), dtype=np.float32)
    for position, image in enumerate(images):
        batch[position] = bgr_to_rgb_tensor(image)
    batch /= 255.0
    batch = (batch - np.array(IMAGENET_MEAN, dtype=np.float32)) / np.array(IMAGENET_STD, dtype=np.float32)
    return torch.from_numpy(batch.transpose(0, 3, 1, 2)).contiguous()


def batches(images: list[np.ndarray], batch_size: int) -> list[torch.Tensor]:
    return [
        frames_to_batch(images[start : start + batch_size])
        for start in range(0, len(images), batch_size)
    ]
