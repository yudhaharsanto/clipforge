import { motion, AnimatePresence } from "framer-motion";
import { History, Trash2, Loader2, CheckCircle2, AlertTriangle, Film, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Job } from "@/lib/types";

interface Props {
  jobs: Job[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function relTime(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function statusIcon(job: Job) {
  if (job.stage === "done") return <CheckCircle2 className="size-3.5 text-emerald-400" />;
  if (job.stage === "error") return <AlertTriangle className="size-3.5 text-rose-400" />;
  return <Loader2 className="size-3.5 animate-spin text-accent" />;
}

export function HistorySidebar({ jobs, activeId, onSelect, onDelete }: Props) {
  return (
    <aside className="space-y-3 lg:sticky lg:top-20">
      <div className="flex items-center gap-2 px-1">
        <History className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">History</h2>
        <span className="text-xs text-muted-foreground">({jobs.length})</span>
      </div>

      {jobs.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          No jobs yet. Your processed videos show up here and survive page reloads.
        </p>
      ) : (
        <div className="max-h-[40vh] space-y-2 overflow-y-auto pr-1 scrollbar-thin lg:max-h-[calc(100vh-7rem)]">
          <AnimatePresence initial={false}>
            {jobs.map((job) => {
              const ready = job.clips.filter((c) => c.status === "ready").length;
              return (
                <motion.div
                  key={job.id}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  className={cn(
                    "group relative cursor-pointer rounded-xl border p-3 transition-colors",
                    activeId === job.id
                      ? "border-primary bg-primary/10"
                      : "border-border bg-card/40 hover:border-primary/40"
                  )}
                  onClick={() => onSelect(job.id)}
                >
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5">
                      {job.ingest === "url" ? (
                        <Link2 className="size-4 text-muted-foreground" />
                      ) : (
                        <Film className="size-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{job.filename}</p>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                        {statusIcon(job)}
                        <span>
                          {job.stage === "done"
                            ? `${ready} clip${ready === 1 ? "" : "s"}`
                            : job.stage}
                        </span>
                        <span>·</span>
                        <span>{relTime(job.createdAt)}</span>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(job.id);
                      }}
                      className="opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100"
                      title="Delete"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  {job.stage !== "done" && job.stage !== "error" && (
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full bg-gradient-to-r from-primary to-accent transition-all"
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </aside>
  );
}
