"""Report generation: CSV and PDF built from the stored analysis results."""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.phases import PHASES

DISCLAIMER = (
    "Research and educational output. Not a medical device, not clinically validated and not "
    "intended for diagnosis or intra-operative decision making. Model-derived predictions may be "
    "wrong; always defer to a qualified surgical team."
)


def _pct(value: float | None) -> str:
    return "" if value is None else f"{value * 100:.1f}"


def build_csv(results: dict) -> str:
    """Frame-level CSV: one row per analysed frame with all seven probabilities."""

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        ["frame_index", "timestamp_s", "phase_id", "phase_name", "confidence"]
        + [f"probability_{phase.id}" for phase in PHASES]
        + [
            "raw_top_phase",
            "ground_truth_phase",
            "correct",
            "video_estimated_correctness_pct",
            "video_verified_accuracy_pct",
        ]
    )
    reliability = results.get("reliability") or {}
    verification = results.get("verification") or {}
    estimated = _pct(reliability.get("estimated_correctness"))
    verified = _pct(verification.get("accuracy"))
    truth = verification.get("segments") or []
    for frame in results["frames"]:
        probabilities = frame["probabilities"]
        raw_top = max(probabilities, key=probabilities.get) if probabilities else ""
        truth_phase = next(
            (s["phase_id"] for s in truth if s["start_s"] <= frame["timestamp_s"] < s["end_s"]), ""
        )
        writer.writerow(
            [
                frame["index"],
                frame["timestamp_s"],
                frame["phase_id"],
                frame["phase_name"],
                frame["confidence"],
                *[probabilities.get(phase.id, 0.0) for phase in PHASES],
                raw_top,
                truth_phase,
                ("yes" if truth_phase == frame["phase_id"] else "no") if truth_phase else "",
                estimated,
                verified,
            ]
        )
    return buffer.getvalue()


def _correctness_rows(results: dict) -> list[list[str]]:
    reliability = results.get("reliability") or {}
    verification = results.get("verification")
    rows: list[list[str]] = []
    if reliability.get("estimated_correctness") is not None:
        rows.append(["Estimated correctness", f"{reliability['estimated_correctness'] * 100:.1f} % (model-estimated, not verified)"])
        rows.append(["Raw/smoothed agreement", f"{reliability['agreement'] * 100:.1f} %"])
        rows.append(["Reliability level", str(reliability["level"]).capitalize()])
        if reliability.get("benchmark_accuracy") is not None:
            rows.append(["Benchmark accuracy (held-out test videos)", f"{reliability['benchmark_accuracy'] * 100:.1f} %"])
    if verification:
        rows.append(["Verified accuracy (ground truth)", f"{verification['accuracy'] * 100:.1f} % over {verification['frames_compared']} frames"])
    return rows


def build_pdf(results: dict) -> bytes:
    """One-page PDF summary: metadata, workflow table and disclaimer."""

    buffer = io.BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"Surgflow AI report {results['analysis_id']}",
    )
    styles = getSampleStyleSheet()
    heading = styles["Heading1"]
    heading.fontSize = 18
    body = styles["BodyText"]
    small = styles["BodyText"]
    small.fontSize = 8

    story = [
        Paragraph("Surgflow AI", heading),
        Paragraph("Laparoscopic cholecystectomy workflow analysis", body),
        Spacer(1, 6 * mm),
    ]

    summary = results["summary"]
    video = results["video"]
    model = results["model"]
    meta_rows = [
        ["Analysis ID", results["analysis_id"]],
        ["Created", results["created_at"]],
        ["Video", f"{results.get('video_filename', '')}".strip() or results["video_id"]],
        ["Duration", f"{summary['duration_s']:.1f} s"],
        ["Resolution / FPS", f"{video.get('width')}x{video.get('height')} @ {video.get('fps')} fps"],
        ["Frames analysed", str(summary["frames_analyzed"])],
        ["Phases detected", str(summary["phases_detected"])],
        ["Phase transitions", str(summary["transitions"])],
        ["Mean confidence", f"{summary['mean_confidence'] * 100:.1f} %"],
        *_correctness_rows(results),
        ["Dominant phase", summary["dominant_phase_name"]],
        ["Model", f"{model['name']} v{model['version']} ({model['backbone']})"],
        ["Trained on", model["dataset"]],
    ]
    meta_table = Table(meta_rows, colWidths=[45 * mm, 120 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#555555")),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#dddddd")),
            ]
        )
    )
    story.extend([meta_table, Spacer(1, 6 * mm), Paragraph("Surgical workflow", styles["Heading2"])])

    phase_rows = [["Phase", "Start (s)", "End (s)", "Duration (s)", "Frames", "Mean confidence"]]
    for segment in results["phases"]:
        phase_rows.append(
            [
                f"{segment['phase_id']} {segment['phase_name']}",
                f"{segment['start_s']:.1f}",
                f"{segment['end_s']:.1f}",
                f"{segment['duration_s']:.1f}",
                str(segment["frame_count"]),
                f"{segment['mean_confidence'] * 100:.1f} %",
            ]
        )
    phase_table = Table(phase_rows, colWidths=[52 * mm, 22 * mm, 22 * mm, 26 * mm, 18 * mm, 30 * mm])
    phase_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#cccccc")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f6f6f6")]),
            ]
        )
    )
    story.append(phase_table)

    if results["transitions"]:
        story.extend([Spacer(1, 5 * mm), Paragraph("Phase transitions", styles["Heading2"])])
        transition_rows = [["At (s)", "From", "To"]]
        for transition in results["transitions"]:
            transition_rows.append(
                [f"{transition['at_s']:.1f}", transition["from_phase_name"], transition["to_phase_name"]]
            )
        transition_table = Table(transition_rows, colWidths=[30 * mm, 70 * mm, 70 * mm])
        transition_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#cccccc")),
                ]
            )
        )
        story.append(transition_table)

    story.extend(
        [
            Spacer(1, 8 * mm),
            Paragraph(
                f"Generated {datetime.now(timezone.utc).isoformat(timespec='seconds')} UTC", small
            ),
            Spacer(1, 2 * mm),
            Paragraph(DISCLAIMER, small),
        ]
    )
    document.build(story)
    return buffer.getvalue()
