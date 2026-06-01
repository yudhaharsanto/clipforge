import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Resolve how to invoke yt-dlp. Prefers the standalone binary on PATH,
 * falls back to `python -m yt_dlp`.
 */
function ytdlpCmd(): { cmd: string; pre: string[] } {
  if (process.env.YTDLP_PATH) return { cmd: process.env.YTDLP_PATH, pre: [] };
  // On Windows the pip console script is yt-dlp.exe on PATH; cross-platform the
  // python module form is the most reliable fallback.
  return { cmd: "yt-dlp", pre: [] };
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Extra args derived from env. `YTDLP_COOKIES_FROM_BROWSER` (e.g. "edge",
 * "chrome", "firefox") or `YTDLP_COOKIES_FILE` (path to a cookies.txt) help get
 * past YouTube's "confirm you're not a bot" checks. Note: cookies-from-browser
 * fails if that browser is currently running and locking its cookie DB.
 */
function cookieArgs(): string[] {
  const browser = process.env.YTDLP_COOKIES_FROM_BROWSER?.trim();
  const file = process.env.YTDLP_COOKIES_FILE?.trim();
  if (file) return ["--cookies", file];
  if (browser) return ["--cookies-from-browser", browser];
  return [];
}

function runYtdlp(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const { cmd, pre } = ytdlpCmd();
    const tryRun = (command: string, fullArgs: string[], allowFallback: boolean) => {
      const child = spawn(command, fullArgs, { windowsHide: true });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d.toString()));
      child.stderr.on("data", (d) => (stderr += d.toString()));
      child.on("error", (err) => {
        if (allowFallback) {
          // Fallback to python module form.
          tryRun("python", ["-m", "yt_dlp", ...args], false);
        } else {
          reject(err);
        }
      });
      child.on("close", (code) => {
        if (code === 0) resolve(stdout);
        else reject(new Error(`yt-dlp exited ${code}: ${stderr.slice(-1500)}`));
      });
    };
    tryRun(cmd, [...pre, ...args], true);
  });
}

export interface UrlMeta {
  title: string;
  durationSec: number;
}

/** Fetch lightweight metadata for a URL without downloading. */
export async function probeUrl(url: string): Promise<UrlMeta> {
  const out = await runYtdlp([
    "--no-playlist",
    ...cookieArgs(),
    "--skip-download",
    "--print",
    "%(title)s\n%(duration)s",
    url,
  ]);
  const [title = "", durStr = "0"] = out.trim().split("\n");
  return {
    title: title.trim() || "Untitled",
    durationSec: Number(durStr) || 0,
  };
}

/**
 * Download a URL to a local mp4. Caps height at 1080 and merges to mp4.
 * Returns the absolute path of the downloaded file.
 */
export async function downloadUrl(opts: {
  url: string;
  outDir: string;
  id: string;
  onLog?: (line: string) => void;
}): Promise<string> {
  await fs.mkdir(opts.outDir, { recursive: true });
  const outTpl = path.join(opts.outDir, `${opts.id}.%(ext)s`);

  await runYtdlp([
    "--no-playlist",
    ...cookieArgs(),
    "--no-part",
    "-f",
    "bv*[height<=1080]+ba/b[height<=1080]/b",
    "--merge-output-format",
    "mp4",
    "-o",
    outTpl,
    opts.url,
  ]);

  // Find the produced file (extension may vary before merge guarantees mp4).
  const files = await fs.readdir(opts.outDir);
  const match = files.find((f) => f.startsWith(`${opts.id}.`));
  if (!match) throw new Error("Download finished but output file not found");
  return path.join(opts.outDir, match);
}
