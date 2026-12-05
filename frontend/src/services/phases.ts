import type { PhaseDefinition } from "@/types/api";

/**
 * Fallback phase palette used for legends and skeletons before the API answers.
 * The canonical definitions (including colours) come from GET /api/model/status.
 */
export const PHASE_FALLBACK: PhaseDefinition[] = [
  { id: "P1", index: 0, name: "Preparation", slug: "preparation", color: "#5b8cff", description: "" },
  {
    id: "P2",
    index: 1,
    name: "Calot's Triangle Dissection",
    slug: "calot-triangle-dissection",
    color: "#8b5cf6",
    description: "",
  },
  {
    id: "P3",
    index: 2,
    name: "Clipping and Cutting",
    slug: "clipping-and-cutting",
    color: "#ec4899",
    description: "",
  },
  {
    id: "P4",
    index: 3,
    name: "Gallbladder Dissection",
    slug: "gallbladder-dissection",
    color: "#f59e0b",
    description: "",
  },
  {
    id: "P5",
    index: 4,
    name: "Gallbladder Packaging",
    slug: "gallbladder-packaging",
    color: "#10b981",
    description: "",
  },
  {
    id: "P6",
    index: 5,
    name: "Cleaning and Coagulation",
    slug: "cleaning-and-coagulation",
    color: "#06b6d4",
    description: "",
  },
  {
    id: "P7",
    index: 6,
    name: "Gallbladder Retraction",
    slug: "gallbladder-retraction",
    color: "#a3e635",
    description: "",
  },
];

export const phaseColor = (phaseId: string, phases: PhaseDefinition[] = PHASE_FALLBACK): string =>
  phases.find((phase) => phase.id === phaseId)?.color ?? "#5b8cff";

export const phaseName = (phaseId: string, phases: PhaseDefinition[] = PHASE_FALLBACK): string =>
  phases.find((phase) => phase.id === phaseId)?.name ?? phaseId;
