import fs from "fs";
import { JOBS_FILE, ensureDirs } from "./config";
import type { Job } from "@/lib/types";

/**
 * Job store — read-through / write-through to a JSON journal with atomic
 * replaces. No cached state, so it is correct across route bundles in dev,
 * across workers in production, and survives restarts. In a multi-instance
 * deployment this is the seam for PostgreSQL/Prisma or BullMQ/Redis.
 */

function readAll(): Map<string, Job> {
  try {
    // always parse fresh: the journal is small, and polling clients may hit
    // this from different route bundles/processes — no stale caches.
    const arr = JSON.parse(fs.readFileSync(JOBS_FILE, "utf8")) as Job[];
    return new Map(arr.map((j) => [j.id, j]));
  } catch {
    return new Map();
  }
}

function persistNow(jobs: Map<string, Job>) {
  ensureDirs();
  const arr = Array.from(jobs.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 300);
  const tmp = JOBS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(arr));
  fs.renameSync(tmp, JOBS_FILE);
}

export function createJob(job: Job) {
  const jobs = readAll();
  jobs.set(job.id, job);
  persistNow(jobs);
}

export function updateJob(id: string, patch: Partial<Job>) {
  const jobs = readAll();
  const j = jobs.get(id);
  if (!j) return;
  Object.assign(j, patch, { updatedAt: new Date().toISOString() });
  persistNow(jobs);
}

export function getJob(id: string): Job | null {
  return readAll().get(id) ?? null;
}

export function listJobs(limit = 60): Job[] {
  return Array.from(readAll().values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export function flush() {
  persistNow(readAll());
}
