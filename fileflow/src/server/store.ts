import fs from "fs";
import { get, list, put } from "@vercel/blob";
import { attachDatabasePool } from "@vercel/functions";
import { JOBS_FILE, POSTGRES_URL, USE_BLOB, USE_POSTGRES, ensureDirs } from "./config";
import type { Job } from "@/lib/types";

/**
 * Job store — supports:
 * 1. PostgreSQL (when DATABASE_URL / DATABASE_URL_POOLED is set)
 * 2. Private Vercel Blob (when BLOB_READ_WRITE_TOKEN is set)
 * 3. Local JSON journal (dev / single-container Docker)
 */

/* ---------- Postgres backend ---------- */

type PgPool = import("pg").Pool;
let pgPool: PgPool | null = null;
let pgInitPromise: Promise<void> | null = null;

async function getPg(): Promise<PgPool> {
  if (!pgPool) {
    const { Pool } = await import("pg");
    pgPool = new Pool({ connectionString: POSTGRES_URL, max: 5 });
    attachDatabasePool(pgPool);
  }
  if (!pgInitPromise) {
    pgInitPromise = pgPool
      .query(
        `CREATE TABLE IF NOT EXISTS fileflow_jobs (
          id TEXT PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL,
          data JSONB NOT NULL
        )`
      )
      .then(() => undefined);
  }
  await pgInitPromise;
  return pgPool;
}

/* ---------- Blob backend ---------- */

function jobBlobKey(id: string) {
  return `jobs/${id}.json`;
}

async function readBlobJob(id: string): Promise<Job | null> {
  try {
    const res = await get(jobBlobKey(id), { access: "private", useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const reader = res.stream.getReader();
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8")) as Job;
  } catch {
    return null;
  }
}

async function writeBlobJob(job: Job) {
  await put(jobBlobKey(job.id), JSON.stringify(job), {
    access: "private",
    allowOverwrite: true,
    contentType: "application/json",
  });
}

/* ---------- Local JSON backend ---------- */

function readAllLocal(): Map<string, Job> {
  try {
    const arr = JSON.parse(fs.readFileSync(JOBS_FILE, "utf8")) as Job[];
    return new Map(arr.map((j) => [j.id, j]));
  } catch {
    return new Map();
  }
}

function persistLocal(jobs: Map<string, Job>) {
  ensureDirs();
  const arr = Array.from(jobs.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 300);
  const tmp = JOBS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(arr));
  fs.renameSync(tmp, JOBS_FILE);
}

/* ---------- Public store interface ---------- */

export async function createJob(job: Job): Promise<void> {
  if (USE_POSTGRES) {
    const pool = await getPg();
    await pool.query(
      `INSERT INTO fileflow_jobs (id, created_at, updated_at, data)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (id) DO UPDATE SET updated_at = EXCLUDED.updated_at, data = EXCLUDED.data`,
      [job.id, job.createdAt, job.updatedAt, JSON.stringify(job)]
    );
    return;
  }
  if (USE_BLOB) {
    await writeBlobJob(job);
    return;
  }
  const jobs = readAllLocal();
  jobs.set(job.id, job);
  persistLocal(jobs);
}

export async function updateJob(id: string, patch: Partial<Job>): Promise<void> {
  const existing = await getJob(id);
  if (!existing) return;
  const updated: Job = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (USE_POSTGRES) {
    const pool = await getPg();
    await pool.query(
      `UPDATE fileflow_jobs SET updated_at = $2, data = $3::jsonb WHERE id = $1`,
      [id, updated.updatedAt, JSON.stringify(updated)]
    );
    return;
  }
  if (USE_BLOB) {
    await writeBlobJob(updated);
    return;
  }
  const jobs = readAllLocal();
  jobs.set(id, updated);
  persistLocal(jobs);
}

export async function getJob(id: string): Promise<Job | null> {
  if (USE_POSTGRES) {
    const pool = await getPg();
    const res = await pool.query<{ data: Job }>(`SELECT data FROM fileflow_jobs WHERE id = $1`, [id]);
    return res.rows[0]?.data ?? null;
  }
  if (USE_BLOB) {
    return readBlobJob(id);
  }
  return readAllLocal().get(id) ?? null;
}

export async function listJobs(limit = 60): Promise<Job[]> {
  if (USE_POSTGRES) {
    const pool = await getPg();
    const res = await pool.query<{ data: Job }>(
      `SELECT data FROM fileflow_jobs ORDER BY created_at DESC LIMIT $1`,
      [limit]
    );
    return res.rows.map((r) => r.data);
  }
  if (USE_BLOB) {
    const { blobs } = await list({ prefix: "jobs/", limit: 200 });
    const recent = blobs
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
      .slice(0, limit);
    const loaded = await Promise.all(
      recent.map((b) => readBlobJob(b.pathname.replace(/^jobs\//, "").replace(/\.json$/, "")))
    );
    return loaded
      .filter((j): j is Job => j !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return Array.from(readAllLocal().values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export async function flush(): Promise<void> {
  if (!USE_POSTGRES && !USE_BLOB) {
    persistLocal(readAllLocal());
  }
}
