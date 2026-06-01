import express from "express";
import cors from "cors";
import multer from "multer";
import { promises as fs } from "node:fs";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { nanoid } from "nanoid";
import { config, resolveApiKey, resolveBaseUrl, resolveModel, resolveTranscribeKey, resolveTranscribeBaseUrl, resolveTranscribeModel } from "./config.js";
import { Job, CaptionStyle, Watermark } from "./types.js";
import { allJobs, getJob, putJob, toPublic, loadPersistedJobs, removeJob } from "./store.js";
import { makeClient, listModels } from "./openai.js";
import { processJob, renderClip, OUTPUT_ROOT } from "./pipeline.js";
import { isHttpUrl, probeUrl } from "./ingest.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.resolve(__dirname, "..", "uploads");

await fs.mkdir(UPLOAD_ROOT, { recursive: true });
await fs.mkdir(OUTPUT_ROOT, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_ROOT),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^\w.\-]+/g, "_").slice(-80);
    cb(null, `${nanoid(8)}-${safe}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 }, // 2GB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("video/")) cb(null, true);
    else cb(new Error("Only video uploads are allowed"));
  },
});

const PRESETS: Record<
  CaptionStyle["preset"],
  Pick<CaptionStyle, "fontSize" | "primary" | "outline" | "highlight" | "uppercase">
> = {
  bold: { fontSize: 92, primary: "FFFFFF", outline: "000000", highlight: "FFD400", uppercase: true },
  neon: { fontSize: 90, primary: "FFFFFF", outline: "00E5FF", highlight: "FF2BD6", uppercase: true },
  minimal: { fontSize: 78, primary: "FFFFFF", outline: "222222", highlight: "FFFFFF", uppercase: false },
  karaoke: { fontSize: 96, primary: "FFFFFF", outline: "111111", highlight: "29F19C", uppercase: true },
};

// Fonts we know render well via libass on a typical Windows install.
const SAFE_FONTS = new Set([
  "Arial",
  "Arial Black",
  "Impact",
  "Verdana",
  "Tahoma",
  "Georgia",
  "Trebuchet MS",
  "Comic Sans MS",
  "Bahnschrift",
  "Segoe UI",
  "Montserrat",
  "Bebas Neue",
  "Poppins",
]);

function resolveStyle(body: any): CaptionStyle {
  const preset = ((body?.captionPreset as CaptionStyle["preset"]) in PRESETS
    ? body.captionPreset
    : "bold") as CaptionStyle["preset"];
  const base = PRESETS[preset];
  const fontReq = String(body?.font ?? "").trim();
  const font = SAFE_FONTS.has(fontReq) ? fontReq : "Arial";
  const position = clamp01(Number(body?.captionPosition), 0.82);
  const fontSize =
    Number(body?.fontSize) > 0 ? Math.round(Number(body.fontSize)) : base.fontSize;
  return {
    preset,
    font,
    fontSize,
    primary: base.primary,
    outline: base.outline,
    highlight: base.highlight,
    position,
    uppercase: base.uppercase,
  };
}

function clamp01(n: number, dflt: number): number {
  if (!Number.isFinite(n)) return dflt;
  return Math.max(0, Math.min(1, n));
}

function resolveWatermark(body: any): Watermark | undefined {
  const enabled = body?.watermark === "true" || body?.watermark === true;
  if (!enabled) return { enabled: false, type: "text", text: "", position: "br", opacity: 0.5 };
  const type = (["text", "title", "logo"].includes(body?.watermarkType)
    ? body.watermarkType
    : "text") as Watermark["type"];
  const text = String(body?.watermarkText ?? "").slice(0, 40);
  const logoPath = sanitizeLogoPath(body?.watermarkLogoPath);
  const position = (["tl", "tr", "bl", "br"].includes(body?.watermarkPosition)
    ? body.watermarkPosition
    : "br") as Watermark["position"];
  const opacity = clamp01(Number(body?.watermarkOpacity), type === "logo" ? 0.85 : 0.5);
  const scale = clamp01(Number(body?.watermarkScale), 0.18) || 0.18;
  // Nothing to render if a text/title type has no text, or a logo has no file.
  if (type === "logo" && !logoPath) return { enabled: false, type, text: "", position, opacity };
  if (type === "text" && !text.trim()) return { enabled: false, type, text: "", position, opacity };
  return { enabled: true, type, text, logoPath, position, opacity, scale };
}

/** Ensure an uploaded logo path is real and inside the uploads dir. */
function sanitizeLogoPath(p: any): string | undefined {
  const raw = String(p ?? "").trim();
  if (!raw) return undefined;
  const resolved = path.resolve(raw);
  if (!resolved.startsWith(UPLOAD_ROOT)) return undefined;
  return existsSync(resolved) ? resolved : undefined;
}

function resolveBool(v: any): boolean {
  return v === "true" || v === true;
}

function resolveTranscribeMode(body: any): Job["transcribeMode"] {
  return body?.transcribeMode === "api" ? "api" : "local";
}

function transcribeCreds(req: express.Request, apiKey: string, baseUrl?: string) {
  return {
    transcribeKey: resolveTranscribeKey(req.headers["x-transcribe-key"] as string | undefined, apiKey),
    transcribeBaseUrl: resolveTranscribeBaseUrl(
      req.headers["x-transcribe-base-url"] as string | undefined,
      baseUrl
    ),
    transcribeModel: resolveTranscribeModel(req.headers["x-transcribe-model"] as string | undefined),
  };
}

const app = express();
app.use(cors());
app.use(express.json());

// Serve rendered clips + posters.
app.use("/files", express.static(OUTPUT_ROOT, { fallthrough: true }));
// Serve uploaded logos for client-side preview.
app.use("/uploads", express.static(UPLOAD_ROOT, { fallthrough: true }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasServerKey: Boolean(config.openaiApiKey),
    model: config.model || null,
    baseUrl: config.openaiBaseUrl || null,
    transcription: "local-faster-whisper",
    whisperModel: config.whisperModel,
    fonts: [...SAFE_FONTS],
  });
});

// List available models from the (optionally custom) provider.
app.get("/api/models", async (req, res) => {
  try {
    const apiKey = resolveApiKey(req.headers["x-openai-key"] as string | undefined);
    if (!apiKey) return res.status(400).json({ error: "Missing API key" });
    const baseUrl = resolveBaseUrl(req.headers["x-openai-base-url"] as string | undefined);
    const client = makeClient(apiKey, baseUrl);
    const models = await listModels(client);
    res.json({ models, default: config.model });
  } catch (err: any) {
    res.status(502).json({ error: err?.message ?? "Failed to list models" });
  }
});

// Create a job from an uploaded video.
app.post("/api/jobs", upload.single("video"), async (req, res) => {
  try {
    const apiKey = resolveApiKey(req.headers["x-openai-key"] as string | undefined);
    if (!apiKey) {
      return res
        .status(400)
        .json({ error: "Missing API key. Add it in Settings, or set OPENAI_API_KEY on the server." });
    }
    if (!req.file) return res.status(400).json({ error: "No video file uploaded" });

    const aspect = ((["9:16", "1:1", "16:9"].includes(req.body.aspect)
      ? req.body.aspect
      : "9:16") as Job["aspect"]);
    const baseUrl = resolveBaseUrl(req.headers["x-openai-base-url"] as string | undefined);
    const model = resolveModel(req.headers["x-openai-model"] as string | undefined);

    const job: Job = {
      id: nanoid(10),
      filename: req.file.originalname,
      createdAt: Date.now(),
      stage: "queued",
      progress: 0,
      sourcePath: req.file.path,
      sourceUrl: "",
      durationSec: 0,
      model,
      ingest: "upload",
      aspect,
      transcribeMode: resolveTranscribeMode(req.body),
      captionStyle: resolveStyle(req.body),
      watermark: resolveWatermark(req.body),
      titleCard: resolveBool(req.body.titleCard),
      outro: resolveBool(req.body.outro),
      words: [],
      clips: [],
      logs: [],
    };
    putJob(job);

    const client = makeClient(apiKey, baseUrl);
    // Fire and forget; client polls status.
    processJob(job, client, { apiKey, baseUrl, ...transcribeCreds(req, apiKey, baseUrl) }).catch(
      (e) => console.error("processJob crash", e)
    );

    res.status(201).json({ id: job.id, job: toPublic(job) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? "Upload failed" });
  }
});

// Create a job from a YouTube / social media URL (downloaded via yt-dlp).
app.post("/api/jobs/url", async (req, res) => {
  try {
    const apiKey = resolveApiKey(req.headers["x-openai-key"] as string | undefined);
    if (!apiKey) {
      return res
        .status(400)
        .json({ error: "Missing API key. Add it in Settings, or set OPENAI_API_KEY on the server." });
    }
    const url = String(req.body.url ?? "").trim();
    if (!isHttpUrl(url)) return res.status(400).json({ error: "Invalid or missing URL" });

    const aspect = ((["9:16", "1:1", "16:9"].includes(req.body.aspect)
      ? req.body.aspect
      : "9:16") as Job["aspect"]);
    const baseUrl = resolveBaseUrl(req.headers["x-openai-base-url"] as string | undefined);
    const model = resolveModel(req.headers["x-openai-model"] as string | undefined);

    // Probe the URL up front so we can fail fast on bad/unsupported links and
    // give the job a sensible title.
    let title = url;
    try {
      const meta = await probeUrl(url);
      title = meta.title;
    } catch (e: any) {
      return res
        .status(400)
        .json({ error: `Could not read that URL: ${e?.message ?? "unknown error"}` });
    }

    const job: Job = {
      id: nanoid(10),
      filename: title,
      createdAt: Date.now(),
      stage: "queued",
      progress: 0,
      sourcePath: "",
      sourceUrl: url,
      durationSec: 0,
      model,
      ingest: "url",
      aspect,
      transcribeMode: resolveTranscribeMode(req.body),
      captionStyle: resolveStyle(req.body),
      watermark: resolveWatermark(req.body),
      titleCard: resolveBool(req.body.titleCard),
      outro: resolveBool(req.body.outro),
      words: [],
      clips: [],
      logs: [],
    };
    putJob(job);

    const client = makeClient(apiKey, baseUrl);
    processJob(job, client, { apiKey, baseUrl, ...transcribeCreds(req, apiKey, baseUrl) }).catch(
      (e) => console.error("processJob crash", e)
    );

    res.status(201).json({ id: job.id, job: toPublic(job) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? "URL ingest failed" });
  }
});

app.get("/api/jobs", (_req, res) => {
  res.json({ jobs: allJobs().map(toPublic) });
});

app.get("/api/jobs/:id", (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ error: "Job not found" });
  res.json({ job: toPublic(job) });
});

// Delete a job and its rendered files.
app.delete("/api/jobs/:id", async (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ error: "Job not found" });
  removeJob(req.params.id);
  await fs.rm(path.join(OUTPUT_ROOT, req.params.id), { recursive: true, force: true }).catch(
    () => {}
  );
  res.json({ ok: true });
});

// Upload a watermark logo image; returns a server-side path to reference later.
const logoUpload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed for the logo"));
  },
});
app.post("/api/uploads/logo", logoUpload.single("logo"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No logo uploaded" });
  // Return the absolute path (used internally) plus a preview URL.
  res.status(201).json({
    path: req.file.path,
    previewUrl: `/uploads/${path.basename(req.file.path)}`,
  });
});

// Re-render a single clip (e.g. after a render failure) without re-running
// transcription or analysis.
app.post("/api/jobs/:id/clips/:clipId/rerender", async (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ error: "Job not found" });
  const clip = job.clips.find((c) => c.id === req.params.clipId);
  if (!clip) return res.status(404).json({ error: "Clip not found" });
  if (!job.sourcePath || !existsSync(job.sourcePath)) {
    return res.status(409).json({ error: "Source video no longer available; re-run the job" });
  }
  // Fire and forget; client polls job status.
  renderClip(job, clip).catch((e) => {
    clip.status = "error";
    clip.error = e?.message ?? String(e);
    putJob(job);
  });
  res.json({ ok: true, job: toPublic(job) });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(400).json({ error: err?.message ?? "Request failed" });
});

loadPersistedJobs();

app.listen(config.port, () => {
  console.log(`ClipForge server on http://localhost:${config.port}`);
  if (!config.openaiApiKey) {
    console.log("No OPENAI_API_KEY set — UI must supply a key via Settings.");
  }
});
