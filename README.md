# 🔥 ClipForge

Turn long videos into scroll-stopping vertical shorts. Drop in a podcast, interview, or
webinar — or paste a YouTube link — and ClipForge transcribes it **locally**, uses **your own
AI provider** to hunt for the most viral moments, auto-reframes to 9:16, and burns animated
word-level captions with optional title cards, outros, and watermarks.

Inspired by [OpenShorts](https://github.com/mutonby/openshorts), rebuilt as a focused,
**local-first**, **provider-agnostic** clip generator with a modern
**React + TypeScript + Tailwind + shadcn/ui** interface.

> **Local-first & private.** Your video never leaves your machine for transcription —
> [faster-whisper](https://github.com/SYSTRAN/faster-whisper) runs on your CPU/GPU. The only
> outbound call is the text-only viral-moment analysis to whatever AI endpoint you point it at.

---

## ✨ Features

- **Local transcription** — word-level timestamps from `faster-whisper`. No STT API key, no
  upload of your audio. Pick the model size (`tiny`…`large-v3`) to trade speed for accuracy.
- **Bring your own AI** — point the analysis step at any OpenAI-compatible endpoint (OpenAI,
  Azure, OpenRouter, a local gateway, LM Studio, Ollama). Set a base URL, **load the model
  list**, and pick a model in the UI.
- **AI viral-moment detection** — the model scores and ranks 3–8 self-contained moments, each
  with a reason, virality score (0–100), topical tags, and a punchy on-screen hook.
- **URL ingest** — paste a YouTube / TikTok / Instagram / X / Vimeo link and ClipForge
  downloads it via `yt-dlp`, then runs the same pipeline. Or just upload a file.
- **Word-level captions** — 4 animated presets: **Bold**, **Neon**, **Karaoke**
  (word-by-word fill), and **Minimal**. Choose the font and vertical position.
- **Title card** — an auto-generated, thumbnail-style hook card at the start of each clip so it
  opens with a bang instead of cold.
- **Outro card** — a clean "Follow for more" closing card so clips don't end abruptly.
- **Watermark** — stamp a custom **text** handle, the clip's **AI title**, or an uploaded
  **logo image** in any corner, with adjustable opacity.
- **Live preview** — a phone mock that cycles title → captions → outro and reflects your font,
  position, preset, and watermark choices *before* you render.
- **Smart vertical reframe** — FFmpeg "contain over blurred fill" so nothing gets letterboxed.
  Outputs 9:16 (1080×1920), 1:1 (1080×1080), or 16:9 (1920×1080).
- **History & resume** — every job is saved to disk and shows up in a sidebar that survives
  page reloads. Re-open finished jobs, delete old ones.
- **Per-clip re-render** — if a single clip fails to render, retry just that clip without
  redoing transcription or analysis.
- **Responsive UI** — works on phone, tablet, and desktop.

## 🧱 Stack

| Layer    | Tech                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS 3, shadcn/ui, Framer Motion, lucide-react |
| Backend  | Node + Express, TypeScript, `openai` SDK, Multer                                    |
| Transcription | Python + `faster-whisper` (local, word timestamps)                             |
| Media    | FFmpeg + FFprobe (system install)                                                   |
| AI       | Any OpenAI-compatible chat model (for analysis only)                                |

## 📋 Prerequisites

- **Node.js 18+**
- **Python 3.9+** — for local transcription
- **FFmpeg & FFprobe** on your `PATH` — [download](https://ffmpeg.org/download.html)
- **yt-dlp** — only for URL ingest. `pip install -U yt-dlp` (or set `YTDLP_PATH`).
- An **API key for an OpenAI-compatible chat model** — for the analysis step only. You can use
  OpenAI, or your own gateway / local LLM.

> **YouTube ingest tip:** yt-dlp needs a JavaScript runtime (Deno or Node) on `PATH` for some
> extractors, and YouTube may show a "confirm you're not a bot" check. See
> [URL ingest](#-url-ingest-youtube--social) below.

## 🎙️ Local Whisper setup (one time)

Local transcription is the default and needs a small Python setup:

```bash
cd server
pip install -r python/requirements.txt
```

That installs `faster-whisper`. The first transcription **downloads the model** (e.g. `small`
≈ 150 MB) and caches it; subsequent runs are offline and fast.

Verify it works:

```bash
python python/transcribe.py --help
```

Notes:
- Choose the model with `WHISPER_MODEL` in `.env` (`tiny | base | small | medium | large-v3`).
  Bigger = more accurate but slower and heavier on RAM/VRAM. `small` is a good default.
- `WHISPER_LANGUAGE=auto` detects the language (Indonesian, English, etc. all work). Set a
  specific code like `id` or `en` to skip detection.
- `WHISPER_DEVICE=auto` runs on CPU (`int8`) unless CUDA is available (`float16`).
- If `python` isn't on your `PATH`, set `PYTHON_BIN` (e.g. `py` on Windows, or a venv path).

Prefer a virtual environment:

```bash
cd server
python -m venv .venv
# Windows:  .venv\Scripts\activate     macOS/Linux:  source .venv/bin/activate
pip install -r python/requirements.txt
# then point the server at it:
#   PYTHON_BIN=server/.venv/Scripts/python.exe   (Windows)
#   PYTHON_BIN=server/.venv/bin/python           (macOS/Linux)
```

> Don't want local transcription? You can switch a job to **API mode** instead — see
> [Cloud transcription](#-cloud-transcription-optional).

## 🚀 Quick start

```bash
# 1. Local Whisper deps (one time)
cd server
pip install -r python/requirements.txt

# 2. Backend
npm install
cp .env.example .env        # optional: add OPENAI_API_KEY (or set it later in the UI)
npm start                   # http://localhost:8787

# 3. Frontend (separate terminal)
cd ../web
npm install
npm run dev                 # http://localhost:5175
```

Open **http://localhost:5175**:

1. Click **Settings** (gear icon), paste your AI **API key**.
2. (Optional) set a custom **Base URL** for your provider, then **Load models** and pick one.
3. Save. Drop a video or paste a URL.
4. Tune options — aspect ratio, caption style/font/position, title card, outro, watermark —
   and watch the **live preview** update.
5. Hit **Forge clips** and watch the pipeline run. Download finished clips from the gallery.

> The Vite dev server proxies `/api`, `/files`, and `/uploads` to the backend on port 8787, so
> you only ever browse to the frontend URL.

> **Use `npm start`, not `npm run dev`, for the backend.** `npm run dev` uses `tsx watch`, which
> reloads on file changes and can collide on port 8787 (`EADDRINUSE`).

## 🎬 Production build

```bash
cd web
npm run build               # outputs web/dist
npm run preview             # serve the build locally
```

Serve `web/dist` behind any static host (or your own reverse proxy) and run the backend
separately. Make sure the frontend's `/api`, `/files`, and `/uploads` reach the backend.

## ⚙️ Configuration (`server/.env`)

| Variable                | Default   | Description                                                          |
| ----------------------- | --------- | -------------------------------------------------------------------- |
| `OPENAI_API_KEY`        | _(empty)_ | AI key for analysis. The UI key (`x-openai-key`) overrides it.       |
| `OPENAI_BASE_URL`       | _(unset)_ | OpenAI-compatible endpoint. UI base URL (`x-openai-base-url`) overrides. |
| `OPENAI_MODEL`          | _(empty)_ | Default analysis model. UI model (`x-openai-model`) overrides.       |
| `PORT`                  | `8787`    | Backend HTTP port.                                                   |
| `WHISPER_MODEL`         | `small`   | Local whisper size: `tiny`/`base`/`small`/`medium`/`large-v3`.       |
| `WHISPER_LANGUAGE`      | `auto`    | Language code or `auto` to detect.                                   |
| `WHISPER_DEVICE`        | `auto`    | `auto` / `cpu` / `cuda`.                                             |
| `PYTHON_BIN`            | `python`  | Python interpreter for `transcribe.py`.                              |
| `TRANSCRIBE_API_KEY`    | _(empty)_ | Cloud-transcription key (API mode). Falls back to the AI key.        |
| `TRANSCRIBE_BASE_URL`   | _(unset)_ | Cloud-transcription endpoint. Falls back to the AI base URL.         |
| `TRANSCRIBE_API_MODEL`  | `whisper-1` | Cloud-transcription model (API mode).                              |
| `YTDLP_PATH`            | _(unset)_ | Explicit path to the `yt-dlp` binary.                                |
| `YTDLP_COOKIES_FROM_BROWSER` | _(unset)_ | Browser to pull cookies from for YouTube checks.               |
| `YTDLP_COOKIES_FILE`    | _(unset)_ | Path to a `cookies.txt` for YouTube checks.                          |

> The UI sends `x-openai-*` (and optional `x-transcribe-*`) headers per request, each
> overriding the matching server `.env` value. **No keys are written to disk by the server.**

## 🌐 Cloud transcription (optional)

The default **local** mode needs no key. If you'd rather transcribe via a hosted Whisper API:

1. Open **Settings → Cloud transcription (Whisper API)** and fill in the key, base URL, and
   model — or set `TRANSCRIBE_*` in `.env`.
2. In the upload panel's **Advanced → Transcription**, switch to **API — cloud Whisper**.

> Your endpoint must expose an audio-transcription model (e.g. `whisper-1`). **Most local LLM
> gateways do not** — if yours is chat-only, keep the default local mode.

## 📥 URL ingest (YouTube / social)

Paste a link in the **Paste URL** tab. ClipForge probes it with `yt-dlp`, downloads the source,
and runs the normal pipeline.

- **JavaScript runtime:** some yt-dlp extractors need Deno or Node on `PATH`. If you see
  "No JavaScript runtime", install [Deno](https://deno.land/) and restart the server so it
  inherits the updated `PATH`.
- **"Confirm you're not a bot":** YouTube sometimes gates downloads. Pass cookies via
  `YTDLP_COOKIES_FROM_BROWSER=edge` (close that browser first — it locks the cookie DB) or
  export a `cookies.txt` and set `YTDLP_COOKIES_FILE`.

## 🔌 How it works

```
upload / URL ─▶ ffprobe (duration)
             ─▶ ffmpeg → mono 16k wav
             ─▶ faster-whisper (local) → word timestamps     [or cloud Whisper API]
             ─▶ AI chat model → ranked viral moments (JSON)
             ─▶ per clip: ffmpeg cut + blurred-fill reframe
                          ├▶ ASS word-karaoke captions
                          ├▶ optional logo overlay
                          ├▶ optional title card (intro) + outro card
                          └▶ concat → jpg poster
             ─▶ gallery + downloads
```

The backend keeps an in-memory job store mirrored to disk (in `server/state/`); the frontend
polls `GET /api/jobs/:id` every 1.5s until the job hits `done`/`error`. Jobs interrupted by a
server restart are marked errored on boot.

### API

| Method   | Route                                  | Purpose                                          |
| -------- | -------------------------------------- | ------------------------------------------------ |
| `GET`    | `/api/health`                          | Server status, model, transcription mode, fonts. |
| `GET`    | `/api/models`                          | List models from the (optional custom) provider. |
| `POST`   | `/api/jobs`                            | Multipart `video` upload → starts a job.         |
| `POST`   | `/api/jobs/url`                        | `{ url }` → download via yt-dlp → job.           |
| `GET`    | `/api/jobs`                            | List jobs.                                       |
| `GET`    | `/api/jobs/:id`                        | Job status + clips.                              |
| `DELETE` | `/api/jobs/:id`                        | Delete a job and its rendered files.             |
| `POST`   | `/api/uploads/logo`                    | Upload a watermark logo image.                   |
| `POST`   | `/api/jobs/:id/clips/:clipId/rerender` | Re-render one clip.                              |
| `GET`    | `/files/:id/*`                         | Rendered mp4s and posters.                       |
| `GET`    | `/uploads/*`                           | Uploaded logo previews.                          |

## 🔒 Security notes

- The upload and job endpoints are **unauthenticated** and meant for **single-user, localhost**
  use. **Do not expose this to the public internet** without adding auth, a reverse proxy, and
  rate limiting first.
- Uploads are restricted to `video/*` (2 GB cap); logos to `image/*` (8 MB cap).
- API keys are never written to disk by the server. Job state in `server/state/` deliberately
  excludes source paths from anything served over HTTP.
- Static `/uploads` serves uploaded files by name — fine locally, but a consideration if you
  ever put this behind a network.

## 🛠️ Scripts

**server:** `npm start` · `npm run dev` · `npm run typecheck`
**web:** `npm run dev` · `npm run build` · `npm run preview` · `npm run typecheck`

## 🧯 Troubleshooting

- **`EADDRINUSE` on 8787** — a previous backend is still listening. Kill it, or use `npm start`
  (not `npm run dev`). On Windows:
  `Get-NetTCPConnection -LocalPort 8787 -State Listen | Stop-Process`.
- **"faster-whisper not installed"** — run `pip install -r server/python/requirements.txt`,
  and make sure `PYTHON_BIN` points at that interpreter.
- **Analysis fails / "not a legal HTTP header value"** — the API key has stray/non-ASCII
  characters (e.g. a pasted masked key). Re-paste the full plain-text key.
- **`gpt-4o` 404 on a custom gateway** — that gateway doesn't host that model; use
  **Load models** to pick one it actually serves.
- **Captions look stretched** — fixed: caption canvas now matches the output dimensions.
  Re-render the clip if you have an old one.

## 🗺️ Roadmap

- Face-tracking reframe (instead of center-contain)
- Per-clip caption editor + live re-render
- Multi-language caption translation
- Direct social publishing

## 📄 License

MIT — yours to use, modify, and scale.
