// Shared client-side types mirroring the server's PublicJob shape.

export type JobStage =
  | "queued"
  | "downloading"
  | "probing"
  | "transcribing"
  | "analyzing"
  | "cutting"
  | "reframing"
  | "captioning"
  | "done"
  | "error";

export type ClipStatus = "pending" | "rendering" | "ready" | "error";

export interface Clip {
  id: string;
  title: string;
  hook: string;
  start: number;
  end: number;
  score: number;
  reason: string;
  tags: string[];
  transcript: string;
  status: ClipStatus;
  file?: string;
  poster?: string;
  durationSec: number;
  error?: string;
}

export interface JobLogLine {
  ts: number;
  stage: JobStage;
  message: string;
}

export type CaptionPreset = "bold" | "neon" | "minimal" | "karaoke";
export type Aspect = "9:16" | "1:1" | "16:9";
export type TranscribeMode = "local" | "api";
export type WatermarkPosition = "tl" | "tr" | "bl" | "br";
export type WatermarkType = "text" | "title" | "logo";

export interface CaptionStyle {
  preset: CaptionPreset;
  font: string;
  fontSize: number;
  position: number;
  uppercase: boolean;
}

export interface Watermark {
  enabled: boolean;
  type: WatermarkType;
  text: string;
  logoPath?: string;
  position: WatermarkPosition;
  opacity: number;
  scale?: number;
}

export interface Job {
  id: string;
  filename: string;
  createdAt: number;
  stage: JobStage;
  progress: number;
  sourceUrl: string;
  durationSec: number;
  language?: string;
  model: string;
  ingest: "upload" | "url";
  aspect: Aspect;
  transcribeMode: TranscribeMode;
  captionStyle: CaptionStyle;
  watermark?: Watermark;
  titleCard: boolean;
  outro: boolean;
  clips: Clip[];
  logs: JobLogLine[];
  error?: string;
}
