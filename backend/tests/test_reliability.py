import pytest

from app.core.errors import ValidationError
from app.reports.export import build_csv
from app.services.reliability import compute_reliability, parse_ground_truth, verify_against_truth


def _frame(index, t, decided, raw, confidence):
    probabilities = {f"P{i}": 0.02 for i in range(1, 8)}
    probabilities[raw] = 0.9
    return {
        "index": index,
        "timestamp_s": t,
        "phase_id": decided,
        "phase_name": decided,
        "confidence": confidence,
        "probabilities": probabilities,
    }


RESULTS = {
    "analysis_id": "a",
    "model": {"reported_metrics": {"test_temporal_accuracy": 0.8}},
    "frames": [
        _frame(0, 0.0, "P1", "P1", 0.8),
        _frame(1, 1.0, "P1", "P1", 0.8),
        _frame(2, 2.0, "P2", "P3", 0.4),
        _frame(3, 3.0, "P2", "P2", 0.8),
    ],
}


def test_reliability_is_computed_from_confidence_and_agreement():
    reliability = compute_reliability(RESULTS)
    assert reliability["estimated_correctness"] == pytest.approx(0.7)
    assert reliability["agreement"] == pytest.approx(0.75)
    assert reliability["benchmark_accuracy"] == 0.8
    assert reliability["level"] == "medium"


def test_verification_measures_real_accuracy():
    truth = parse_ground_truth("phase_id,start_s,end_s\nP1,0,2\nP2,2,4\n")
    verification = verify_against_truth(RESULTS, truth)
    assert verification["accuracy"] == 1.0
    assert verification["frame_accuracy"] == 0.75
    assert verification["per_phase"]["P2"]["recall"] == 1.0


def test_wrong_ground_truth_lowers_accuracy():
    verification = verify_against_truth(RESULTS, parse_ground_truth("P1,0,4"))
    assert verification["accuracy"] == 0.5
    assert verification["adjacent_accuracy"] == 1.0


def test_invalid_ground_truth_is_rejected():
    with pytest.raises(ValidationError):
        parse_ground_truth("hello world")
    with pytest.raises(ValidationError):
        verify_against_truth(RESULTS, parse_ground_truth("P1,100,200"))


def test_csv_contains_correctness_columns():
    results = {**RESULTS, "reliability": compute_reliability(RESULTS)}
    header, first = build_csv(results).splitlines()[:2]
    assert "video_estimated_correctness_pct" in header
    assert first.split(",")[-2] == "70.0"
