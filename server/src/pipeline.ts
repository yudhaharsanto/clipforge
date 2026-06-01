import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import OpenAI from "openai";
import { Job, JobStage } from "./types.js";
import { log, putJob } from "./store.js";
import {
  probeDuration,
  extractAudio,
  cutAndReframe,
  burnSubtitles,
  makePoster,
  makeStill,
  renderCard,
  concatSegments,
  tmpDir,
  dimsForAspect,
} from "./ffmpeg.js";
import { detectViralMoments } from "./openai.js";
import { transcribeLocal, transcribeApi } from "./transcribe.js";
import { buildAss, buildTitleCardAss, buildOutroAss } from "./captions.js";
import { downloadUrl } from "./ingest.js";
import { Clip, Watermark } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const OUTPUT_ROOT = path.resolve(__dirname, "..", "output");

function setStage(job: Job, stage: JobStage, progress: number, msg: string) {
  job.stage = stage;
  job.progress = progress;
  log(job, msg);
}

/** End-to-end processing for one job. Mutates job in place. */
export async function processJob(
  job: Job,
  client: OpenAI,
  creds: {
    apiKey: string;
    baseUrl?: string;
    transcribeKey?: string;
    transcribeBaseUrl?: string;
    transcribeModel?: string;
  }
): Promise<void> {
  const jobOut = path.join(OUTPUT_ROOT, job.id);
  await fs.mkdir(jobOut, { recursive: true });
  const work = await tmpDir(`clipforge-${job.id}-`);

  try {
    if (job.ingest === "url") {
      setStage(job, "downloading", 4, `Downloading from ${job.sourceUrl}`);
      const dlDir = path.join(jobOut, "src");
      job.sourcePath = await downloadUrl({
        url: job.sourceUrl,
        outDir: dlDir,
        id: "source",
        onLog: (l) => log(job, l),
      });
      log(job, "Download complete");
      putJob(job);
    }

    setStage(job, "probing", 8, "Reading source video metadata");
    job.durationSec = await probeDuration(job.sourcePath);
    putJob(job);

    setStage(job, "transcribing", 12, "Extracting audio for transcription");
    const audio = await extractAudio(job.sourcePath, work);

    setStage(job, "transcribing", 22, "Transcribing with word-level timestamps");
    const tr =
      job.transcribeMode === "api"
        ? await transcribeApi(
            audio,
            {
              apiKey: creds.transcribeKey || creds.apiKey,
              baseUrl: creds.transcribeBaseUrl || creds.baseUrl,
              model: creds.transcribeModel,
            },
            (line) => log(job, line)
          )
        : await transcribeLocal(audio, (line) => {
            if (/Loading model|Transcribing|Done|ERROR|WARNING/i.test(line)) log(job, line);
          });
    job.words = tr.words;
    job.language = tr.language;
    if (!tr.words.length) {
      log(job, "No word timestamps returned; captions may be unavailable");
    } else {
      log(job, `Transcribed ${tr.words.length} words (${tr.language ?? "?"})`);
    }
    putJob(job);

    setStage(job, "analyzing", 38, "Asking the model for viral moments");
    const moments = await detectViralMoments(client, {
      words: tr.words,
      duration: job.durationSec,
      model: job.model,
    });
    if (!moments.length) throw new Error("No viral moments detected in this video");

    job.clips = moments.map((m) => ({
      ...m,
      status: "pending",
      durationSec: Math.round((m.end - m.start) * 10) / 10,
    }));
    log(job, `Detected ${job.clips.length} candidate clips`);
    putJob(job);

    // Render each clip: intro card -> cut+reframe+caption body -> outro card.
    const total = job.clips.length;
    for (let i = 0; i < total; i++) {
      const clip = job.clips[i];
      const base = 45 + Math.round((i / total) * 50);
      setStage(job, "cutting", base, `Rendering clip ${i + 1}/${total}: ${clip.title}`);
      await renderClip(job, clip, work).catch((err: any) => {
        clip.status = "error";
        clip.error = err?.message ?? String(err);
        log(job, `Clip ${clip.id} failed: ${clip.error}`);
      });
      putJob(job);
    }

    const ready = job.clips.filter((c) => c.status === "ready").length;
    setStage(job, "done", 100, `Finished. ${ready}/${total} clips ready`);
    putJob(job);
  } catch (err: any) {
    job.stage = "error";
    job.error = err?.message ?? String(err);
    log(job, `Job failed: ${job.error}`);
    putJob(job);
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Render a single clip end-to-end (cut + reframe + captions + optional intro/
 * outro cards + watermark). Reusable so a single clip can be re-rendered
 * without rerunning transcription/analysis. Creates its own scratch dir when
 * none is supplied (the re-render path).
 */
export async function renderClip(job: Job, clip: Clip, workDir?: string): Promise<void> {
  const jobOut = path.join(OUTPUT_ROOT, job.id);
  await fs.mkdir(jobOut, { recursive: true });
  const ownWork = !workDir;
  const work = workDir ?? (await tmpDir(`clipforge-clip-${clip.id}-`));
  const dims = dimsForAspect(job.aspect);

  try {
    clip.status = "rendering";
    clip.error = undefined;
    putJob(job);

    // 1. Cut + reframe the body.
    const cutPath = path.join(work, `${clip.id}-cut.mp4`);
    await cutAndReframe({
      source: job.sourcePath,
      start: clip.start,
      end: clip.end,
      aspect: job.aspect,
      out: cutPath,
    });

    // 2. Captions + (text) watermark + logo overlay on the body.
    const wm = job.watermark;
    const logo = resolveLogoOverlay(wm, dims.w);
    const bodyText = wm && wm.type === "title" ? clip.title : wm?.text ?? "";
    const effectiveWm: Watermark | undefined =
      wm && wm.enabled && wm.type !== "logo"
        ? { ...wm, text: bodyText }
        : wm && wm.enabled
        ? wm
        : undefined;
    const needsCaptions = job.words.length > 0;
    const needsText = Boolean(effectiveWm && effectiveWm.type !== "logo" && bodyText.trim());
    const bodyPath = path.join(work, `${clip.id}-body.mp4`);
    if (needsCaptions || needsText || logo) {
      const ass = buildAss({
        words: job.words,
        clipStart: clip.start,
        clipEnd: clip.end,
        style: job.captionStyle,
        videoW: dims.w,
        videoH: dims.h,
        watermark: needsText ? effectiveWm : undefined,
      });
      const assPath = path.join(work, `${clip.id}.ass`);
      await fs.writeFile(assPath, ass, "utf8");
      await burnSubtitles({ source: cutPath, assFile: assPath, out: bodyPath, logo });
    } else {
      await fs.copyFile(cutPath, bodyPath);
    }

    // 3. Optional intro + outro cards (thumbnail-style), then concat.
    const segments: string[] = [];
    if (job.titleCard && clip.hook?.trim()) {
      const still = path.join(work, `${clip.id}-still.jpg`);
      await makeStill(job.sourcePath, clip.start + Math.min(1.5, (clip.end - clip.start) / 3), still);
      const introAss = path.join(work, `${clip.id}-intro.ass`);
      await fs.writeFile(
        introAss,
        buildTitleCardAss({
          title: clip.hook,
          kicker: (clip.tags?.[0] ? `#${clip.tags[0]}` : ""),
          style: job.captionStyle,
          videoW: dims.w,
          videoH: dims.h,
          durationSec: 2.0,
        }),
        "utf8"
      );
      const introPath = path.join(work, `${clip.id}-intro.mp4`);
      await renderCard({ bgImage: still, assFile: introAss, durationSec: 2.0, w: dims.w, h: dims.h, out: introPath });
      segments.push(introPath);
    }

    segments.push(bodyPath);

    if (job.outro) {
      const still = path.join(work, `${clip.id}-ostill.jpg`);
      await makeStill(job.sourcePath, Math.max(clip.start, clip.end - 1), still);
      const outroAss = path.join(work, `${clip.id}-outro.ass`);
      await fs.writeFile(
        outroAss,
        buildOutroAss({
          title: "Follow for more",
          subtitle: clip.title,
          style: job.captionStyle,
          videoW: dims.w,
          videoH: dims.h,
          durationSec: 1.8,
        }),
        "utf8"
      );
      const outroPath = path.join(work, `${clip.id}-outro.mp4`);
      await renderCard({ bgImage: still, assFile: outroAss, durationSec: 1.8, w: dims.w, h: dims.h, out: outroPath });
      segments.push(outroPath);
    }

    // 4. Concat (or copy if single segment) to the final output.
    const finalPath = path.join(jobOut, `${clip.id}.mp4`);
    await concatSegments(segments, finalPath);

    const posterPath = path.join(jobOut, `${clip.id}.jpg`);
    await makePoster(finalPath, posterPath).catch(() => {});

    clip.file = `/files/${job.id}/${clip.id}.mp4?v=${Date.now()}`;
    clip.poster = `/files/${job.id}/${clip.id}.jpg?v=${Date.now()}`;
    clip.status = "ready";
    putJob(job);
  } finally {
    if (ownWork) await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

/** Build a logo overlay descriptor from a watermark, if it's a logo type. */
function resolveLogoOverlay(wm: Watermark | undefined, frameW: number) {
  if (!wm?.enabled || wm.type !== "logo" || !wm.logoPath) return undefined;
  return {
    path: wm.logoPath,
    position: wm.position,
    scale: wm.scale && wm.scale > 0 ? wm.scale : 0.18,
    opacity: typeof wm.opacity === "number" ? wm.opacity : 0.85,
    frameW,
  };
}
