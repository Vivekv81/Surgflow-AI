"""Inference engine: loads the trained checkpoint once and scores frames in batches."""

from __future__ import annotations

import threading
from pathlib import Path

import numpy as np
import torch

from app.core.errors import ModelUnavailableError
from app.core.logging import get_logger
from app.preprocessing.transforms import frames_to_batch
from ml.models.phase_net import PhaseNet
from ml.models.temporal import default_transition_matrix

logger = get_logger(__name__)


class PhaseInferenceEngine:
    """Thread-safe wrapper around the trained multi-task phase network."""

    def __init__(self, checkpoint_path: Path, device: str = "cpu", batch_size: int = 16) -> None:
        self.checkpoint_path = Path(checkpoint_path)
        self.device = device
        self.batch_size = batch_size
        self._model: PhaseNet | None = None
        self._metadata: dict = {}
        self._lock = threading.Lock()
        self._load_error: str | None = None

    @property
    def available(self) -> bool:
        if self._model is not None:
            return True
        return self.checkpoint_path.exists()

    @property
    def metadata(self) -> dict:
        self._ensure_loaded()
        return self._metadata

    @property
    def load_error(self) -> str | None:
        return self._load_error

    @property
    def transition_matrix(self) -> np.ndarray:
        matrix = self._metadata.get("transition_matrix")
        if matrix:
            return np.asarray(matrix, dtype=np.float64)
        return default_transition_matrix()

    def _ensure_loaded(self) -> None:
        if self._model is not None:
            return
        with self._lock:
            if self._model is not None:
                return
            if not self.checkpoint_path.exists():
                self._load_error = f"Checkpoint not found at {self.checkpoint_path}"
                raise ModelUnavailableError(
                    "No trained checkpoint is installed. Train one with "
                    "`python -m ml.training.train_phase_net` or point MODEL_CHECKPOINT at a checkpoint."
                )
            try:
                checkpoint = torch.load(self.checkpoint_path, map_location=self.device, weights_only=False)
                model = PhaseNet(backbone=checkpoint.get("backbone", "resnet18"))
                model.load_state_dict(checkpoint["state_dict"])
                model.to(self.device).eval()
                self._model = model
                self._metadata = checkpoint.get("metadata", {})
                logger.info(
                    "model_loaded checkpoint=%s backbone=%s", self.checkpoint_path.name, checkpoint.get("backbone")
                )
            except Exception as exc:  # pragma: no cover - corrupt checkpoint path
                self._load_error = str(exc)
                logger.exception("model_load_failed")
                raise ModelUnavailableError(f"The checkpoint could not be loaded: {exc}") from exc

    @torch.inference_mode()
    def predict(self, images: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray]:
        """Return ``(phase_probabilities, instrument_presence)`` for a list of BGR frames."""

        self._ensure_loaded()
        assert self._model is not None
        phase_chunks: list[np.ndarray] = []
        tool_chunks: list[np.ndarray] = []
        for start in range(0, len(images), self.batch_size):
            batch = frames_to_batch(images[start : start + self.batch_size]).to(self.device)
            phase_probabilities, tool_probabilities = self._model.predict(batch)
            phase_chunks.append(phase_probabilities.cpu().numpy())
            tool_chunks.append(tool_probabilities.cpu().numpy())
        return np.concatenate(phase_chunks, axis=0), np.concatenate(tool_chunks, axis=0)
