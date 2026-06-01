import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 8787),
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiBaseUrl: process.env.OPENAI_BASE_URL || undefined,
  model: process.env.OPENAI_MODEL || "",
  // Local transcription via faster-whisper (Python). No cloud STT needed.
  whisperModel: process.env.WHISPER_MODEL || "small",
  whisperLanguage: process.env.WHISPER_LANGUAGE || "auto",
  whisperDevice: process.env.WHISPER_DEVICE || "auto",
  pythonBin: process.env.PYTHON_BIN || "python",
  // Cloud transcription (OpenAI-compatible verbose_json). Used when a job
  // requests transcribeMode="api". Falls back to the chat key/baseUrl when unset.
  transcribeApiKey: process.env.TRANSCRIBE_API_KEY || "",
  transcribeBaseUrl: process.env.TRANSCRIBE_BASE_URL || "",
  transcribeApiModel: process.env.TRANSCRIBE_API_MODEL || "whisper-1",
};

function firstHeader(v?: string | string[]): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
}

export function resolveApiKey(headerKey?: string | string[]): string {
  return firstHeader(headerKey) || config.openaiApiKey;
}

export function resolveBaseUrl(headerUrl?: string | string[]): string | undefined {
  return firstHeader(headerUrl) || config.openaiBaseUrl;
}

export function resolveModel(headerModel?: string | string[]): string {
  return firstHeader(headerModel) || config.model;
}

/** Cloud-transcription credentials: per-request header, else TRANSCRIBE_* env, else chat creds. */
export function resolveTranscribeKey(header?: string | string[], chatKey?: string): string {
  return firstHeader(header) || config.transcribeApiKey || chatKey || "";
}

export function resolveTranscribeBaseUrl(
  header?: string | string[],
  chatBaseUrl?: string
): string | undefined {
  return firstHeader(header) || config.transcribeBaseUrl || chatBaseUrl || config.openaiBaseUrl;
}

export function resolveTranscribeModel(header?: string | string[]): string {
  return firstHeader(header) || config.transcribeApiModel;
}
