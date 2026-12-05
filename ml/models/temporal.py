"""Temporal modelling for frame-level phase probabilities.

EndoNet's temporal stage is an SVM followed by a Hierarchical HMM. This project
uses a lighter, fully transparent pair of stages that play the same role:

* a first-order transition matrix estimated from the training videos, used by a
  Viterbi decoder that turns noisy per-frame probabilities into a monotone-ish
  phase sequence (this is the HMM part);
* a segment aggregator that merges consecutive frames into phase segments and
  drops segments shorter than ``min_segment_frames`` (this is the smoothing
  that replaces the hierarchical part).

Both stages are deterministic, configurable and cheap, which keeps inference
explainable and testable.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.core.phases import PHASES


@dataclass(frozen=True)
class TemporalConfig:
    """Configuration of the temporal post-processing chain."""

    smoothing_window: int = 5
    min_segment_frames: int = 2
    use_viterbi: bool = True
    transition_penalty: float = 0.35
    self_transition_prior: float = 0.92


def default_transition_matrix(num_classes: int = len(PHASES)) -> np.ndarray:
    """A weakly informative transition matrix: sticky diagonal, near-uniform off-diagonal."""

    num_classes = max(num_classes, 2)
    off = (1.0 - 0.92) / (num_classes - 1)
    matrix = np.full((num_classes, num_classes), off)
    np.fill_diagonal(matrix, 0.92)
    return matrix


def estimate_transition_matrix(
    label_sequences: list[list[int]], num_classes: int = len(PHASES), smoothing: float = 1.0
) -> np.ndarray:
    """Estimate a row-normalised transition matrix from ground-truth label sequences."""

    counts = np.full((num_classes, num_classes), smoothing, dtype=np.float64)
    for sequence in label_sequences:
        for prev, cur in zip(sequence, sequence[1:]):
            counts[int(prev), int(cur)] += 1.0
    return counts / counts.sum(axis=1, keepdims=True)


def moving_average(probabilities: np.ndarray, window: int) -> np.ndarray:
    """Centred moving average over the time axis (edge-padded)."""

    if window <= 1 or probabilities.shape[0] <= 2:
        return probabilities.astype(np.float64)
    window = min(window, probabilities.shape[0])
    pad = window // 2
    padded = np.pad(probabilities, ((pad, pad), (0, 0)), mode="edge")
    kernel = np.ones(window) / window
    smoothed = np.stack(
        [np.convolve(padded[:, c], kernel, mode="valid") for c in range(probabilities.shape[1])],
        axis=1,
    )
    return smoothed[: probabilities.shape[0]]


def viterbi_decode(
    probabilities: np.ndarray,
    transition_matrix: np.ndarray,
    transition_penalty: float = 0.35,
) -> np.ndarray:
    """Decode the most likely phase sequence given frame probabilities."""

    log_prob = np.log(np.clip(probabilities, 1e-9, 1.0))
    log_trans = np.log(np.clip(transition_matrix, 1e-9, 1.0)) * (1.0 - transition_penalty)
    frames, states = log_prob.shape
    score = log_prob[0].copy()
    backpointers = np.zeros((frames, states), dtype=np.int32)
    for t in range(1, frames):
        candidates = score[:, None] + log_trans
        backpointers[t] = np.argmax(candidates, axis=0)
        score = candidates[backpointers[t], np.arange(states)] + log_prob[t]
    path = np.zeros(frames, dtype=np.int32)
    path[-1] = int(np.argmax(score))
    for t in range(frames - 1, 0, -1):
        path[t - 1] = backpointers[t, path[t]]
    return path


def smooth_probabilities(
    probabilities: np.ndarray, config: TemporalConfig, transition_matrix: np.ndarray | None = None
) -> np.ndarray:
    """Apply moving average + Viterbi decoding and return one-hot smoothed probabilities."""

    averaged = moving_average(np.asarray(probabilities, dtype=np.float64), config.smoothing_window)
    if not config.use_viterbi:
        return averaged
    matrix = default_transition_matrix(averaged.shape[1]) if transition_matrix is None else transition_matrix
    path = viterbi_decode(averaged, matrix, config.transition_penalty)
    one_hot = np.zeros_like(averaged)
    one_hot[np.arange(len(path)), path] = 1.0
    return one_hot


def remove_short_segments(labels: list[int], min_length: int) -> list[int]:
    """Relabel segments shorter than ``min_length`` to their previous neighbour."""

    if min_length <= 1 or not labels:
        return list(labels)
    result = list(labels)
    start = 0
    for idx in range(1, len(result) + 1):
        if idx == len(result) or result[idx] != result[start]:
            length = idx - start
            if length < min_length and start > 0:
                for k in range(start, idx):
                    result[k] = result[start - 1]
            start = idx
    return result
