import { motion } from "framer-motion";
import {
  Search,
  Mic,
  Brain,
  Scissors,
  Crop,
  Captions,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Download,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Job, JobStage } from "@/lib/types";

const STAGES: { id: JobStage; label: string; icon: typeof Search }[] = [
  { id: "downloading", label: "Fetch", icon: Download },
  { id: "probing", label: "Probe", icon: Search },
  { id: "transcribing", label: "Transcribe", icon: Mic },
  { id: "analyzing", label: "Analyze", icon: Brain },
  { id: "cutting", label: "Cut", icon: Scissors },
  { id: "reframing", label: "Reframe", icon: Crop },
  { id: "captioning", label: "Caption", icon: Captions },
];

function stageIndex(stage: JobStage): number {
  const order: JobStage[] = [
    "queued",
    "downloading",
    "probing",
    "transcribing",
    "analyzing",
    "cutting",
    "reframing",
    "captioning",
    "done",
  ];
  return order.indexOf(stage);
}

export function ProcessingTimeline({ job }: { job: Job }) {
  const current = stageIndex(job.stage);
  const isError = job.stage === "error";
  const isDone = job.stage === "done";
  const lastLog = job.logs[job.logs.length - 1];

  return (
    <Card>
      <CardContent className="p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-lg font-semibold">
              {isDone ? "Clips ready" : isError ? "Something went wrong" : "Forging your clips"}
            </p>
            <p className="truncate text-sm text-muted-foreground">{job.filename}</p>
          </div>
          <Badge variant={isError ? "muted" : isDone ? "default" : "accent"}>
            {isError ? (
              <AlertTriangle className="mr-1 size-3" />
            ) : isDone ? (
              <CheckCircle2 className="mr-1 size-3" />
            ) : (
              <Loader2 className="mr-1 size-3 animate-spin" />
            )}
            {job.stage}
          </Badge>
        </div>

        <Progress value={job.progress} />

        <div className="grid grid-cols-4 gap-3 sm:grid-cols-7">
          {STAGES.map((s) => {
            const idx = stageIndex(s.id);
            const active = current === idx && !isDone;
            const complete = current > idx || isDone;
            const Icon = s.icon;
            return (
              <div key={s.id} className="flex flex-col items-center gap-2">
                <motion.div
                  animate={
                    active
                      ? { scale: [1, 1.12, 1], boxShadow: "0 0 24px -4px hsl(270 95% 65% / 0.6)" }
                      : { scale: 1 }
                  }
                  transition={{ repeat: active ? Infinity : 0, duration: 1.4 }}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-xl border transition-colors",
                    complete
                      ? "border-primary bg-primary/15 text-primary"
                      : active
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-border bg-secondary/40 text-muted-foreground"
                  )}
                >
                  {active ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : complete ? (
                    <CheckCircle2 className="size-5" />
                  ) : (
                    <Icon className="size-5" />
                  )}
                </motion.div>
                <span
                  className={cn(
                    "text-[11px]",
                    complete || active ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        {isError ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-rose-300">
            {job.error ?? "Unknown error"}
          </div>
        ) : (
          lastLog && (
            <div className="flex items-center gap-2 rounded-lg bg-secondary/40 px-3 py-2 font-mono text-xs text-muted-foreground">
              <span className="size-1.5 animate-glow-pulse rounded-full bg-primary" />
              {lastLog.message}
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
