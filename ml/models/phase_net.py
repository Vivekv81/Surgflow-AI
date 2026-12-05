"""Multi-task phase recognition network used by the inference service.

Design note
-----------
EndoNet (Twinanda et al., "EndoNet: A Deep Architecture for Recognition Tasks on
Laparoscopic Videos", IEEE TMI 2017) is an AlexNet-based CNN trained on 25 fps
Cholec80 frames. It carries two task heads on a shared visual trunk (phase
recognition + instrument presence) and is followed by an SVM / HHMM temporal
stage. Its pretrained weights are not distributed and the Cholec80 video release
is a 75 GB archive behind a registration form, so this project re-implements the
same *multi-task* idea on a ResNet-18 trunk and trains it on frames that are
publicly downloadable (CholecSeg8k, 17 Cholec80 videos).

See ``ml/models/endonet.py`` for a faithful AlexNet-based EndoNet definition that
can be trained once the full Cholec80 release is available, and ``docs/ML.md``
for the exact differences between the two architectures.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import torch
import torch.nn as nn
from torchvision import models

from app.core.phases import INSTRUMENTS, PHASES

NUM_PHASES = len(PHASES)
NUM_INSTRUMENTS = len(INSTRUMENTS)

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)
INPUT_SIZE = 224


class PhaseNet(nn.Module):
    """ResNet-18 trunk with a phase head and an instrument-presence head."""

    def __init__(self, backbone: str = "resnet18", pretrained: bool = False) -> None:
        super().__init__()
        if backbone != "resnet18":
            raise ValueError(f"Unsupported backbone: {backbone}")
        weights = models.ResNet18_Weights.IMAGENET1K_V1 if pretrained else None
        trunk = models.resnet18(weights=weights)
        feature_dim = trunk.fc.in_features
        trunk.fc = nn.Identity()
        self.backbone = trunk
        self.feature_dim = feature_dim
        self.phase_head = nn.Linear(feature_dim, NUM_PHASES)
        self.tool_head = nn.Linear(feature_dim, NUM_INSTRUMENTS)

    def forward(self, images: torch.Tensor) -> dict[str, torch.Tensor]:
        features = self.backbone(images)
        return {
            "features": features,
            "phase_logits": self.phase_head(features),
            "tool_logits": self.tool_head(features),
        }

    @torch.inference_mode()
    def predict(self, images: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        """Return ``(phase_probabilities, instrument_probabilities)``."""

        out = self.forward(images)
        return (
            torch.softmax(out["phase_logits"], dim=-1),
            torch.sigmoid(out["tool_logits"]),
        )


@dataclass
class CheckpointMetadata:
    """Everything the API reports about a loaded checkpoint."""

    name: str
    version: str
    backbone: str
    dataset: str
    training_status: str
    created_at: str
    sample_count: int = 0
    trained_videos: int = 0
    metrics: dict[str, Any] = field(default_factory=dict)
    notes: str = ""


def load_checkpoint(path: str, device: str = "cpu") -> tuple[PhaseNet, dict[str, Any]]:
    """Load a PhaseNet checkpoint saved by ``ml.training.train_phase_net``."""

    checkpoint = torch.load(path, map_location=device, weights_only=False)
    model = PhaseNet(backbone=checkpoint.get("backbone", "resnet18"))
    model.load_state_dict(checkpoint["state_dict"])
    model.to(device)
    model.eval()
    return model, checkpoint.get("metadata", {})
