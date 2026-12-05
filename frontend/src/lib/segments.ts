import type { AnalysisResults, PhaseDefinition, PhaseSegment, PhaseTransition } from "@/types/api";

/** Phase with the highest raw probability on a frame (before temporal decoding). */
export function topPhase(probabilities: Record<string, number>): { id: string; value: number } {
  let id = "";
  let value = -1;
  for (const [key, probability] of Object.entries(probabilities)) {
    if (probability > value) {
      id = key;
      value = probability;
    }
  }
  return { id, value };
}

/**
 * Segments built from the raw per-frame argmax. Unlike `results.phases` these are not
 * smoothed by the temporal decoder, so brief appearances of other phases stay visible.
 */
export function frameSegments(results: AnalysisResults, definitions: PhaseDefinition[]): PhaseSegment[] {
  const frames = results.frames;
  if (!frames.length) return [];
  const step = results.processing.sample_interval_s || 1;
  const duration = results.summary.duration_s;
  const segments: PhaseSegment[] = [];
  let startIndex = 0;

  const flush = (from: number, to: number) => {
    const slice = frames.slice(from, to + 1);
    const phaseId = topPhase(slice[0].probabilities).id;
    const definition = definitions.find((item) => item.id === phaseId);
    const start = from === 0 ? 0 : slice[0].timestamp_s;
    const next = frames[to + 1];
    const end = Math.min(next ? next.timestamp_s : frames[to].timestamp_s + step, duration || Infinity);
    segments.push({
      phase_id: phaseId,
      phase_name: definition?.name ?? phaseId,
      phase_index: definition?.index ?? 0,
      color: definition?.color ?? "#818cf8",
      start_s: start,
      end_s: end,
      duration_s: Math.max(end - start, 0),
      frame_count: slice.length,
      mean_confidence: slice.reduce((sum, frame) => sum + (frame.probabilities[phaseId] ?? 0), 0) / slice.length,
    });
  };

  for (let index = 1; index <= frames.length; index += 1) {
    const changed =
      index === frames.length || topPhase(frames[index].probabilities).id !== topPhase(frames[startIndex].probabilities).id;
    if (changed) {
      flush(startIndex, index - 1);
      startIndex = index;
    }
  }
  return segments;
}

export function segmentTransitions(segments: PhaseSegment[]): PhaseTransition[] {
  return segments.slice(1).map((segment, index) => ({
    from_phase: segments[index].phase_id,
    from_phase_name: segments[index].phase_name,
    to_phase: segment.phase_id,
    to_phase_name: segment.phase_name,
    at_s: segment.start_s,
  }));
}
