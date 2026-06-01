import type { Job } from "./types";

const KEY_STORAGE = "clipforge.openai.key";
const BASEURL_STORAGE = "clipforge.openai.baseurl";
const MODEL_STORAGE = "clipforge.openai.model";
const T_KEY_STORAGE = "clipforge.transcribe.key";
const T_BASEURL_STORAGE = "clipforge.transcribe.baseurl";
const T_MODEL_STORAGE = "clipforge.transcribe.model";

export function getStoredKey(): string {
  return localStorage.getItem(KEY_STORAGE) ?? "";
}
export function setStoredKey(key: string): void {
  if (key) localStorage.setItem(KEY_STORAGE, key);
  else localStorage.removeItem(KEY_STORAGE);
}

export function getStoredBaseUrl(): string {
  return localStorage.getItem(BASEURL_STORAGE) ?? "";
}
export function setStoredBaseUrl(url: string): void {
  if (url) localStorage.setItem(BASEURL_STORAGE, url);
  else localStorage.removeItem(BASEURL_STORAGE);
}

export function getStoredModel(): string {
  return localStorage.getItem(MODEL_STORAGE) ?? "";
}
export function setStoredModel(model: string): void {
  if (model) localStorage.setItem(MODEL_STORAGE, model);
  else localStorage.removeItem(MODEL_STORAGE);
}

// Optional dedicated cloud-transcription (Whisper) credentials.
export function getStoredTranscribeKey(): string {
  return localStorage.getItem(T_KEY_STORAGE) ?? "";
}
export function setStoredTranscribeKey(v: string): void {
  if (v) localStorage.setItem(T_KEY_STORAGE, v);
  else localStorage.removeItem(T_KEY_STORAGE);
}
export function getStoredTranscribeBaseUrl(): string {
  return localStorage.getItem(T_BASEURL_STORAGE) ?? "";
}
export function setStoredTranscribeBaseUrl(v: string): void {
  if (v) localStorage.setItem(T_BASEURL_STORAGE, v);
  else localStorage.removeItem(T_BASEURL_STORAGE);
}
export function getStoredTranscribeModel(): string {
  return localStorage.getItem(T_MODEL_STORAGE) ?? "";
}
export function setStoredTranscribeModel(v: string): void {
  if (v) localStorage.setItem(T_MODEL_STORAGE, v);
  else localStorage.removeItem(T_MODEL_STORAGE);
}

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  const key = getStoredKey();
  const base = getStoredBaseUrl();
  const model = getStoredModel();
  if (key) h["x-openai-key"] = key;
  if (base) h["x-openai-base-url"] = base;
  if (model) h["x-openai-model"] = model;
  const tKey = getStoredTranscribeKey();
  const tBase = getStoredTranscribeBaseUrl();
  const tModel = getStoredTranscribeModel();
  if (tKey) h["x-transcribe-key"] = tKey;
  if (tBase) h["x-transcribe-base-url"] = tBase;
  if (tModel) h["x-transcribe-model"] = tModel;
  return h;
}

export interface Health {
  ok: boolean;
  hasServerKey: boolean;
  model: string | null;
  baseUrl?: string | null;
  transcription?: string;
  whisperModel?: string;
  fonts?: string[];
}

export async function getHealth(): Promise<Health> {
  const r = await fetch("/api/health");
  if (!r.ok) throw new Error("Server unreachable");
  return r.json();
}

export async function fetchModels(): Promise<{ models: string[]; default: string }> {
  const r = await fetch("/api/models", { headers: authHeaders() });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Failed to load models");
  return data;
}

export interface JobOptions {
  aspect: string;
  captionPreset: string;
  font: string;
  captionPosition: number;
  transcribeMode: string;
  titleCard: boolean;
  outro: boolean;
  watermark: boolean;
  watermarkType: string;
  watermarkText: string;
  watermarkLogoPath: string;
  watermarkPosition: string;
  watermarkOpacity: number;
  watermarkScale: number;
}

function appendOptions(form: FormData, o: JobOptions): void {
  form.append("aspect", o.aspect);
  form.append("captionPreset", o.captionPreset);
  form.append("font", o.font);
  form.append("captionPosition", String(o.captionPosition));
  form.append("transcribeMode", o.transcribeMode);
  form.append("titleCard", String(o.titleCard));
  form.append("outro", String(o.outro));
  form.append("watermark", String(o.watermark));
  form.append("watermarkType", o.watermarkType);
  form.append("watermarkText", o.watermarkText);
  form.append("watermarkLogoPath", o.watermarkLogoPath);
  form.append("watermarkPosition", o.watermarkPosition);
  form.append("watermarkOpacity", String(o.watermarkOpacity));
  form.append("watermarkScale", String(o.watermarkScale));
}

export interface CreateJobOpts extends JobOptions {
  file: File;
  onProgress?: (pct: number) => void;
}

export function createJob(opts: CreateJobOpts): Promise<{ id: string; job: Job }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("video", opts.file);
    appendOptions(form, opts);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/jobs");
    for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && opts.onProgress) {
        opts.onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || `Upload failed (${xhr.status})`));
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(form);
  });
}

export async function createUrlJob(
  opts: JobOptions & { url: string }
): Promise<{ id: string; job: Job }> {
  const r = await fetch("/api/jobs/url", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(opts),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "URL ingest failed");
  return data;
}

export async function getJob(id: string): Promise<Job> {
  const r = await fetch(`/api/jobs/${id}`, { headers: authHeaders() });
  if (!r.ok) throw new Error("Job not found");
  const data = await r.json();
  return data.job;
}

export async function listJobs(): Promise<Job[]> {
  const r = await fetch("/api/jobs", { headers: authHeaders() });
  if (!r.ok) return [];
  const data = await r.json();
  return data.jobs ?? [];
}

export async function deleteJob(id: string): Promise<void> {
  await fetch(`/api/jobs/${id}`, { method: "DELETE", headers: authHeaders() });
}

export async function uploadLogo(file: File): Promise<{ path: string; previewUrl: string }> {
  const form = new FormData();
  form.append("logo", file);
  const r = await fetch("/api/uploads/logo", {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Logo upload failed");
  return data;
}

export async function rerenderClip(jobId: string, clipId: string): Promise<Job> {
  const r = await fetch(`/api/jobs/${jobId}/clips/${clipId}/rerender`, {
    method: "POST",
    headers: authHeaders(),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Re-render failed");
  return data.job;
}
