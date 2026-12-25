import { randomBytes, createHmac, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { del, get, list, put } from "@vercel/blob";
import {
  CACHE_UPLOADS_DIR,
  OUT_DIR,
  TTL_HOURS,
  UPLOADS_DIR,
  USE_BLOB,
  ensureDirs,
  getSecret,
} from "./config";
import type { FileMeta } from "@/lib/types";

/**
 * File storage. Supports local disk (dev/Docker) and Private Vercel Blob
 * (stateless multi-instance deployments). Every user file gets a random id;
 * ids are validated before any filesystem or blob key use.
 */

const ID_RE = /^[A-Za-z0-9_-]{10,40}$/;

export function newId(): string {
  return randomBytes(16).toString("base64url");
}

export function assertId(id: string): string {
  if (!ID_RE.test(id)) throw new Error("Invalid file id");
  return id;
}

export function safeName(name: string): string {
  const base = path
    .basename(name)
    .replace(/[^\w .,()&'’\-\[\]]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return (base || "file").slice(0, 120);
}

function metaPath(dir: string, id: string) {
  return path.join(dir, `${id}.json`);
}
function dataPath(dir: string, id: string) {
  return path.join(dir, `${id}.bin`);
}
function uploadBlobKey(id: string, kind: "bin" | "json") {
  return `uploads/${id}.${kind}`;
}
function outputBlobKey(id: string, kind: "bin" | "json") {
  return `outputs/${id}.${kind}`;
}

async function streamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

async function readBlobJson<T>(pathname: string): Promise<T | null> {
  try {
    const res = await get(pathname, { access: "private", useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const buf = await streamToBuffer(res.stream);
    return JSON.parse(buf.toString("utf8")) as T;
  } catch {
    return null;
  }
}

/* ---------- uploads ---------- */

export async function saveUpload(
  meta: Omit<FileMeta, "id" | "createdAt">,
  buf: Buffer,
  existingId?: string
): Promise<FileMeta> {
  ensureDirs();
  const id = existingId ? assertId(existingId) : newId();
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  if (USE_BLOB) {
    fs.writeFileSync(dataPath(CACHE_UPLOADS_DIR, id), buf);
    await Promise.all([
      put(uploadBlobKey(id, "bin"), buf, {
        access: "private",
        allowOverwrite: true,
        contentType: meta.mime || "application/octet-stream",
      }),
      put(uploadBlobKey(id, "json"), JSON.stringify(file), {
        access: "private",
        allowOverwrite: true,
        contentType: "application/json",
      }),
    ]);
    return file;
  }
  fs.writeFileSync(dataPath(UPLOADS_DIR, id), buf);
  fs.writeFileSync(metaPath(UPLOADS_DIR, id), JSON.stringify(file));
  return file;
}

export async function saveUploadMetadataOnly(
  id: string,
  meta: Omit<FileMeta, "id" | "createdAt">
): Promise<FileMeta> {
  assertId(id);
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  if (USE_BLOB) {
    await put(uploadBlobKey(id, "json"), JSON.stringify(file), {
      access: "private",
      allowOverwrite: true,
      contentType: "application/json",
    });
    return file;
  }
  ensureDirs();
  fs.writeFileSync(metaPath(UPLOADS_DIR, id), JSON.stringify(file));
  return file;
}

export async function getUpload(id: string): Promise<FileMeta | null> {
  try {
    assertId(id);
    if (USE_BLOB) return await readBlobJson<FileMeta>(uploadBlobKey(id, "json"));
    return JSON.parse(fs.readFileSync(metaPath(UPLOADS_DIR, id), "utf8")) as FileMeta;
  } catch {
    return null;
  }
}

/** Materializes an upload onto local disk (/tmp cache in Blob mode) for binary tools. */
export async function ensureUploadPath(id: string): Promise<string> {
  assertId(id);
  if (!USE_BLOB) return dataPath(UPLOADS_DIR, id);
  ensureDirs();
  const cached = dataPath(CACHE_UPLOADS_DIR, id);
  if (fs.existsSync(cached)) return cached;
  const res = await get(uploadBlobKey(id, "bin"), { access: "private", useCache: false });
  if (!res || res.statusCode !== 200 || !res.stream) {
    throw new Error("Uploaded file not found or expired.");
  }
  const buf = await streamToBuffer(res.stream);
  fs.writeFileSync(cached, buf);
  return cached;
}

export function readUpload(id: string): Buffer {
  assertId(id);
  return fs.readFileSync(uploadPath(id));
}

export function uploadPath(id: string): string {
  assertId(id);
  return USE_BLOB ? dataPath(CACHE_UPLOADS_DIR, id) : dataPath(UPLOADS_DIR, id);
}

/* ---------- outputs ---------- */

export async function saveOutput(
  meta: Omit<FileMeta, "id" | "createdAt">,
  buf: Buffer
): Promise<FileMeta> {
  ensureDirs();
  const id = newId();
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  if (USE_BLOB) {
    await Promise.all([
      put(outputBlobKey(id, "bin"), buf, {
        access: "private",
        allowOverwrite: true,
        contentType: meta.mime || "application/octet-stream",
      }),
      put(outputBlobKey(id, "json"), JSON.stringify(file), {
        access: "private",
        allowOverwrite: true,
        contentType: "application/json",
      }),
    ]);
    return file;
  }
  fs.writeFileSync(dataPath(OUT_DIR, id), buf);
  fs.writeFileSync(metaPath(OUT_DIR, id), JSON.stringify(file));
  return file;
}

export async function saveOutputFile(
  meta: Omit<FileMeta, "id" | "createdAt">,
  srcFile: string
): Promise<FileMeta> {
  ensureDirs();
  const id = newId();
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  if (USE_BLOB) {
    const stream = fs.createReadStream(srcFile);
    await Promise.all([
      put(outputBlobKey(id, "bin"), stream, {
        access: "private",
        allowOverwrite: true,
        multipart: meta.size > 5 * 1024 * 1024,
        contentType: meta.mime || "application/octet-stream",
      }),
      put(outputBlobKey(id, "json"), JSON.stringify(file), {
        access: "private",
        allowOverwrite: true,
        contentType: "application/json",
      }),
    ]);
    return file;
  }
  fs.copyFileSync(srcFile, dataPath(OUT_DIR, id));
  fs.writeFileSync(metaPath(OUT_DIR, id), JSON.stringify(file));
  return file;
}

export async function getOutput(id: string): Promise<FileMeta | null> {
  try {
    assertId(id);
    if (USE_BLOB) return await readBlobJson<FileMeta>(outputBlobKey(id, "json"));
    return JSON.parse(fs.readFileSync(metaPath(OUT_DIR, id), "utf8")) as FileMeta;
  } catch {
    return null;
  }
}

export async function readOutputStream(id: string): Promise<ReadableStream<Uint8Array> | null> {
  assertId(id);
  if (USE_BLOB) {
    const res = await get(outputBlobKey(id, "bin"), { access: "private", useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    return res.stream;
  }
  const p = dataPath(OUT_DIR, id);
  if (!fs.existsSync(p)) return null;
  return Readable.toWeb(fs.createReadStream(p)) as ReadableStream<Uint8Array>;
}

/* ---------- signed download links ---------- */

export function signDownload(fileId: string, ttlMinutes = 120): string {
  const exp = Date.now() + ttlMinutes * 60_000;
  const mac = createHmac("sha256", getSecret()).update(`${fileId}.${exp}`).digest("base64url");
  return `?exp=${exp}&sig=${mac}`;
}

export function verifyDownload(fileId: string, exp: string, sig: string): boolean {
  const expNum = Number(exp);
  if (!expNum || expNum < Date.now()) return false;
  const expected = createHmac("sha256", getSecret())
    .update(`${fileId}.${expNum}`)
    .digest("base64url");
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  } catch {
    return false;
  }
}

/* ---------- deletion & TTL cleanup ---------- */

function deleteOneLocal(dir: string, id: string) {
  for (const p of [dataPath(dir, id), metaPath(dir, id)]) {
    try {
      fs.rmSync(p, { force: true });
    } catch {
      /* already gone */
    }
  }
}

export async function deleteFileEverywhere(id: string): Promise<void> {
  assertId(id);
  deleteOneLocal(UPLOADS_DIR, id);
  deleteOneLocal(OUT_DIR, id);
  deleteOneLocal(CACHE_UPLOADS_DIR, id);
  if (USE_BLOB) {
    try {
      await del([
        uploadBlobKey(id, "bin"),
        uploadBlobKey(id, "json"),
        outputBlobKey(id, "bin"),
        outputBlobKey(id, "json"),
      ]);
    } catch {
      /* already gone */
    }
  }
}

const TTL_MS = TTL_HOURS * 3600_000;

export async function cleanupExpired(): Promise<{ files: number }> {
  let files = 0;
  const now = Date.now();
  for (const dir of [UPLOADS_DIR, OUT_DIR, CACHE_UPLOADS_DIR]) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const n of names) {
      if (!n.endsWith(".json") && dir !== CACHE_UPLOADS_DIR) continue;
      try {
        const full = path.join(dir, n);
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > TTL_MS) {
          if (dir === CACHE_UPLOADS_DIR) {
            fs.rmSync(full, { force: true });
          } else {
            deleteOneLocal(dir, n.replace(/\.json$/, ""));
          }
          files++;
        }
      } catch {
        /* ignore */
      }
    }
  }
  if (USE_BLOB) {
    for (const prefix of ["uploads/", "outputs/", "jobs/"]) {
      try {
        const { blobs } = await list({ prefix, limit: 500 });
        const expired = blobs
          .filter((b) => now - b.uploadedAt.getTime() > TTL_MS)
          .map((b) => b.pathname);
        if (expired.length > 0) {
          await del(expired);
          files += expired.length;
        }
      } catch {
        /* ignore */
      }
    }
  }
  return { files };
}
