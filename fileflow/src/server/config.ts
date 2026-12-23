import path from "path";
import fs from "fs";

/** Central server configuration. Everything tunable lives here. */

export const DATA_DIR =
  process.env.FILEFLOW_DATA_DIR || path.join(process.cwd(), "data");

export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const OUT_DIR = path.join(DATA_DIR, "out");
export const JOBS_FILE = path.join(DATA_DIR, "jobs.json");
export const SECRET_FILE = path.join(DATA_DIR, ".secret");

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
  for (const d of [DATA_DIR, UPLOADS_DIR, OUT_DIR]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

/** HMAC secret for signed download links, generated once and persisted. */
export function getSecret(): string {
  ensureDirs();
  if (process.env.FILEFLOW_SECRET) return process.env.FILEFLOW_SECRET;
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
