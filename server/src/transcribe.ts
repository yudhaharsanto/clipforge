import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createReadStream } from "node:fs";
import OpenAI from "openai";
import { config } from "./config.js";
import { WordStamp } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(__dirname, "..", "python", "transcribe.py");

export interface TranscriptResult {
  text: string;
  language?: string;
  words: WordStamp[];
}

/**
 * Transcribe an audio file locally via faster-whisper (Python).
 * Returns word-level timestamps. No cloud STT / OpenAI dependency.
 */
export function transcribeLocal(
  audioPath: string,
  onLog?: (line: string) => void
): Promise<TranscriptResult> {
  return new Promise((resolve, reject) => {
    const args = [
      SCRIPT,
      audioPath,
      "--model",
      config.whisperModel,
      "--language",
      config.whisperLanguage,
      "--device",
      config.whisperDevice,
    ];

    const tryRun = (bin: string, allowFallback: boolean) => {
      const child = spawn(bin, args, { windowsHide: true });
      let stdout = "";
      let stderrTail: string[] = [];

      child.stdout.on("data", (d) => (stdout += d.toString()));
      child.stderr.on("data", (d) => {
        const text = d.toString();
        for (const line of text.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed) {
            stderrTail.push(trimmed);
            if (stderrTail.length > 40) stderrTail.shift();
            onLog?.(trimmed);
          }
        }
      });

      child.on("error", (err) => {
        // python not found -> try python3 once.
        if (allowFallback && bin === config.pythonBin) {
          tryRun("python3", false);
        } else {
          reject(new Error(`Failed to start transcription (${bin}): ${err.message}`));
        }
      });

      child.on("close", (code) => {
        if (code !== 0) {
          return reject(
            new Error(
              `Transcription failed (exit ${code}): ${stderrTail.slice(-5).join(" | ")}`
            )
          );
        }
        try {
          const parsed = JSON.parse(stdout.trim());
          const words: WordStamp[] = Array.isArray(parsed.words)
            ? parsed.words.map((w: any) => ({
                word: String(w.word ?? "").trim(),
                start: Number(w.start ?? 0),
                end: Number(w.end ?? 0),
              }))
            : [];
          resolve({ text: String(parsed.text ?? ""), language: parsed.language, words });
        } catch (e: any) {
          reject(new Error(`Could not parse transcription output: ${e.message}`));
        }
      });
    };

    tryRun(config.pythonBin, true);
  });
}

/**
 * Transcribe via a cloud OpenAI-compatible API (verbose_json + word
 * timestamps). Uses dedicated TRANSCRIBE_* config, falling back to the chat
 * key/baseUrl passed in.
 */
export async function transcribeApi(
  audioPath: string,
  creds: { apiKey: string; baseUrl?: string; model?: string },
  onLog?: (line: string) => void
): Promise<TranscriptResult> {
  const apiKey = creds.apiKey;
  const baseURL = creds.baseUrl;
  const model = creds.model || config.transcribeApiModel;
  if (!apiKey) throw new Error("No API key available for cloud transcription");

  onLog?.(`Cloud transcription via ${model}`);
  const client = new OpenAI({ apiKey, baseURL });
  const res: any = await client.audio.transcriptions.create({
    file: createReadStream(audioPath) as any,
    model,
    response_format: "verbose_json",
    timestamp_granularities: ["word", "segment"],
  });

  const words: WordStamp[] = Array.isArray(res.words)
    ? res.words.map((w: any) => ({
        word: String(w.word ?? "").trim(),
        start: Number(w.start ?? 0),
        end: Number(w.end ?? 0),
      }))
    : [];
  onLog?.(`Cloud transcription returned ${words.length} words`);
  return { text: String(res.text ?? ""), language: res.language, words };
}
