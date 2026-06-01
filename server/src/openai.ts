import OpenAI from "openai";
import { config } from "./config.js";
import { ViralMoment, WordStamp } from "./types.js";
import { nanoid } from "nanoid";

export function makeClient(apiKey: string, baseUrl?: string): OpenAI {
  return new OpenAI({ apiKey, baseURL: baseUrl || config.openaiBaseUrl });
}

/** List chat-capable models from the provider, newest first. */
export async function listModels(client: OpenAI): Promise<string[]> {
  const res = await client.models.list();
  const ids = res.data.map((m) => m.id);
  // Surface chat-relevant models first, but return everything so custom
  // gateways (OpenRouter, local LLMs, Azure) still expose their names.
  const preferred = ids
    .filter((id) => /gpt|o\d|chat|llama|mistral|qwen|claude|gemini|deepseek|minimax|glm/i.test(id))
    .sort((a, b) => a.localeCompare(b));
  const rest = ids.filter((id) => !preferred.includes(id)).sort((a, b) => a.localeCompare(b));
  return [...preferred, ...rest];
}

/**
 * Ask the model to find high-potential vertical-clip moments from a timestamped
 * transcript. Returns 3-12 moments, each 15-60s, ranked by viral score.
 */
export async function detectViralMoments(
  client: OpenAI,
  opts: {
    words: WordStamp[];
    duration: number;
    minSec?: number;
    maxSec?: number;
    maxClips?: number;
    model?: string;
  }
): Promise<ViralMoment[]> {
  const minSec = opts.minSec ?? 15;
  const maxSec = opts.maxSec ?? 60;
  const maxClips = opts.maxClips ?? 8;

  // Build a compact timestamped transcript (sentence-ish chunks) to save tokens.
  const lines: string[] = [];
  let buf: WordStamp[] = [];
  const flush = () => {
    if (!buf.length) return;
    const start = buf[0].start;
    const text = buf.map((w) => w.word).join(" ");
    lines.push(`[${start.toFixed(1)}] ${text}`);
    buf = [];
  };
  for (const w of opts.words) {
    buf.push(w);
    if (/[.!?]$/.test(w.word) || buf.length >= 18) flush();
  }
  flush();
  const transcript = lines.join("\n").slice(0, 60000);

  const sys = `You are ClipForge, an expert short-form video editor who finds the most viral 9:16 moments inside long videos.
Pick self-contained moments that hook in the first 2 seconds, carry emotional or informational payoff, and end on a strong beat.
Rules:
- Each clip MUST be between ${minSec} and ${maxSec} seconds long.
- start/end are in SECONDS and must fall inside the transcript timeline (0 to ${opts.duration.toFixed(
    0
  )}).
- Return up to ${maxClips} moments, ranked best-first.
- "hook" is a punchy on-screen caption (max 7 words, no period).
- "title" is a filename-friendly headline (max 8 words).
- "score" is 0-100 viral potential; be discerning, don't give everything 90+.
- "tags" are 2-4 lowercase topical tags.
- Prefer variety of topics over near-duplicate clips.`;

  const user = `Transcript (timestamps in seconds):\n${transcript}

Return ONLY a JSON object of this exact shape (no markdown, no commentary):
{"moments":[{"title":"string","hook":"string","start":number,"end":number,"score":number,"reason":"string","tags":["string"]}]}`;

  const model = opts.model || config.model;
  if (!model) {
    throw new Error(
      "No model selected. Open Settings, load models, and pick one (e.g. a model from your gateway)."
    );
  }

  const raw = await chatJson(client, model, sys, user);
  const parsed = parseLooseJson(raw);

  const moments: ViralMoment[] = (parsed.moments ?? [])
    .map((m): ViralMoment => {
      const start = Math.max(0, Number(m.start) || 0);
      let end = Math.min(opts.duration, Number(m.end) || start + minSec);
      if (end - start < minSec) end = Math.min(opts.duration, start + minSec);
      if (end - start > maxSec) end = start + maxSec;
      const transcriptSlice = sliceTranscript(opts.words, start, end);
      return {
        id: nanoid(8),
        title: String(m.title ?? "Untitled").slice(0, 80),
        hook: String(m.hook ?? "").slice(0, 60),
        start,
        end,
        score: Math.max(0, Math.min(100, Math.round(Number(m.score) || 0))),
        reason: String(m.reason ?? "").slice(0, 300),
        tags: Array.isArray(m.tags) ? m.tags.map((t: any) => String(t)).slice(0, 4) : [],
        transcript: transcriptSlice,
      };
    })
    .filter((m) => m.end > m.start)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxClips);

  return moments;
}

function sliceTranscript(words: WordStamp[], start: number, end: number): string {
  return words
    .filter((w) => w.end > start && w.start < end)
    .map((w) => w.word)
    .join(" ")
    .slice(0, 1000);
}

/**
 * Call chat completions asking for JSON. Tries json_object response_format
 * first; if the provider/model rejects it, retries as a plain completion.
 * Returns the raw assistant text.
 */
async function chatJson(
  client: OpenAI,
  model: string,
  sys: string,
  user: string
): Promise<string> {
  const messages = [
    { role: "system" as const, content: sys },
    { role: "user" as const, content: user },
  ];
  try {
    const c = await client.chat.completions.create({
      model,
      temperature: 0.6,
      messages,
      response_format: { type: "json_object" },
    });
    return c.choices[0]?.message?.content ?? "";
  } catch (err: any) {
    // Some gateways/models don't support response_format. Retry plain.
    const status = err?.status ?? err?.response?.status;
    if (status && status !== 400 && status !== 404 && status !== 422) throw err;
    const c = await client.chat.completions.create({ model, temperature: 0.6, messages });
    return c.choices[0]?.message?.content ?? "";
  }
}

/**
 * Parse JSON that may be wrapped in ```json fences or surrounded by prose.
 * Falls back to extracting the first balanced {...} block.
 */
function parseLooseJson(raw: string): { moments?: any[] } {
  if (!raw) return {};
  let text = raw.trim();
  // Strip markdown code fences.
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  try {
    return JSON.parse(text);
  } catch {
    /* fall through */
  }
  // Extract first {...} balanced block.
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      /* ignore */
    }
  }
  return {};
}
