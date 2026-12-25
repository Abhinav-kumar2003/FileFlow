import path from "path";
import os from "os";
import fs from "fs";

/** Central server configuration. Everything tunable lives here. */

export const USE_BLOB = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const pgUrl = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || "";
export const USE_POSTGRES = /^postgres(ql)?:\/\//i.test(pgUrl);
export const POSTGRES_URL = pgUrl;

export const DATA_DIR =
  process.env.FILEFLOW_DATA_DIR ||
  (process.env.VERCEL ? path.join(os.tmpdir(), "fileflow-data") : path.join(process.cwd(), "data"));

export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const OUT_DIR = path.join(DATA_DIR, "out");
export const JOBS_FILE = path.join(DATA_DIR, "jobs.json");
export const SECRET_FILE = path.join(DATA_DIR, ".secret");
export const CACHE_DIR = path.join(os.tmpdir(), "fileflow-cache");
export const CACHE_UPLOADS_DIR = path.join(CACHE_DIR, "uploads");

export const MAX_UPLOAD_MB = Number(process.env.FILEFLOW_MAX_UPLOAD_MB || 100);
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/** temporary files are deleted after this many hours */
export const TTL_HOURS = Number(process.env.FILEFLOW_TTL_HOURS || 2);

/** how many jobs may run at once */
export const MAX_CONCURRENT_JOBS = Number(process.env.FILEFLOW_MAX_JOBS || 2);

/** hard timeout for one job (ms) — kills runaway conversions */
export const JOB_TIMEOUT_MS = Number(process.env.FILEFLOW_JOB_TIMEOUT_MS || 10 * 60 * 1000);

export const PYTHON_BIN = process.env.FILEFLOW_PYTHON || "python3";

export function ensureDirs() {
  for (const d of [DATA_DIR, UPLOADS_DIR, OUT_DIR, CACHE_UPLOADS_DIR]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

/** HMAC secret for signed download links, generated once and persisted. */
export function getSecret(): string {
  if (process.env.FILEFLOW_SECRET) return process.env.FILEFLOW_SECRET;
  ensureDirs();
  const crypto = require("crypto") as typeof import("crypto");
  try {
    return fs.readFileSync(SECRET_FILE, "utf8").trim();
  } catch {
    const s = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
    return s;
  }
}

export const EXTERNAL_BINARIES = {
  ffmpeg: process.env.FFMPEG_PATH || "ffmpeg",
  ffprobe: process.env.FFPROBE_PATH || "ffprobe",
  soffice: process.env.SOFFICE_PATH || "soffice",
  tesseract: process.env.TESSERACT_PATH || "tesseract",
};
