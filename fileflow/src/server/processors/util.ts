import fs from "fs";
import os from "os";
import path from "path";
import { python } from "../proc";
import { saveOutput, saveOutputFile, uploadPath } from "../storage";
import type { FileMeta } from "@/lib/types";
import type { ProcessorCtx } from "../queue";

/**
 * Shared helpers for every processor: safe output naming, registration of
 * outputs, per-job scratch dirs, python invocation with JSON results, zipping.
 */

export function baseName(file: FileMeta): string {
  const raw = file.name.replace(/\.[^.]+$/, "");
  const clean = raw.replace(/[^\w .-]+/g, " ").trim();
  return (clean || "file").slice(0, 80);
}

export function outName(file: FileMeta, suffix: string, ext: string): string {
  const base = baseName(file);
  return `${base}${suffix ? "-" + suffix : ""}.${ext}`;
}

export async function registerBuffer(
  _ctx: ProcessorCtx,
  buf: Buffer,
  name: string,
  mime: string
): Promise<FileMeta> {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "bin";
  return saveOutput({ name, size: buf.length, ext, mime }, buf);
}

export async function registerFile(
  _ctx: ProcessorCtx,
  filePath: string,
  name: string,
  mime: string
): Promise<FileMeta> {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "bin";
  const stat = fs.statSync(filePath);
  return saveOutputFile({ name, size: stat.size, ext, mime }, filePath);
}

/** Copy an upload into the job scratch dir with its real extension.
 *  Needed because LibreOffice/openpyxl inspect the on-disk extension. */
export function stageInput(ctx: ProcessorCtx, input: FileMeta, dir: string, idx = 0): string {
  const dest = path.join(dir, `in-${idx}-${baseName(input)}.${input.ext}`);
  fs.copyFileSync(uploadPath(input.id), dest);
  return dest;
}

/** per-job scratch dir under /tmp */
export function workdir(ctx: ProcessorCtx): string {
  const dir = path.join(os.tmpdir(), `fileflow-job-${ctx.jobId}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function cleanupWorkdir(ctx: ProcessorCtx) {
  try {
    fs.rmSync(path.join(os.tmpdir(), `fileflow-job-${ctx.jobId}`), { recursive: true, force: true });
  } catch {
    /* noop */
  }
}

/** Run a FileFlow python helper script and parse its JSON result. */
export async function runPyJson(
  script: string,
  args: string[],
  opts: { timeoutMs?: number } = {}
): Promise<Record<string, unknown>> {
  const scriptPath = path.join(process.cwd(), "py", script);
  const res = await python([scriptPath, ...args], { timeoutMs: opts.timeoutMs ?? 300_000 });
  const line = res.stdout.trim().split("\n").filter(Boolean).pop();
  if (!line) {
    throw new Error(
      res.stderr.trim().slice(0, 300) || `Processing script (${script}) produced no result`
    );
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(line);
  } catch {
    throw new Error(
      `Processing script error: ${res.stdout.slice(0, 200)} ${res.stderr.slice(0, 200)}`.trim()
    );
  }
  if (parsed.ok !== true) {
    throw new Error(String(parsed.error || "Processing failed"));
  }
  return parsed;
}

export async function makeZip(
  _ctx: ProcessorCtx,
  entries: Array<{ path: string; name: string }>,
  _zipName: string
): Promise<{ path: string }> {
  const dir = workdir(_ctx);
  const zipPath = path.join(dir, `bundle-${Date.now()}.zip`);
  const args = [zipPath];
  for (const e of entries) {
    args.push(e.path, e.name);
  }
  await runPyJson("zipfiles.py", args);
  return { path: zipPath };
}

export const MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ppt: "application/vnd.ms-powerpoint",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  txt: "text/plain",
  md: "text/markdown",
  html: "text/html",
  rtf: "application/rtf",
  odt: "application/vnd.oasis.opendocument.text",
  json: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  bmp: "image/bmp",
  tiff: "image/tiff",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  flac: "audio/flac",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  opus: "audio/opus",
  wma: "audio/x-ms-wma",
  aiff: "audio/aiff",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  wmv: "video/x-ms-wmv",
  zip: "application/zip",
  srt: "text/plain",
};

export function mimeOf(ext: string): string {
  return MIME[ext] || "application/octet-stream";
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
