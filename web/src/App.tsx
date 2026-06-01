import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Flame, Github, Zap, Plus } from "lucide-react";
import { UploadPanel, type SubmitOptions } from "@/components/UploadPanel";
import { ProcessingTimeline } from "@/components/ProcessingTimeline";
import { ClipGrid } from "@/components/ClipGrid";
import { SettingsDialog } from "@/components/SettingsDialog";
import { HistorySidebar } from "@/components/HistorySidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useJobPolling } from "@/lib/useJobPolling";
import {
  createJob,
  createUrlJob,
  getHealth,
  getJob,
  getStoredKey,
  listJobs,
  deleteJob,
  type Health,
} from "@/lib/api";
import type { Job } from "@/lib/types";

const ACTIVE_KEY = "clipforge.activeJob";

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [submittingUrl, setSubmittingUrl] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Boot: health, job list, and restore the last-open job (survives reload).
  useEffect(() => {
    getHealth().then(setHealth).catch(() => setHealth(null));
    refreshJobs();
    const lastId = localStorage.getItem(ACTIVE_KEY);
    if (lastId) {
      getJob(lastId)
        .then(setJob)
        .catch(() => localStorage.removeItem(ACTIVE_KEY));
    }
  }, []);

  const refreshJobs = () => {
    listJobs()
      .then(setJobs)
      .catch(() => {});
  };

  // Poll active job; when it updates, also refresh the sidebar entry.
  useJobPolling(job && job.stage !== "done" && job.stage !== "error" ? job.id : null, (j) => {
    setJob(j);
    setJobs((prev) => prev.map((p) => (p.id === j.id ? j : p)));
  });

  // Keep the sidebar fresh while any job is running.
  useEffect(() => {
    const anyRunning = jobs.some((j) => j.stage !== "done" && j.stage !== "error");
    if (!anyRunning && !job) return;
    const t = setInterval(refreshJobs, 4000);
    return () => clearInterval(t);
  }, [jobs, job]);

  useEffect(() => {
    if (job) localStorage.setItem(ACTIVE_KEY, job.id);
  }, [job?.id]);

  const hasKey = Boolean(getStoredKey()) || health?.hasServerKey;

  const startJob = async (run: () => Promise<{ job: Job }>) => {
    setError(null);
    if (!hasKey) {
      setError("Add your API key in Settings first.");
      return;
    }
    try {
      const res = await run();
      setJob(res.job);
      setJobs((prev) => [res.job, ...prev.filter((p) => p.id !== res.job.id)]);
    } catch (e: any) {
      setError(e?.message ?? "Failed to start job");
    }
  };

  const handleSubmitFile = async (o: SubmitOptions & { file: File }) => {
    setUploading(true);
    setUploadPct(0);
    await startJob(() =>
      createJob({
        file: o.file,
        aspect: o.aspect,
        captionPreset: o.preset,
        font: o.font,
        captionPosition: o.captionPosition,
        transcribeMode: o.transcribeMode,
        titleCard: o.titleCard,
        outro: o.outro,
        watermark: o.watermark,
        watermarkType: o.watermarkType,
        watermarkText: o.watermarkText,
        watermarkLogoPath: o.watermarkLogoPath,
        watermarkPosition: o.watermarkPosition,
        watermarkOpacity: o.watermarkOpacity,
        watermarkScale: o.watermarkScale,
        onProgress: setUploadPct,
      })
    );
    setUploading(false);
  };

  const handleSubmitUrl = async (o: SubmitOptions & { url: string }) => {
    setSubmittingUrl(true);
    await startJob(() =>
      createUrlJob({
        url: o.url,
        aspect: o.aspect,
        captionPreset: o.preset,
        font: o.font,
        captionPosition: o.captionPosition,
        transcribeMode: o.transcribeMode,
        titleCard: o.titleCard,
        outro: o.outro,
        watermark: o.watermark,
        watermarkType: o.watermarkType,
        watermarkText: o.watermarkText,
        watermarkLogoPath: o.watermarkLogoPath,
        watermarkPosition: o.watermarkPosition,
        watermarkOpacity: o.watermarkOpacity,
        watermarkScale: o.watermarkScale,
      })
    );
    setSubmittingUrl(false);
  };

  const openJob = (id: string) => {
    getJob(id)
      .then(setJob)
      .catch(() => setError("Could not load that job"));
  };

  const removeJob = async (id: string) => {
    await deleteJob(id).catch(() => {});
    setJobs((prev) => prev.filter((p) => p.id !== id));
    if (job?.id === id) newVideo();
  };

  const newVideo = () => {
    setJob(null);
    setError(null);
    localStorage.removeItem(ACTIVE_KEY);
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-background/70 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between gap-2">
          <button onClick={newVideo} className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent shadow-lg shadow-primary/30">
              <Flame className="size-5 text-white" />
            </div>
            <div className="min-w-0 text-left leading-tight">
              <p className="font-display text-lg font-extrabold tracking-tight">ClipForge</p>
              <p className="-mt-0.5 hidden text-[10px] uppercase tracking-widest text-muted-foreground sm:block">
                AI shorts factory
              </p>
            </div>
          </button>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {job && (
              <Button variant="outline" size="sm" onClick={newVideo} className="gap-1.5">
                <Plus className="size-4" /> <span className="hidden sm:inline">New</span>
              </Button>
            )}
            <Button variant="ghost" size="sm" asChild>
              <a
                href="https://github.com/openai/whisper"
                target="_blank"
                rel="noreferrer"
                className="gap-2"
              >
                <Github className="size-4" /> <span className="hidden sm:inline">Docs</span>
              </a>
            </Button>
            <SettingsDialog
              health={health}
              onSaved={() => getHealth().then(setHealth).catch(() => {})}
            />
          </div>
        </div>
      </header>

      <main className="container max-w-7xl py-6 sm:py-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_280px] lg:gap-8">
          {/* Main column */}
          <div className="order-1 space-y-6 sm:space-y-8">
            {!job && (
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4 pt-2 text-center"
              >
                <Badge variant="accent" className="mx-auto gap-1">
                  <Zap className="size-3" /> Local Whisper + your own AI gateway
                </Badge>
                <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                  Turn long videos into <span className="text-gradient">scroll-stopping</span>{" "}
                  shorts
                </h1>
                <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base">
                  Upload a file or paste a URL. ClipForge transcribes locally, finds the most
                  viral moments, reframes to vertical, and burns animated captions.
                </p>
              </motion.section>
            )}

            {error && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-rose-300">
                {error}
              </div>
            )}

            {!job && (
              <UploadPanel
                fonts={health?.fonts}
                onSubmitFile={handleSubmitFile}
                onSubmitUrl={handleSubmitUrl}
                uploading={uploading}
                uploadPct={uploadPct}
                submittingUrl={submittingUrl}
                disabled={!hasKey}
              />
            )}

            {job && (
              <div className="space-y-6 sm:space-y-8">
                <div className="flex items-center justify-between">
                  <Badge variant="muted" className="max-w-full truncate">Job {job.id}</Badge>
                </div>
                <ProcessingTimeline job={job} />
                <ClipGrid
                  job={job}
                  onJobUpdate={(j) => {
                    setJob(j);
                    setJobs((prev) => prev.map((p) => (p.id === j.id ? j : p)));
                  }}
                />
              </div>
            )}
          </div>

          {/* History sidebar */}
          <div className="order-2">
            <HistorySidebar
              jobs={jobs}
              activeId={job?.id ?? null}
              onSelect={openJob}
              onDelete={removeJob}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-white/5 py-6 text-center text-xs text-muted-foreground">
        ClipForge — local-first. Transcription runs on your machine; only the analysis step
        calls your configured AI provider.
      </footer>
    </div>
  );
}
