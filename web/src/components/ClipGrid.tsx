import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, SortDesc } from "lucide-react";
import { ClipCard } from "./ClipCard";
import { ClipModal } from "./ClipModal";
import { Button } from "@/components/ui/button";
import { rerenderClip } from "@/lib/api";
import type { Clip, Job } from "@/lib/types";

export function ClipGrid({ job, onJobUpdate }: { job: Job; onJobUpdate?: (j: Job) => void }) {
  const [active, setActive] = useState<Clip | null>(null);
  const [sortByScore, setSortByScore] = useState(true);

  const clips = [...job.clips].sort((a, b) =>
    sortByScore ? b.score - a.score : a.start - b.start
  );

  const readyCount = job.clips.filter((c) => c.status === "ready").length;

  const retry = async (clip: Clip) => {
    try {
      const updated = await rerenderClip(job.id, clip.id);
      onJobUpdate?.(updated);
    } catch (e) {
      // best effort; polling will reflect the clip status
      console.error(e);
    }
  };

  if (!job.clips.length) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="size-5 text-primary" />
          <h2 className="font-display text-xl font-bold">
            {job.clips.length} clips{" "}
            <span className="text-sm font-normal text-muted-foreground">
              · {readyCount} ready
            </span>
          </h2>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setSortByScore((s) => !s)}>
          <SortDesc className="size-4" />
          {sortByScore ? "By score" : "By timeline"}
        </Button>
      </div>

      <motion.div
        layout
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        {clips.map((clip, i) => (
          <ClipCard
            key={clip.id}
            clip={clip}
            index={i}
            aspect={job.aspect}
            onOpen={setActive}
            onRetry={retry}
          />
        ))}
      </motion.div>

      <ClipModal clip={active} aspect={job.aspect} onClose={() => setActive(null)} />
    </div>
  );
}
