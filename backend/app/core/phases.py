"""Canonical definition of the seven laparoscopic cholecystectomy phases.

This module is dependency free on purpose: both the FastAPI backend and the
training / evaluation scripts in ``ml/`` import it, so there is a single source
of truth for phase ids, names, colours and the Cholec80 label indexing.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PhaseDefinition:
    """A surgical phase as exposed by the API, the UI and exported reports."""

    id: str
    index: int
    slug: str
    name: str
    short_name: str
    description: str
    color: str


PHASES: tuple[PhaseDefinition, ...] = (
    PhaseDefinition(
        id="P1",
        index=0,
        slug="preparation",
        name="Preparation",
        short_name="Prep",
        description="Exposure of the surgical field, port placement and initial inspection.",
        color="#5b8cff",
    ),
    PhaseDefinition(
        id="P2",
        index=1,
        slug="calot-triangle-dissection",
        name="Calot's Triangle Dissection",
        short_name="Calot",
        description="Dissection of the hepatocystic (Calot's) triangle to expose the cystic duct and artery.",
        color="#8b5cf6",
    ),
    PhaseDefinition(
        id="P3",
        index=2,
        slug="clipping-and-cutting",
        name="Clipping and Cutting",
        short_name="Clipping",
        description="Clip application and division of the cystic duct and cystic artery.",
        color="#ec4899",
    ),
    PhaseDefinition(
        id="P4",
        index=3,
        slug="gallbladder-dissection",
        name="Gallbladder Dissection",
        short_name="Dissection",
        description="Detachment of the gallbladder from the liver bed.",
        color="#f59e0b",
    ),
    PhaseDefinition(
        id="P5",
        index=4,
        slug="gallbladder-packaging",
        name="Gallbladder Packaging",
        short_name="Packaging",
        description="Placement of the specimen into the retrieval bag.",
        color="#10b981",
    ),
    PhaseDefinition(
        id="P6",
        index=5,
        slug="cleaning-and-coagulation",
        name="Cleaning and Coagulation",
        short_name="Cleaning",
        description="Haemostasis, irrigation and final cleaning of the operative field.",
        color="#06b6d4",
    ),
    PhaseDefinition(
        id="P7",
        index=6,
        slug="gallbladder-retraction",
        name="Gallbladder Retraction",
        short_name="Retraction",
        description="Retraction and extraction of the gallbladder through the abdominal wall.",
        color="#a3e635",
    ),
)

PHASE_BY_ID: dict[str, PhaseDefinition] = {phase.id: phase for phase in PHASES}
PHASE_BY_INDEX: dict[int, PhaseDefinition] = {phase.index: phase for phase in PHASES}

# Cholec80 / CholecT50 label files store the phase as an integer whose order is
# the one published on the CAMMA dataset page:
#   0 Preparation, 1 CalotTriangleDissection, 2 ClippingCutting,
#   3 GallbladderDissection, 4 GallbladderRetraction, 5 CleaningCoagulation,
#   6 GallbladderPackaging
# The product uses a different display order (packaging is P5, retraction P7),
# hence the explicit mapping below.
CHOLEC80_INDEX_TO_PHASE_ID: dict[int, str] = {
    0: "P1",
    1: "P2",
    2: "P3",
    3: "P4",
    4: "P7",
    5: "P6",
    6: "P5",
}

PHASE_ID_TO_CHOLEC80_INDEX: dict[str, int] = {
    phase_id: index for index, phase_id in CHOLEC80_INDEX_TO_PHASE_ID.items()
}

# The seven instrument classes annotated at 1 fps in Cholec80, in label order.
INSTRUMENTS: tuple[str, ...] = (
    "Grasper",
    "Bipolar",
    "Hook",
    "Scissors",
    "Clipper",
    "Irrigator",
    "SpecimenBag",
)

PHASE_NAMES: tuple[str, ...] = tuple(phase.name for phase in PHASES)
PHASE_IDS: tuple[str, ...] = tuple(phase.id for phase in PHASES)


def phase_from_cholec80_index(index: int) -> PhaseDefinition:
    """Map a raw Cholec80 phase label (0-6) to the product phase definition."""

    try:
        return PHASE_BY_ID[CHOLEC80_INDEX_TO_PHASE_ID[int(index)]]
    except (KeyError, ValueError) as exc:  # pragma: no cover - defensive
        raise ValueError(f"Unknown Cholec80 phase index: {index!r}") from exc


def product_index_from_cholec80_index(index: int) -> int:
    """Return the model output index (0-6 in product order) for a dataset label."""

    return phase_from_cholec80_index(index).index
