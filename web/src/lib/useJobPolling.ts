import { useEffect, useRef } from "react";
import { getJob } from "@/lib/api";
import type { Job } from "@/lib/types";

/**
 * Poll a job until it reaches a terminal state.
 * Polls every 1.5s while active; stops on done/error or unmount.
 */
export function useJobPolling(
  jobId: string | null,
  onUpdate: (job: Job) => void
): void {
  const cb = useRef(onUpdate);
  cb.current = onUpdate;

  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      try {
        const job = await getJob(jobId);
        if (!alive) return;
        cb.current(job);
        if (job.stage !== "done" && job.stage !== "error") {
          timer = setTimeout(tick, 1500);
        }
      } catch {
        if (alive) timer = setTimeout(tick, 3000);
      }
    };

    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [jobId]);
}
