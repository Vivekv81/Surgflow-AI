export type AnalysisStatus =
  | "queued"
  | "extracting"
  | "inferring"
  | "aggregating"
  | "completed"
  | "failed";

export interface Health {
  status: string;
  version: string;
  environment: string;
  model_available: boolean;
  storage_writable: boolean;
  uptime_seconds: number;
}

export interface PhaseDefinition {
  id: string;
  index: number;
  name: string;
  slug: string;
  color: string;
  description: string;
}

export interface ModelStatus {
  available: boolean;
  engine: string;
  checkpoint: string;
  device: string;
  phases: PhaseDefinition[];
  metadata: ModelMetadata | null;
  message: string;
}

export interface ModelMetadata {
  name: string;
  version: string;
  backbone: string;
  dataset: string;
  training_status: string;
  created_at: string;
  sample_count?: number;
  trained_videos?: number;
  metrics?: {
    test?: {
      raw?: Metrics;
      temporal_per_video?: Metrics;
    };
    val?: {
      raw?: Metrics;
      temporal_per_video?: Metrics;
    };
  };
  notes?: string;
}

export interface Metrics {
  accuracy: number;
  macro_f1: number;
  macro_precision: number;
  macro_recall: number;
  adjacent_accuracy: number;
  support: number;
  per_phase: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  confusion_matrix: number[][];
}

export interface VideoMetadata {
  duration_s: number | null;
  fps: number | null;
  width: number | null;
  height: number | null;
  frame_count: number | null;
  codec: string | null;
}

export interface Video {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  metadata: VideoMetadata;
  analysis_count: number;
  latest_analysis_id: string | null;
}

export interface AnalysisStatusResponse {
  id: string;
  video_id: string;
  status: AnalysisStatus;
  stage: string;
  progress: number;
  message: string | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  video_filename: string | null;
  summary: AnalysisSummary | null;
}

export interface AnalysisSummary {
  duration_s: number;
  analysed_duration_s: number;
  frames_analyzed: number;
  phases_detected: number;
  transitions: number;
  mean_confidence: number;
  dominant_phase: string;
  dominant_phase_name: string;
  phase_durations: Record<string, number>;
}

export interface FramePrediction {
  index: number;
  timestamp_s: number;
  phase_id: string;
  phase_name: string;
  confidence: number;
  probabilities: Record<string, number>;
  thumbnail_url: string | null;
}

export interface PhaseSegment {
  phase_id: string;
  phase_name: string;
  phase_index: number;
  color: string;
  start_s: number;
  end_s: number;
  duration_s: number;
  frame_count: number;
  mean_confidence: number;
}

export interface PhaseTransition {
  from_phase: string;
  from_phase_name: string;
  to_phase: string;
  to_phase_name: string;
  at_s: number;
}

export interface AnalysisResults {
  analysis_id: string;
  video_id: string;
  status: AnalysisStatus;
  created_at: string;
  video: VideoMetadata;
  processing: {
    started_at: string | null;
    finished_at: string | null;
    processing_seconds: number;
    sample_interval_s: number;
    frames_analyzed: number;
    device: string;
    temporal: { smoothing_window: number; min_segment_frames: number; viterbi: boolean };
  };
  model: {
    name: string;
    version: string;
    backbone: string;
    dataset: string;
    training_status: string;
    created_at: string;
    device: string;
    notes: string;
    reported_metrics: Record<string, number | null>;
  };
  summary: AnalysisSummary;
  phases: PhaseSegment[];
  transitions: PhaseTransition[];
  frames: FramePrediction[];
  warnings: string[];
  instrument_presence_mean?: Record<string, number>;
  reliability?: Reliability | null;
  verification?: Verification | null;
}

export interface Reliability {
  /** Mean probability of the decided phase (model-estimated, not verified). */
  estimated_correctness: number | null;
  agreement?: number;
  high_confidence_share?: number;
  /** Accuracy measured on held-out test videos. */
  benchmark_accuracy?: number | null;
  level: "high" | "medium" | "low" | "unknown";
  frames?: number;
  method: string;
}

export interface Verification {
  frames_compared: number;
  accuracy: number;
  frame_accuracy: number;
  adjacent_accuracy: number;
  per_phase: Record<string, { support: number; recall: number }>;
  segments: { phase_id: string; start_s: number; end_s: number }[];
}

export interface AnalysisParams {
  sample_interval_s: number;
  max_frames: number;
  smoothing_window: number;
  min_segment_frames: number;
  use_viterbi: boolean;
  notes?: string | null;
}
