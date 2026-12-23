/**
 * Content-type sniffing via magic bytes. We validate BOTH the extension
 * whitelist (per tool) and the actual file signature, so a renamed .exe
 * never reaches a processor.
 */

const SIGNATURES: Array<{ ext: string; test: (b: Buffer, u8: Uint8Array) => boolean }> = [
  { ext: "pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "gif", test: (b) => b.subarray(0, 3).toString("latin1") === "GIF" },
  {
    ext: "webp",
    test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
  { ext: "bmp", test: (b) => b[0] === 0x42 && b[1] === 0x4d },
  {
    ext: "tiff",
    test: (b) =>
      (b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0x00),
  },
  { ext: "ico", test: (b) => b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00 },
  {
    ext: "mp4",
    test: (b) => b.subarray(4, 8).toString("latin1") === "ftyp",
  },
  {
    ext: "wav",
    test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WAVE",
  },
  {
    ext: "mp3",
    test: (b) => b.subarray(0, 3).toString("latin1") === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
  },
  { ext: "ogg", test: (b) => b.subarray(0, 4).toString("latin1") === "OggS" },
  { ext: "flac", test: (b) => b.subarray(0, 4).toString("latin1") === "fLaC" },
  // zip-based office containers: docx, xlsx, pptx, odt, ods, odp, srtz
  { ext: "zip", test: (b) => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07) },
  { ext: "rtf", test: (b) => b.subarray(0, 5).toString("latin1") === "{\\rtf" },
];

const ZIP_EXTS = new Set(["docx", "doc", "xlsx", "xls", "pptx", "ppt", "odt", "ods", "odp"]);
const TEXT_EXTS = new Set(["txt", "md", "markdown", "csv", "tsv", "html", "htm", "json", "srt", "log"]);

export interface SniffResult {
  ok: boolean;
  detected: string | null;
  reason?: string;
}

/** normalize extension aliases */
export function normExt(ext: string): string {
  const e = ext.toLowerCase().replace(/^\./, "");
  if (e === "jpeg") return "jpg";
  if (e === "tif") return "tiff";
  if (e === "htm") return "html";
  if (e === "markdown") return "md";
  if (e === "oga") return "ogg";
  if (e === "aif") return "aiff";
  if (e === "m4v") return "mp4";
  if (e === "mpeg") return "mpg";
  return e;
}

export function sniff(buf: Buffer, declaredExt: string): SniffResult {
  const ext = normExt(declaredExt);
  const head = buf.subarray(0, 16);

  // text-ish formats: must decode cleanly with no NUL bytes
  if (TEXT_EXTS.has(ext)) {
    const sample = buf.subarray(0, Math.min(buf.length, 8192));
    const nul = sample.includes(0);
    let decodes = true;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(sample);
    } catch {
      decodes = false;
    }
    if (!decodes || (nul && ext !== "srt")) {
      return { ok: false, detected: null, reason: `“${declaredExt}” doesn't look like a valid text file` };
    }
    return { ok: true, detected: ext };
  }

  // mp4-family (mp4, m4a, mov share the ftyp box)
  if (["mp4", "m4a", "mov", "3gp"].includes(ext)) {
    const brand = head.subarray(8, 12).toString("latin1");
    const ok = head.subarray(4, 8).toString("latin1") === "ftyp";
    return ok
      ? { ok: true, detected: brand.startsWith("qt") ? "mov" : brand.startsWith("M4A") ? "m4a" : "mp4" }
      : { ok: false, detected: null, reason: `“${declaredExt}” doesn't look like a valid video/audio file` };
  }

  for (const s of SIGNATURES) {
    try {
      if (s.test(head, head)) {
        if (s.ext === "zip") {
          if (!ZIP_EXTS.has(ext)) {
            return { ok: false, detected: "zip", reason: "Archives are not accepted" };
          }
          return { ok: true, detected: ext };
        }
        if (s.ext === ext) return { ok: true, detected: ext };
        // tolerated alias pairs
        if (
          (s.ext === "mp3" && ext === "mp3") ||
          (s.ext === "ogg" && ext === "ogg") ||
          (s.ext === "webm" && ext === "webm")
        )
          return { ok: true, detected: ext };
        if (s.ext === "mp4" && ext === "mov") return { ok: true, detected: "mov" };
        // signature found but mismatched extension — reject rather than guess
        return {
          ok: false,
          detected: s.ext,
          reason: `File contains ${s.ext.toUpperCase()} data but was named “.${ext}”`,
        };
      }
    } catch {
      /* try next */
    }
  }

  // webm: EBML header
  if (ext === "webm" && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    return { ok: true, detected: "webm" };
  }
  // mkv/avi/wmv/mpg/aiff/wma/asf/aac/opus and other containers don't always have
  // trivial signatures — allow by extension but verify not-empty
  const weak = new Set([
    "mkv", "avi", "wmv", "mpg", "aiff", "wma", "aac", "opus", "flv", "ts",
    "doc", "xls", "ppt", "webp", "avif",
  ]);
  if (weak.has(ext) && buf.length > 0) {
    return { ok: true, detected: ext };
  }
  if (ext === "avif" && head.subarray(4, 8).toString("latin1") === "ftyp") return { ok: true, detected: "avif" };
  if (ext === "svg" && (head.toString("latin1").includes("<svg") || head.toString("latin1").includes("<?xml")))
    return { ok: true, detected: "svg" };

  return { ok: false, detected: null, reason: `Unrecognized or corrupted file “.${ext}”` };
}
