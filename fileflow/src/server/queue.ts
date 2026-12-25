import { MAX_CONCURRENT_JOBS, JOB_TIMEOUT_MS } from "./config";
import { createJob, updateJob, getJob } from "./store";
import { ensureUploadPath, newId } from "./storage";
import type { Job, FileMeta } from "@/lib/types";
import { PROCESSORS } from "./processors";

/**
 * Background job queue: job ids, states, progress, failure handling, retry
 * and cancellation. Long-running conversions return 202 and continue via
 * waitUntil() on Vercel or in-process in Node/Docker.
 */

interface QueueItem {
  jobId: string;
  cancelRequested: boolean;
  resolve: () => void;
}

const waiting: QueueItem[] = [];
const active = new Map<string, QueueItem>();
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

export async function submitJob(
  tool: string,
  inputs: FileMeta[],
  options: Record<string, unknown>
): Promise<{ job: Job; executionPromise: Promise<void> }> {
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
  await createJob(job);

  let resolve!: () => void;
  const executionPromise = new Promise<void>((res) => {
    resolve = res;
  });

  waiting.push({ jobId: id, cancelRequested: false, resolve });
  pump();
  return { job, executionPromise };
}

export async function requestCancel(jobId: string): Promise<boolean> {
  const j = await getJob(jobId);
  if (!j) return false;
  if (j.state === "queued") {
    const idx = waiting.findIndex((w) => w.jobId === jobId);
    if (idx >= 0) {
      const [removed] = waiting.splice(idx, 1);
      removed.resolve();
    }
    await updateJob(jobId, { state: "cancelled", stage: "Cancelled" });
    return true;
  }
  if (j.state === "processing") {
    const item = active.get(jobId) || waiting.find((w) => w.jobId === jobId);
    if (item) item.cancelRequested = true;
    await updateJob(jobId, { state: "cancelled", stage: "Cancelling…" });
    return true;
  }
  return false;
}

function pump() {
  while (running < MAX_CONCURRENT_JOBS && waiting.length > 0) {
    const item = waiting.shift()!;
    active.set(item.jobId, item);
    running++;
    execute(item)
      .finally(() => {
        active.delete(item.jobId);
        running--;
        item.resolve();
        pump();
      });
  }
}

async function execute(item: QueueItem) {
  const { jobId } = item;
  const job = await getJob(jobId);
  if (!job || job.state === "cancelled") return;
  const processor = PROCESSORS[job.tool];

  // Serialize progress writes so Blob/DB updates never overwrite out of order.
  let writeChain = updateJob(jobId, { state: "processing", progress: 2, stage: "Starting…" });
  const enqueueUpdate = (patch: Partial<Job>) => {
    writeChain = writeChain.then(() => updateJob(jobId, patch)).catch(() => undefined);
    return writeChain;
  };

  let lastCancelCheck = Date.now();
  const pollCancel = () => {
    const now = Date.now();
    if (now - lastCancelCheck > 2000) {
      lastCancelCheck = now;
      getJob(jobId)
        .then((fresh) => {
          if (fresh?.state === "cancelled") item.cancelRequested = true;
        })
        .catch(() => undefined);
    }
    return item.cancelRequested;
  };

  try {
    if (!processor) throw new Error(`No processor registered for tool “${job.tool}”`);
    await Promise.all(job.inputs.map((f) => ensureUploadPath(f.id)));
    const result = await Promise.race([
      processor({
        jobId,
        inputs: job.inputs,
        options: job.options || {},
        setProgress: (pct, stage) => {
          void enqueueUpdate({ progress: Math.max(1, Math.min(99, Math.round(pct))), stage });
        },
        isCancelled: pollCancel,
        signalTimeoutMs: JOB_TIMEOUT_MS,
      }),
      new Promise<never>((_, rej) =>
        setTimeout(() => rej(new Error("Processing timed out — try a smaller file or fewer options.")), JOB_TIMEOUT_MS)
      ),
    ]);
    await writeChain;
    await updateJob(jobId, {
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
    await writeChain;
    const msg = e instanceof Error ? e.message : String(e);
    await updateJob(jobId, {
      state: item.cancelRequested ? "cancelled" : "error",
      stage: item.cancelRequested ? "Cancelled" : "Failed",
      error: item.cancelRequested ? "Cancelled by user" : msg,
    });
  }
}
