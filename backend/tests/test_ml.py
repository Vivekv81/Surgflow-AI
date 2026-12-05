"""ML tests: phase mapping, checkpoint loading, inference output and metrics."""

from __future__ import annotations

import numpy as np
import pytest
import torch

from app.core.phases import (
    CHOLEC80_INDEX_TO_PHASE_ID,
    PHASES,
    phase_from_cholec80_index,
    product_index_from_cholec80_index,
)
from app.inference.engine import PhaseInferenceEngine
from ml.evaluation.metrics import classification_metrics, confusion_matrix
from ml.models.phase_net import NUM_INSTRUMENTS, NUM_PHASES, PhaseNet
from ml.models.temporal import (
    TemporalConfig,
    estimate_transition_matrix,
    default_transition_matrix,
    smooth_probabilities,
    viterbi_decode,
)


def test_phase_mapping_is_consistent() -> None:
    assert [phase.id for phase in PHASES] == ["P1", "P2", "P3", "P4", "P5", "P6", "P7"]
    assert [phase.index for phase in PHASES] == list(range(7))
    assert PHASES[4].name == "Gallbladder Packaging"
    assert PHASES[6].name == "Gallbladder Retraction"

    # Cholec80 stores retraction at index 4 and packaging at index 6.
    assert CHOLEC80_INDEX_TO_PHASE_ID[4] == "P7"
    assert CHOLEC80_INDEX_TO_PHASE_ID[6] == "P5"
    assert phase_from_cholec80_index(4).name == "Gallbladder Retraction"
    assert product_index_from_cholec80_index(5) == 5  # Cleaning and Coagulation

    with pytest.raises(ValueError):
        phase_from_cholec80_index(9)


def test_phase_net_output_shapes() -> None:
    model = PhaseNet(pretrained=False).eval()
    with torch.no_grad():
        output = model(torch.zeros(2, 3, 224, 224))
    assert output["phase_logits"].shape == (2, NUM_PHASES)
    assert output["tool_logits"].shape == (2, NUM_INSTRUMENTS)
    probabilities, tools = PhaseNet(pretrained=False).eval().predict(torch.zeros(1, 3, 224, 224))
    assert torch.allclose(probabilities.sum(dim=-1), torch.ones(1), atol=1e-5)
    assert (tools >= 0).all() and (tools <= 1).all()


def test_inference_engine_on_real_checkpoint() -> None:
    from app.core.config import get_settings

    engine = PhaseInferenceEngine(get_settings().model_checkpoint, device="cpu", batch_size=2)
    if not engine.available:
        pytest.skip("no trained checkpoint present")

    frames = [np.random.randint(0, 255, (240, 320, 3), dtype=np.uint8) for _ in range(3)]
    probabilities, tools = engine.predict(frames)
    assert probabilities.shape == (3, NUM_PHASES)
    assert tools.shape == (3, NUM_INSTRUMENTS)
    assert np.allclose(probabilities.sum(axis=1), 1.0, atol=1e-4)
    assert probabilities.min() >= 0.0 and probabilities.max() <= 1.0
    metadata = engine.metadata
    assert metadata["training_status"] == "trained"
    assert "test" in metadata["metrics"]


def test_transition_matrix_and_viterbi() -> None:
    matrix = estimate_transition_matrix([[0, 0, 0, 1], [0, 0, 0, 1]], num_classes=2)
    assert np.allclose(matrix.sum(axis=1), 1.0)
    assert matrix[0, 0] > matrix[0, 1]

    uniform = default_transition_matrix(7)
    assert uniform.shape == (7, 7)

    probabilities = np.array([[0.4, 0.35, 0.25], [0.2, 0.6, 0.2], [0.1, 0.2, 0.7]])
    path = viterbi_decode(probabilities, np.eye(3) * 0.9 + 0.05, transition_penalty=0.1)
    assert path[0] in {0, 1}
    smoothed = smooth_probabilities(probabilities, TemporalConfig(smoothing_window=1), np.eye(3) * 0.9 + 0.05)
    assert smoothed.shape == probabilities.shape


def test_classification_metrics() -> None:
    y_true = np.array([0, 0, 1, 1, 2, 3, 4, 5, 6, 6])
    y_pred = np.array([0, 1, 1, 1, 2, 3, 4, 5, 5, 6])
    metrics = classification_metrics(y_true, y_pred)

    assert 0.0 <= metrics["accuracy"] <= 1.0
    assert 0.0 <= metrics["macro_f1"] <= 1.0
    assert metrics["support"] == 10
    assert set(metrics["per_phase"]) == {"P1", "P2", "P3", "P4", "P5", "P6", "P7"}
    assert metrics["per_phase"]["P1"]["precision"] == pytest.approx(1.0)
    assert metrics["per_phase"]["P1"]["recall"] == pytest.approx(0.5)
    assert metrics["per_phase"]["P2"]["f1"] == pytest.approx(0.8)
    assert metrics["adjacent_accuracy"] == pytest.approx(1.0)

    matrix = confusion_matrix(y_true, y_pred)
    assert matrix.shape == (7, 7)
    assert matrix.sum() == 10
    assert metrics["confusion_matrix"] == matrix.tolist()


def test_metrics_handle_empty_input() -> None:
    metrics = classification_metrics(np.array([]), np.array([]))
    assert metrics["accuracy"] == 0.0
    assert metrics["support"] == 0
