"""Faithful EndoNet architecture (Twinanda et al., IEEE TMI 2017).

EndoNet is an AlexNet-style network fine-tuned from ImageNet with a shared
convolutional trunk and two fully connected task branches:

    conv1-5 -> fc6 -> fc7 -> concat(fc7, fc6) -> {fc_phase(7), fc_tool(7)}

The paper reports two heads of 7 units each (7 cholecystectomy phases, 7
instruments) and trains the network jointly on both tasks. The original
implementation is Caffe; this is a PyTorch transcription of the architecture.

Training it requires the 25 fps Cholec80 video release (75 GB, registration) or
CholecT50 frames; those are not available in this environment, so the shipped
inference checkpoint is produced from ``ml/models/phase_net.py`` instead.
"""

from __future__ import annotations

import torch
import torch.nn as nn

from app.core.phases import INSTRUMENTS, PHASES

NUM_PHASES = len(PHASES)
NUM_INSTRUMENTS = len(INSTRUMENTS)


class EndoNet(nn.Module):
    """AlexNet-based multi-task EndoNet as described in the paper (Section III)."""

    def __init__(self, num_phases: int = NUM_PHASES, num_instruments: int = NUM_INSTRUMENTS) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 96, kernel_size=11, stride=4, padding=2),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=3, stride=2),
            nn.Conv2d(96, 256, kernel_size=5, padding=2),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=3, stride=2),
            nn.Conv2d(256, 384, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(384, 384, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(384, 256, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=3, stride=2),
        )
        self.avgpool = nn.AdaptiveAvgPool2d((6, 6))
        self.fc6 = nn.Sequential(
            nn.Dropout(0.5),
            nn.Linear(256 * 6 * 6, 4096),
            nn.ReLU(inplace=True),
        )
        self.fc7 = nn.Sequential(
            nn.Dropout(0.5),
            nn.Linear(4096, 4096),
            nn.ReLU(inplace=True),
        )
        # EndoNet concatenates fc7 with fc6 before the two task heads.
        self.fc_phase = nn.Linear(4096 + 4096, num_phases)
        self.fc_tool = nn.Linear(4096 + 4096, num_instruments)

    def forward(self, images: torch.Tensor) -> dict[str, torch.Tensor]:
        x = self.avgpool(self.features(images))
        x = torch.flatten(x, 1)
        fc6 = self.fc6(x)
        fc7 = self.fc7(fc6)
        shared = torch.cat([fc6, fc7], dim=1)
        return {
            "phase_logits": self.fc_phase(shared),
            "tool_logits": self.fc_tool(shared),
        }
