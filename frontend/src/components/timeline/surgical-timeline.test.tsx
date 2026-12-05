import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SurgicalTimeline } from "@/components/timeline/surgical-timeline";
import { StatusPill } from "@/components/ui/pill";
import type { PhaseSegment } from "@/types/api";

const PHASES: PhaseSegment[] = [
  {
    phase_id: "P1",
    phase_name: "Preparation",
    phase_index: 0,
    color: "#5b8cff",
    start_s: 0,
    end_s: 30,
    duration_s: 30,
    frame_count: 15,
    mean_confidence: 0.8,
  },
  {
    phase_id: "P2",
    phase_name: "Calot's Triangle Dissection",
    phase_index: 1,
    color: "#8b5cf6",
    start_s: 30,
    end_s: 90,
    duration_s: 60,
    frame_count: 30,
    mean_confidence: 0.7,
  },
];

describe("SurgicalTimeline", () => {
  it("renders one button per phase segment", () => {
    render(<SurgicalTimeline phases={PHASES} duration={90} />);
    const segments = screen.getAllByRole("button");
    expect(segments).toHaveLength(2);
    expect(segments[1]).toHaveAttribute("title", expect.stringContaining("Calot's Triangle Dissection"));
  });

  it("seeks to the segment start when clicked", () => {
    const onSeek = vi.fn();
    render(<SurgicalTimeline phases={PHASES} duration={90} onSeek={onSeek} />);
    fireEvent.click(screen.getAllByRole("button")[1]);
    expect(onSeek).toHaveBeenCalledWith(30);
  });

  it("renders a placeholder when there are no phases", () => {
    const { container } = render(<SurgicalTimeline phases={[]} duration={90} />);
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });
});

describe("StatusPill", () => {
  it("maps statuses to readable labels", () => {
    render(<StatusPill status="inferring" />);
    expect(screen.getByText("Inferring")).toBeInTheDocument();
  });

  it("falls back to the raw status", () => {
    render(<StatusPill status="custom-state" />);
    expect(screen.getByText("custom-state")).toBeInTheDocument();
  });
});
