"""Phase recognition metrics used by training, evaluation and the API.

Frame-level accuracy, per-phase precision / recall / F1, macro and weighted
averages, the confusion matrix and Chirurgical / EndoNet-style derived measures
(adjacency-error rate and Jaccard-based segment overlap).
"""

from __future__ import annotations

import numpy as np

from app.core.phases import PHASE_IDS


def confusion_matrix(y_true: np.ndarray, y_pred: np.ndarray) -> np.ndarray:
    size = len(PHASE_IDS)
    matrix = np.zeros((size, size), dtype=np.int64)
    for truth, prediction in zip(np.asarray(y_true), np.asarray(y_pred)):
        matrix[int(truth), int(prediction)] += 1
    return matrix


def classification_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    """Return accuracy plus per-phase precision, recall and F1 (zero-safe)."""

    y_true = np.asarray(y_true, dtype=np.int64)
    y_pred = np.asarray(y_pred, dtype=np.int64)
    matrix = confusion_matrix(y_true, y_pred)
    total = int(matrix.sum())
    accuracy = float(np.trace(matrix) / total) if total else 0.0

    per_phase: dict[str, dict[str, float]] = {}
    precisions, recalls, f1s, supports = [], [], [], []
    for index, phase_id in enumerate(PHASE_IDS):
        tp = float(matrix[index, index])
        fp = float(matrix[:, index].sum() - tp)
        fn = float(matrix[index, :].sum() - tp)
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        support = int(matrix[index, :].sum())
        per_phase[phase_id] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": support,
        }
        if support:
            precisions.append(precision)
            recalls.append(recall)
            f1s.append(f1)
            supports.append(support)

    weights = np.asarray(supports, dtype=float)
    weights = weights / weights.sum() if weights.sum() else weights
    return {
        "accuracy": round(accuracy, 4),
        "macro_precision": round(float(np.mean(precisions)) if precisions else 0.0, 4),
        "macro_recall": round(float(np.mean(recalls)) if recalls else 0.0, 4),
        "macro_f1": round(float(np.mean(f1s)) if f1s else 0.0, 4),
        "weighted_f1": round(float(np.dot(f1s, weights)) if len(f1s) else 0.0, 4),
        "adjacent_accuracy": round(adjacent_accuracy(y_true, y_pred), 4),
        "support": total,
        "per_phase": per_phase,
        "confusion_matrix": matrix.tolist(),
    }


def adjacent_accuracy(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Accuracy when a prediction one phase away from the truth also counts as correct."""

    y_true = np.asarray(y_true, dtype=np.int64)
    y_pred = np.asarray(y_pred, dtype=np.int64)
    if y_true.size == 0:
        return 0.0
    return float(np.mean(np.abs(y_true - y_pred) <= 1))


def phase_segments(labels: list[int]) -> list[tuple[int, int, int]]:
    """Return ``(phase_index, start, end_exclusive)`` segments for a label sequence."""

    segments: list[tuple[int, int, int]] = []
    start = 0
    for index in range(1, len(labels) + 1):
        if index == len(labels) or labels[index] != labels[start]:
            segments.append((int(labels[start]), start, index))
            start = index
    return segments
