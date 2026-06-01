import { motion } from "framer-motion";
import { Play, Download, Loader2, AlertTriangle, Flame, Clock, RotateCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn, formatTime, scoreColor } from "@/lib/utils";
import type { Aspect, Clip } from "@/lib/types";

interface Props {
  clip: Clip;
  index: number;
  aspect: Aspect;
  onOpen: (clip: Clip) => void;
  onRetry?: (clip: Clip) => void;
}

export function ClipCard({ clip, index, aspect, onOpen, onRetry }: Props) {
  const ready = clip.status === "ready";
  const rendering = clip.status === "rendering" || clip.status === "pending";
  const errored = clip.status === "error";

  const aspectClass =
    aspect === "9:16" ? "aspect-[9/16]" : aspect === "1:1" ? "aspect-square" : "aspect-video";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="group relative overflow-hidden rounded-2xl glass"
    >
      {/* poster / preview area */}
      <button
        onClick={() => ready && onOpen(clip)}
        className={cn("relative block w-full overflow-hidden bg-black/40", aspectClass)}
        disabled={!ready}
      >
        {clip.poster ? (
          <img
            src={clip.poster}
            alt={clip.title}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            {rendering ? (
              <Loader2 className="size-8 animate-spin text-primary" />
            ) : errored ? (
              <AlertTriangle className="size-8 text-rose-400" />
            ) : null}
          </div>
        )}

        {/* score chip */}
        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 backdrop-blur">
          <Flame className={cn("size-3.5", scoreColor(clip.score))} />
          <span className={cn("text-xs font-bold", scoreColor(clip.score))}>{clip.score}</span>
        </div>
        <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-xs text-white/90 backdrop-blur">
          <Clock className="size-3" />
          {formatTime(clip.durationSec)}
        </div>

        {/* hover play */}
        {ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100">
            <div className="flex size-14 items-center justify-center rounded-full bg-white/20 backdrop-blur-md">
              <Play className="size-6 translate-x-0.5 fill-white text-white" />
            </div>
          </div>
        )}

        {/* hook overlay text */}
        {clip.hook && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2">
            <p className="line-clamp-2 text-center text-sm font-extrabold uppercase leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
              {clip.hook}
            </p>
          </div>
        )}
      </button>

      {/* meta */}
      <div className="space-y-2 p-3">
        <p className="line-clamp-1 text-sm font-semibold">{clip.title}</p>
        <div className="flex flex-wrap gap-1">
          {clip.tags.slice(0, 3).map((t) => (
            <Badge key={t} variant="muted" className="px-1.5 py-0 text-[10px]">
              #{t}
            </Badge>
          ))}
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-muted-foreground">
            {formatTime(clip.start)} → {formatTime(clip.end)}
          </span>
          {ready && clip.file && (
            <a
              href={clip.file}
              download={`${clip.title.replace(/[^\w]+/g, "_")}.mp4`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-primary hover:bg-primary/10"
            >
              <Download className="size-3.5" /> Save
            </a>
          )}
          {rendering && (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> rendering
            </span>
          )}
          {errored && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRetry?.(clip);
              }}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
              title={clip.error || "Render failed"}
            >
              <RotateCw className="size-3.5" /> Retry
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
