import { MAX_CONCURRENT_JOBS, JOB_TIMEOUT_MS } from "./config";
import { createJob, updateJob, getJob } from "./store";
import { newId } from "./storage";
import type { Job, FileMeta } from "@/lib/types";
import { PROCESSORS } from "./processors";

/**
 * In-process background job queue: job ids, states, progress, failure
 * handling, retry and cancellation. Long-running conversions never block
 * an HTTP request — clients poll GET /api/jobs/:id.
 */

interface QueueItem {
  jobId: string;
  cancelRequested: boolean;
}

const waiting: QueueItem[] = [];
let running = 0;

export interface ProcessorCtx {
  jobId: string;
  inputs: FileMeta[];
  options: Record<string, unknown>;
  setProgress: (pct: number, stage: string) => void;
  isCancelled: () => boolean;
  signalTimeoutMs: number;
}

export type Processor = (ctx: ProcessorCtx) => Promise<{
  outputs: FileMeta[];
  message?: string;
}>;

export function submitJob(
  tool: string,
  inputs: FileMeta[],
  options: Record<string, unknown>
): Job {
  const id = newId();
  const job: Job = {
    id,
    tool,
    state: "queued",
    progress: 0,
    stage: "Queued",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    inputs,
    outputs: [],
    options,
  };
  createJob(job);
  waiting.push({ jobId: id, cancelRequested: false });
  pump();
  return job;
}

export function requestCancel(jobId: string): boolean {
  const j = getJob(jobId);
  if (!j) return false;
  if (j.state === "queued") {
    const idx = waiting.findIndex((w) => w.jobId === jobId);
    if (idx >= 0) waiting.splice(idx, 1);
    updateJob(jobId, { state: "cancelled", stage: "Cancelled" });
    return true;
  }
  if (j.state === "processing") {
    const item = waiting.find((w) => w.jobId === jobId);
    if (item) item.cancelRequested = true;
    updateJob(jobId, { stage: "Cancelling…" });
    return true;
  }
  return false;
}

function pump() {
  while (running < MAX_CONCURRENT_JOBS && waiting.length > 0) {
    const item = waiting.shift()!;
    running++;
    execute(item).finally(() => {
      running--;
      pump();
    });
  }
}

async function execute(item: QueueItem) {
  const { jobId } = item;
  const job = getJob(jobId);
  if (!job || job.state === "cancelled") return;
  const processor = PROCESSORS[job.tool];
  updateJob(jobId, { state: "processing", progress: 2, stage: "Starting…" });
  const started = Date.now();
  try {
    if (!processor) throw new Error(`No processor registered for tool “${job.tool}”`);
    const result = await Promise.race([
      processor({
        jobId,
        inputs: job.inputs,
        options: job.options || {},
        setProgress: (pct, stage) => {
          updateJob(jobId, { progress: Math.max(1, Math.min(99, Math.round(pct))), stage });
        },
        isCancelled: () => item.cancelRequested,
        signalTimeoutMs: JOB_TIMEOUT_MS,
      }),
      new Promise<never>((_, rej) =>
        setTimeout(() => rej(new Error("Processing timed out — try a smaller file or fewer options.")), JOB_TIMEOUT_MS)
      ),
    ]);
    updateJob(jobId, {
      state: "done",
      progress: 100,
      stage: "Done",
      outputs: result.outputs.map((f) => ({
        fileId: f.id,
        name: f.name,
        size: f.size,
        ext: f.ext,
        downloadUrl: `/api/files/${f.id}/download`,
        previewUrl: f.ext.match(/^(png|jpg|webp|gif|pdf|mp4|webm|mp3|wav|ogg|m4a|txt|md)$/)
          ? `/api/files/${f.id}/preview`
          : undefined,
      })),
      message: result.message,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    updateJob(jobId, {
      state: item.cancelRequested ? "cancelled" : "error",
      stage: item.cancelRequested ? "Cancelled" : "Failed",
      error: item.cancelRequested ? "Cancelled by user" : msg,
    });
  }
}
