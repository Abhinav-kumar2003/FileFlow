import { randomBytes, createHmac, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { UPLOADS_DIR, OUT_DIR, TTL_HOURS, getSecret } from "./config";
import type { FileMeta } from "@/lib/types";

/**
 * File storage. Every user file gets a random id; ids are validated before any
 * filesystem use, so path traversal is impossible. Downloads always stream
 * through signed, expiring links — no raw filesystem paths are ever exposed.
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

/* ---------- uploads ---------- */

export function saveUpload(meta: Omit<FileMeta, "id" | "createdAt">, buf: Buffer): FileMeta {
  const id = newId();
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  fs.writeFileSync(dataPath(UPLOADS_DIR, id), buf);
  fs.writeFileSync(metaPath(UPLOADS_DIR, id), JSON.stringify(file));
  return file;
}

export function getUpload(id: string): FileMeta | null {
  try {
    assertId(id);
    return JSON.parse(fs.readFileSync(metaPath(UPLOADS_DIR, id), "utf8")) as FileMeta;
  } catch {
    return null;
  }
}

export function readUpload(id: string): Buffer {
  assertId(id);
  return fs.readFileSync(dataPath(UPLOADS_DIR, id));
}

export function uploadPath(id: string): string {
  assertId(id);
  return dataPath(UPLOADS_DIR, id);
}

/* ---------- outputs ---------- */

export function saveOutput(meta: Omit<FileMeta, "id" | "createdAt">, buf: Buffer): FileMeta {
  const id = newId();
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  fs.writeFileSync(dataPath(OUT_DIR, id), buf);
  fs.writeFileSync(metaPath(OUT_DIR, id), JSON.stringify(file));
  return file;
}

export function saveOutputFile(meta: Omit<FileMeta, "id" | "createdAt">, srcFile: string): FileMeta {
  const id = newId();
  const file: FileMeta = { ...meta, id, createdAt: new Date().toISOString() };
  fs.copyFileSync(srcFile, dataPath(OUT_DIR, id));
  fs.writeFileSync(metaPath(OUT_DIR, id), JSON.stringify(file));
  return file;
}

export function getOutput(id: string): FileMeta | null {
  try {
    assertId(id);
    return JSON.parse(fs.readFileSync(metaPath(OUT_DIR, id), "utf8")) as FileMeta;
  } catch {
    return null;
  }
}

export function outputPath(id: string): string {
  assertId(id);
  return dataPath(OUT_DIR, id);
}

export function readOutput(id: string): Buffer {
  assertId(id);
  return fs.readFileSync(dataPath(OUT_DIR, id));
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

function deleteOne(dir: string, id: string) {
  for (const p of [dataPath(dir, id), metaPath(dir, id)]) {
    try {
      fs.rmSync(p, { force: true });
    } catch {
      /* already gone */
    }
  }
}

export function deleteFileEverywhere(id: string) {
  deleteOne(UPLOADS_DIR, id);
  deleteOne(OUT_DIR, id);
}

const TTL_MS = TTL_HOURS * 3600_000;

export function cleanupExpired(): { files: number } {
  let files = 0;
  const now = Date.now();
  for (const dir of [UPLOADS_DIR, OUT_DIR]) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const n of names) {
      if (!n.endsWith(".json")) continue;
      try {
        const full = path.join(dir, n);
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > TTL_MS) {
          deleteOne(dir, n.replace(/\.json$/, ""));
          files++;
        }
      } catch {
        /* ignore */
      }
    }
  }
  return { files };
}
