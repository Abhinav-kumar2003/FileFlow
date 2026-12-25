import fs from "fs";
import { run } from "./proc";
import { EXTERNAL_BINARIES } from "./config";
import { runPyJson } from "./processors/util";
import { uploadPath, ensureUploadPath } from "./storage";
import type { FileMeta } from "@/lib/types";

/**
 * Smart file analysis: after upload, probe the file and build a friendly
 * info card + an actionable recommendation.
 */

const IMG_EXTS = new Set(["png", "jpg", "webp", "avif", "gif", "bmp", "tiff", "ico"]);
const AV_EXTS = new Set(["mp3", "wav", "aac", "flac", "ogg", "m4a", "opus", "wma", "aiff", "mp4", "mov", "avi", "mkv", "webm", "wmv", "mpg", "3gp", "ts", "flv"]);
const DOC_EXTS = new Set(["pdf", "docx", "xlsx", "pptx", "odt"]);

export async function probeFile(file: FileMeta): Promise<Record<string, unknown>> {
  const ext = file.ext;
  try {
    await ensureUploadPath(file.id);
    if (IMG_EXTS.has(ext)) {
      const sharp = (await import("sharp")).default;
      const meta = await sharp(uploadPath(file.id), { animated: true }).metadata();
      return {
        width: meta.width,
        height: meta.height,
        format: meta.format,
        animated: meta.pages ? meta.pages > 1 : false,
      };
    }
    if (AV_EXTS.has(ext)) {
      const res = await run(
        EXTERNAL_BINARIES.ffprobe,
        ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", uploadPath(file.id)],
        { timeoutMs: 60_000 }
      );
      const data = JSON.parse(res.stdout);
      const v = (data.streams || []).find((s: { codec_type: string }) => s.codec_type === "video");
      const a = (data.streams || []).find((s: { codec_type: string }) => s.codec_type === "audio");
      const info: Record<string, unknown> = {};
      if (v && v.width) {
        info.width = v.width;
        info.height = v.height;
        info.videoCodec = v.codec_name;
      }
      if (a) info.audioCodec = a.codec_name;
      if (data.format?.duration) {
        info.duration = Math.round(Number(data.format.duration));
      }
      if (data.format?.bit_rate) info.bitrate = Math.round(Number(data.format.bit_rate) / 1000);
      return info;
    }
    if (DOC_EXTS.has(ext)) {
      const res = await runPyJson("docops.py", ["probe", uploadPath(file.id), "--ext", ext], { timeoutMs: 60_000 });
      return res.info as Record<string, unknown>;
    }
  } catch {
    /* probing is best-effort */
  }
  return {};
}

export function buildRecommendation(file: FileMeta, info: Record<string, unknown>): string | null {
  const mb = file.size / 1024 / 1024;
  const kind = info.kind as string | undefined;
  if (file.ext === "pdf") {
    if (info.encrypted) return "This PDF is password protected. You can unlock it (with the password) or convert other files meanwhile.";
    if (mb > 30) return "This PDF is relatively large. Compress it to reduce storage and sharing requirements.";
    if (typeof info.pages === "number" && info.pages > 50) return `A ${info.pages}-page PDF — the AI assistant can summarize it into key points.`;
    return null;
  }
  if (file.ext === "png" && mb > 2) return "PNG files compress well as WebP — typically 60–80% smaller for the same look.";
  if (file.ext === "bmp") return "BMP stores raw pixels — converting to PNG or WebP will shrink it dramatically.";
  if (file.ext === "tiff") return "TIFF is lossless and heavy — convert to JPG for sharing.";
  if (file.ext === "wav" && mb > 10) return "WAV is uncompressed audio. MP3 at 192 kbps will sound nearly identical at ~10× smaller.";
  if (file.ext === "doc" || file.ext === "xls" || file.ext === "ppt") return "Legacy Office format — convert to the modern format (PDF or DOCX/XLSX/PPTX) for best compatibility.";
  if (kind === "docx" && mb > 8) return "This Word document is large — converting to PDF also compresses embedded media.";
  if (mb > 60) return "This file is quite large — processing may take a minute or two.";
  return null;
}
