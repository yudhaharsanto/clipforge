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

export interface WordStamp {
  word: string;
  start: number;
  end: number;
}

export interface ViralMoment {
  id: string;
  title: string;
  /** AI hook text used as an on-screen overlay */
  hook: string;
  start: number;
  end: number;
  /** 0-100 score of viral potential */
  score: number;
  /** short reason the model thinks this clips well */
  reason: string;
  /** comma tags e.g. "motivation, money" */
  tags: string[];
  transcript: string;
}

export type ClipStatus = "pending" | "rendering" | "ready" | "error";

export interface Clip extends ViralMoment {
  status: ClipStatus;
  /** relative url to the rendered mp4 once ready */
  file?: string;
  /** relative url to a poster thumbnail */
  poster?: string;
  durationSec: number;
  error?: string;
}

export interface JobLogLine {
  ts: number;
  stage: JobStage;
  message: string;
}

export interface Job {
  id: string;
  filename: string;
  createdAt: number;
  stage: JobStage;
  progress: number; // 0-100 overall
  sourcePath: string;
  sourceUrl: string;
  durationSec: number;
  language?: string;
  model: string;
  /** "upload" or the original source URL when ingested via yt-dlp */
  ingest: "upload" | "url";
  aspect: "9:16" | "1:1" | "16:9";
  /** local faster-whisper, or a cloud OpenAI-compatible transcription API */
  transcribeMode: "local" | "api";
  captionStyle: CaptionStyle;
  watermark?: Watermark;
  /** show a big "thumbnail" hook title card at the start of every clip */
  titleCard: boolean;
  /** show a closing card so clips don't end abruptly */
  outro: boolean;
  words: WordStamp[];
  clips: Clip[];
  logs: JobLogLine[];
  error?: string;
}

export interface CaptionStyle {
  /** preset name */
  preset: "bold" | "neon" | "minimal" | "karaoke";
  /** font family name (must be installed / bundled) */
  font: string;
  fontSize: number;
  primary: string; // hex without #
  outline: string; // hex without #
  highlight: string; // hex without #
  /** vertical position of captions, 0 (top) .. 1 (bottom) */
  position: number;
  /** draw word-level highlight animation */
  uppercase: boolean;
}

export type WatermarkType = "text" | "title" | "logo";

export interface Watermark {
  enabled: boolean;
  /** text = custom string, title = the clip title, logo = uploaded image */
  type: WatermarkType;
  text: string;
  /** server-side path to an uploaded logo image (when type = "logo") */
  logoPath?: string;
  /** screen corner */
  position: "tl" | "tr" | "bl" | "br";
  /** 0..1 */
  opacity: number;
  /** logo width as a fraction of the frame width (type = "logo") */
  scale?: number;
}

export interface PublicJob extends Omit<Job, "sourcePath" | "words"> {}
