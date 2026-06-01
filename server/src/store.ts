import { promises as fs, readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Job, PublicJob } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Job state lives outside the statically-served output dir so sourcePath /
// transcript words are never exposed over /files.
const STATE_DIR = path.resolve(__dirname, "..", "state");

const jobs = new Map<string, Job>();

function jobStatePath(id: string): string {
  return path.join(STATE_DIR, `${id}.json`);
}

/** Persist a job to disk (best effort) so history survives restarts. */
async function persist(job: Job): Promise<void> {
  try {
    await fs.mkdir(STATE_DIR, { recursive: true });
    await fs.writeFile(jobStatePath(job.id), JSON.stringify(job), "utf8");
  } catch (e) {
    console.error(`Failed to persist job ${job.id}:`, e);
  }
}

export function putJob(job: Job): void {
  jobs.set(job.id, job);
  void persist(job);
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export function removeJob(id: string): void {
  jobs.delete(id);
  void fs.rm(jobStatePath(id), { force: true }).catch(() => {});
}

export function allJobs(): Job[] {
  return [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function toPublic(job: Job): PublicJob {
  const { sourcePath, words, ...rest } = job;
  return rest;
}

export function log(job: Job, message: string): void {
  job.logs.push({ ts: Date.now(), stage: job.stage, message });
  if (job.logs.length > 200) job.logs.shift();
  console.log(`[job ${job.id}] ${job.stage}: ${message}`);
}

/**
 * Load persisted jobs from disk on boot. Any job left mid-flight (not done /
 * error) is marked interrupted so the UI doesn't poll it forever.
 */
export function loadPersistedJobs(): void {
  if (!existsSync(STATE_DIR)) return;
  let loaded = 0;
  for (const entry of readdirSync(STATE_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const file = path.join(STATE_DIR, entry.name);
    try {
      const job = JSON.parse(readFileSync(file, "utf8")) as Job;
      if (job.stage !== "done" && job.stage !== "error") {
        job.stage = "error";
        job.error = "Interrupted by server restart";
      }
      jobs.set(job.id, job);
      loaded++;
    } catch {
      /* skip corrupt */
    }
  }
  if (loaded) console.log(`Loaded ${loaded} persisted job(s) from disk`);
}
