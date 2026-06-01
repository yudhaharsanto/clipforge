import { Download, Flame, Clock, Quote } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn, formatTime, scoreColor } from "@/lib/utils";
import type { Clip, Aspect } from "@/lib/types";

interface Props {
  clip: Clip | null;
  aspect: Aspect;
  onClose: () => void;
}

export function ClipModal({ clip, aspect, onClose }: Props) {
  const aspectClass =
    aspect === "9:16" ? "aspect-[9/16]" : aspect === "1:1" ? "aspect-square" : "aspect-video";

  return (
    <Dialog open={Boolean(clip)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        {clip && (
          <>
            <DialogHeader>
              <DialogTitle className="pr-8">{clip.title}</DialogTitle>
            </DialogHeader>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,260px)_1fr]">
              <div
                className={cn(
                  "mx-auto w-full max-w-[260px] overflow-hidden rounded-xl bg-black",
                  aspectClass
                )}
              >
                {clip.file && (
                  <video
                    src={clip.file}
                    poster={clip.poster}
                    controls
                    autoPlay
                    playsInline
                    className="size-full object-contain"
                  />
                )}
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-lg bg-secondary/50 px-2.5 py-1.5">
                    <Flame className={cn("size-4", scoreColor(clip.score))} />
                    <span className={cn("text-sm font-bold", scoreColor(clip.score))}>
                      {clip.score}
                    </span>
                    <span className="text-xs text-muted-foreground">virality</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg bg-secondary/50 px-2.5 py-1.5 text-sm">
                    <Clock className="size-4 text-muted-foreground" />
                    {formatTime(clip.durationSec)}
                    <span className="text-xs text-muted-foreground">
                      ({formatTime(clip.start)}–{formatTime(clip.end)})
                    </span>
                  </div>
                </div>

                {clip.hook && (
                  <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Hook overlay
                    </p>
                    <p className="font-display text-lg font-extrabold uppercase text-gradient">
                      {clip.hook}
                    </p>
                  </div>
                )}

                {clip.reason && (
                  <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Why it clips
                    </p>
                    <p className="text-sm text-foreground/90">{clip.reason}</p>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {clip.tags.map((t) => (
                    <Badge key={t} variant="accent">
                      #{t}
                    </Badge>
                  ))}
                </div>

                {clip.transcript && (
                  <div className="rounded-lg bg-secondary/40 p-3">
                    <Quote className="mb-1 size-4 text-muted-foreground" />
                    <p className="max-h-32 overflow-auto scrollbar-thin text-sm italic text-foreground/80">
                      {clip.transcript}
                    </p>
                  </div>
                )}

                {clip.file && (
                  <Button variant="gradient" asChild className="w-full">
                    <a
                      href={clip.file}
                      download={`${clip.title.replace(/[^\w]+/g, "_")}.mp4`}
                    >
                      <Download className="size-4" /> Download clip
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
