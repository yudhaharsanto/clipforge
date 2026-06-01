import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

/** Run a command, resolving with stdout. Rejects on non-zero exit. */
export function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout || stderr);
      else reject(new Error(`${cmd} exited ${code}: ${stderr.slice(-2000)}`));
    });
  });
}

export async function probeDuration(file: string): Promise<number> {
  const out = await run("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    file,
  ]);
  const sec = parseFloat(out.trim());
  return Number.isFinite(sec) ? sec : 0;
}

/** Extract a compressed mono audio track suitable for Whisper (<25MB target). */
export async function extractAudio(file: string, outDir: string): Promise<string> {
  const out = path.join(outDir, "audio.mp3");
  await run("ffmpeg", [
    "-y",
    "-i",
    file,
    "-vn",
    "-ac",
    "1",
    "-ar",
    "16000",
    "-b:a",
    "64k",
    out,
  ]);
  return out;
}

export interface CropPlan {
  /** target aspect ratio */
  aspect: "9:16" | "1:1" | "16:9";
}

function aspectDims(aspect: CropPlan["aspect"]): { w: number; h: number } {
  switch (aspect) {
    case "9:16":
      return { w: 1080, h: 1920 };
    case "1:1":
      return { w: 1080, h: 1080 };
    case "16:9":
      return { w: 1920, h: 1080 };
  }
}

/** Public helper: the rendered pixel dimensions for an aspect ratio. */
export function dimsForAspect(aspect: CropPlan["aspect"]): { w: number; h: number } {
  return aspectDims(aspect);
}

/**
 * Cut [start,end] and reframe to target aspect.
 * Strategy (GENERAL mode): center-crop the subject band, and lay it over a
 * blurred, scaled fill of the same source so nothing is letterboxed black.
 */
export async function cutAndReframe(opts: {
  source: string;
  start: number;
  end: number;
  aspect: CropPlan["aspect"];
  out: string;
}): Promise<void> {
  const { w, h } = aspectDims(opts.aspect);
  const dur = Math.max(0.5, opts.end - opts.start);

  // Blurred background fill + foreground "contain" overlay, centered.
  const filter = [
    `[0:v]split=2[bg][fg]`,
    `[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=24,eq=brightness=-0.06[bgb]`,
    `[fg]scale=${w}:${h}:force_original_aspect_ratio=decrease[fgs]`,
    `[bgb][fgs]overlay=(W-w)/2:(H-h)/2:format=auto[v]`,
  ].join(";");

  await run("ffmpeg", [
    "-y",
    "-ss",
    opts.start.toFixed(3),
    "-t",
    dur.toFixed(3),
    "-i",
    opts.source,
    "-filter_complex",
    filter,
    "-map",
    "[v]",
    "-map",
    "0:a?",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    opts.out,
  ]);
}

export interface LogoOverlay {
  /** path to the logo image */
  path: string;
  /** corner */
  position: "tl" | "tr" | "bl" | "br";
  /** width as fraction of frame width */
  scale: number;
  /** 0..1 */
  opacity: number;
  /** frame width, to size the logo */
  frameW: number;
}

function overlayXY(position: LogoOverlay["position"], pad: number): string {
  switch (position) {
    case "tl":
      return `${pad}:${pad}`;
    case "tr":
      return `main_w-overlay_w-${pad}:${pad}`;
    case "bl":
      return `${pad}:main_h-overlay_h-${pad}`;
    case "br":
    default:
      return `main_w-overlay_w-${pad}:main_h-overlay_h-${pad}`;
  }
}

/** Burn an ASS subtitle file onto a clip, optionally compositing a logo image. */
export async function burnSubtitles(opts: {
  source: string;
  assFile: string;
  out: string;
  logo?: LogoOverlay;
}): Promise<void> {
  // ffmpeg subtitles filter needs escaped path on Windows.
  const escaped = opts.assFile.replace(/\\/g, "/").replace(/:/g, "\\:");

  if (opts.logo) {
    const logoW = Math.max(24, Math.round(opts.logo.frameW * opts.logo.scale));
    const pad = Math.round(opts.logo.frameW * 0.04);
    const filter = [
      `[0:v]subtitles='${escaped}'[base]`,
      `[1:v]format=rgba,scale=${logoW}:-1,colorchannelmixer=aa=${opts.logo.opacity.toFixed(
        3
      )}[wm]`,
      `[base][wm]overlay=${overlayXY(opts.logo.position, pad)}:format=auto[v]`,
    ].join(";");
    await run("ffmpeg", [
      "-y",
      "-i",
      opts.source,
      "-i",
      opts.logo.path,
      "-filter_complex",
      filter,
      "-map",
      "[v]",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "copy",
      opts.out,
    ]);
    return;
  }

  await run("ffmpeg", [
    "-y",
    "-i",
    opts.source,
    "-vf",
    `subtitles='${escaped}'`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "copy",
    opts.out,
  ]);
}

/** Extract a single still frame (used as a card background). */
export async function makeStill(file: string, atSec: number, out: string): Promise<void> {
  await run("ffmpeg", [
    "-y",
    "-ss",
    Math.max(0, atSec).toFixed(2),
    "-i",
    file,
    "-vframes",
    "1",
    out,
  ]);
}

/**
 * Render a short title / outro card from a still background with a burned ASS
 * overlay, a blurred-darkened treatment, fade in/out, and silent stereo audio
 * so it concatenates cleanly with the clip body.
 */
export async function renderCard(opts: {
  bgImage: string;
  assFile: string;
  durationSec: number;
  w: number;
  h: number;
  out: string;
}): Promise<void> {
  const dur = Math.max(0.6, opts.durationSec);
  const escaped = opts.assFile.replace(/\\/g, "/").replace(/:/g, "\\:");
  const fadeOutStart = Math.max(0, dur - 0.3).toFixed(2);
  const vf = [
    `scale=${opts.w}:${opts.h}:force_original_aspect_ratio=increase`,
    `crop=${opts.w}:${opts.h}`,
    `gblur=sigma=18`,
    `eq=brightness=-0.18:saturation=1.1`,
    `subtitles='${escaped}'`,
    `fade=t=in:st=0:d=0.25`,
    `fade=t=out:st=${fadeOutStart}:d=0.3`,
  ].join(",");
  await run("ffmpeg", [
    "-y",
    "-loop",
    "1",
    "-i",
    opts.bgImage,
    "-f",
    "lavfi",
    "-i",
    "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-t",
    dur.toFixed(2),
    "-vf",
    vf,
    "-r",
    "30",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-ar",
    "48000",
    "-ac",
    "2",
    opts.out,
  ]);
}

/**
 * Concatenate encoded segments (intro/body/outro) via the concat filter. All
 * segments must share the same dimensions; audio is normalised to 48k stereo.
 */
export async function concatSegments(segments: string[], out: string): Promise<void> {
  if (segments.length === 1) {
    await fs.copyFile(segments[0], out);
    return;
  }
  const inputs: string[] = [];
  for (const s of segments) {
    inputs.push("-i", s);
  }
  const streams = segments.map((_, i) => `[${i}:v][${i}:a]`).join("");
  const filter = `${streams}concat=n=${segments.length}:v=1:a=1[v][a]`;
  await run("ffmpeg", [
    "-y",
    ...inputs,
    "-filter_complex",
    filter,
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    out,
  ]);
}

export async function makePoster(file: string, out: string): Promise<void> {
  await run("ffmpeg", ["-y", "-i", file, "-ss", "0.5", "-vframes", "1", out]);
}

export async function tmpDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}
