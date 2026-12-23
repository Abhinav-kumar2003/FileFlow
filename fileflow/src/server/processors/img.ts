import sharp from "sharp";
import type { Processor, ProcessorCtx } from "../queue";
import type { FileMeta } from "@/lib/types";
import { uploadPath, readUpload } from "../storage";
import {
  baseName,
  outName,
  registerBuffer,
  runPyJson,
  MIME,
} from "./util";

/** Image processors — Sharp for raster work, PIL for formats Sharp cannot read. */

/** sharp's bundled libvips has no BMP/ICO loader — pre-convert those with PIL. */
async function readImageInput(ctx: ProcessorCtx, input: FileMeta): Promise<Buffer> {
  const buf = readUpload(input.id);
  if (input.ext === "bmp" || input.ext === "ico") {
    const dir = `${process.env.FILEFLOW_DATA_DIR || "data"}/tmp-pil-${ctx.jobId}-${input.id}`;
    const pngPath = `${dir}.png`;
    await runPyJson("imgops.py", ["topng", uploadPath(input.id), pngPath]);
    const { readFileSync, rmSync } = await import("fs");
    const png = readFileSync(pngPath);
    rmSync(pngPath, { force: true });
    return png;
  }
  return buf;
}

const FORMATS: Record<string, { mime: string; opts: (q: number) => Record<string, unknown> }> = {
  png: { mime: "image/png", opts: () => ({ compressionLevel: 9 }) },
  jpg: {
    mime: "image/jpeg",
    opts: (q) => ({ quality: q, mozjpeg: true }),
  },
  webp: { mime: "image/webp", opts: (q) => ({ quality: q }) },
  avif: { mime: "image/avif", opts: (q) => ({ quality: q }) },
  tiff: { mime: "image/tiff", opts: (q) => ({ quality: q }) },
  gif: { mime: "image/gif", opts: () => ({}) },
  bmp: { mime: "image/bmp", opts: () => ({}) },
};

const ALPHA_LESS = new Set(["jpg", "bmp", "gif"]);

async function toFormat(
  buf: Buffer,
  target: string,
  quality: number,
  bg: string,
  svgDensity?: number
): Promise<Buffer> {
  let img = sharp(buf, { density: svgDensity || 96, animated: false });
  const meta = await img.metadata();
  const fmt = FORMATS[target];
  if (!fmt) throw new Error(`Unsupported target format: ${target}`);
  if (ALPHA_LESS.has(target) || (bg !== "keep" && meta.hasAlpha)) {
    const color = bg === "black" ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };
    img = img.flatten({ background: color });
  }
  if (target === "png" && meta.hasAlpha === false && bg === "keep") {
    img = img.png({ compressionLevel: 9 });
  } else if (target === "png") {
    img = img.png({ compressionLevel: 9 });
  } else if (target === "jpg") {
    img = img.jpeg({ quality, mozjpeg: true });
  } else if (target === "webp") {
    img = img.webp({ quality });
  } else if (target === "avif") {
    img = img.avif({ quality });
  } else if (target === "tiff") {
    img = img.tiff({ quality });
  } else if (target === "gif") {
    img = img.gif();
  } else if (target === "bmp") {
    img = img.toFormat("bmp" as unknown as import("sharp").AvailableFormatInfo);
  }
  return img.toBuffer();
}

export const imgProcessors: Record<string, Processor> = {
  "img.convert": async (ctx) => {
    const target = String(ctx.options.format ?? "png");
    const quality = Number(ctx.options.quality ?? 88);
    const bg = String(ctx.options.bg ?? "keep");
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(5 + (idx / ctx.inputs.length) * 80, `Converting ${input.name} (${idx}/${ctx.inputs.length})…`);
      const name = outName(input, "", target);
      if (input.ext === target) {
        // pass-through with a notice
        const buf = await readImageInput(ctx, input);
        outputs.push(await registerBuffer(ctx, buf, outName(input, "copy", target), MIME[target] || "application/octet-stream"));
        continue;
      }
      if (target === "ico") {
        const dir = `${process.env.FILEFLOW_DATA_DIR || "data"}/tmp-ico-${ctx.jobId}-${idx}`;
        const res = await runPyJson("imgops.py", ["toico", uploadPath(input.id), `${dir}.ico`]);
        const { saveOutputFile } = await import("../storage");
        const stat = await import("fs");
        const meta = await registerBuffer(ctx, stat.readFileSync(`${dir}.ico` as string), name, "image/x-icon");
        outputs.push(meta);
        try { stat.rmSync(`${dir}.ico`, { force: true }); } catch { /* noop */ }
        continue;
      }
      const buf = await readImageInput(ctx, input);
      // SVG rasterization: bump density for crisper output
      let svgDensity: number | undefined;
      if (input.ext === "svg") {
        svgDensity = Math.min(600, 96 * Math.max(1, 2000 / 512));
      }
      if (input.ext === "gif" && target !== "gif") {
        // take first frame of animated gif
        const meta = await sharp(buf).metadata();
        void meta;
      }
      const out = await toFormat(buf, target, quality, bg, svgDensity);
      outputs.push(await registerBuffer(ctx, out, name, FORMATS[target].mime));
    }
    return { outputs };
  },

  "img.compress": async (ctx) => {
    const targetKb = Number(ctx.options.targetKb ?? 0) || 0;
    const q = Number(ctx.options.quality ?? 75);
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(5 + (idx / ctx.inputs.length) * 80, `Compressing ${input.name} (${idx}/${ctx.inputs.length})…`);
      if (input.ext === "svg") {
        throw new Error("SVG is a vector format and is already tiny — try Convert image instead.");
      }
      const buf = await readImageInput(ctx, input);
      const origSize = buf.length;
      let outBuf: Buffer;
      let usedQ = q;
      if (targetKb > 0) {
        // binary search the highest quality that fits the target size
        const targetBytes = targetKb * 1024;
        const lossy = ["jpg", "webp", "avif"].includes(input.ext) || input.ext === "jpeg";
        if (!lossy && input.ext !== "png") {
          throw new Error(`Target size compression isn't supported for .${input.ext} — use Convert image.`);
        }
        if (input.ext === "png") {
          // png: try palette-based encoding at various levels
          outBuf = await sharp(buf).png({ compressionLevel: 9, palette: true, quality: Math.min(q, 90) }).toBuffer();
          if (outBuf.length > targetBytes) {
            outBuf = await sharp(buf).resize({ width: 1600, withoutEnlargement: true }).png({ compressionLevel: 9, palette: true, quality: 70 }).toBuffer();
          }
        } else {
          let lo = 5, hi = 95, best = null as Buffer | null, bestQ = 5;
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            const candidate = await encodeSame(buf, input.ext, mid);
            if (candidate.length <= targetBytes) {
              best = candidate; bestQ = mid; lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          if (!best) {
            throw new Error(`Couldn't reach ${targetKb} KB even at minimum quality — try a larger target.`);
          }
          outBuf = best;
          usedQ = bestQ;
        }
      } else {
        outBuf = await encodeSame(buf, input.ext, q);
      }
      if (outBuf.length >= origSize) {
        const passthrough = await registerBuffer(ctx, buf, outName(input, "copy", input.ext), MIME[input.ext] || "application/octet-stream");
        outputs.push(passthrough);
        continue;
      }
      const saved = ((1 - outBuf.length / origSize) * 100).toFixed(0);
      outputs.push(await registerBuffer(ctx, outBuf, outName(input, "min", input.ext), MIME[input.ext] || "application/octet-stream"));
      void usedQ;
      void saved;
    }
    return { outputs, message: `Compressed ${ctx.inputs.length} image(s).` };
  },

  "img.resize": async (ctx) => {
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(5 + (idx / ctx.inputs.length) * 80, `Resizing ${input.name}…`);
      if (input.ext === "svg") throw new Error("SVG scales infinitely — no resizing needed.");
      const buf = await readImageInput(ctx, input);
      let img = sharp(buf);
      const meta = await img.metadata();
      const mode = String(ctx.options.mode ?? "percent");
      const targetExt = meta.hasAlpha ? "png" : input.ext === "png" || input.ext === "webp" ? input.ext : "jpg";
      if (mode === "percent") {
        const pct = Math.min(400, Math.max(5, Number(ctx.options.percent ?? 50))) / 100;
        if (!meta.width || !meta.height) throw new Error(`Can't read dimensions of “${input.name}”.`);
        img = img.resize(Math.max(1, Math.round(meta.width * pct)), Math.max(1, Math.round(meta.height * pct)));
      } else {
        const w = Number(ctx.options.width ?? 0) || undefined;
        const h = Number(ctx.options.height ?? 0) || undefined;
        if (!w && !h) throw new Error("Set a width, a height, or both.");
        const fit = String(ctx.options.fit ?? "inside");
        img = img.resize(w, h, {
          fit: fit === "stretch" ? "fill" : fit === "cover" ? "cover" : "inside",
          withoutEnlargement: fit !== "cover" && fit !== "stretch",
        });
      }
      const out = await encode(img, targetExt, 88);
      const name = outName(input, "resized", targetExt);
      outputs.push(await registerBuffer(ctx, out, name, MIME[targetExt]));
    }
    return { outputs };
  },

  "img.crop": async (ctx) => {
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(5 + (idx / ctx.inputs.length) * 80, `Cropping ${input.name}…`);
      const buf = await readImageInput(ctx, input);
      const img = sharp(buf);
      const meta = await img.metadata();
      if (!meta.width || !meta.height) throw new Error(`Can't read dimensions of “${input.name}”.`);
      const mode = String(ctx.options.mode ?? "percent");
      let img2 = img;
      if (mode === "percent") {
        const t = clampPct(ctx.options.t, 5), r = clampPct(ctx.options.r, 5), b = clampPct(ctx.options.b, 5), l = clampPct(ctx.options.l, 5);
        const left = Math.round(meta.width * (l / 100));
        const top = Math.round(meta.height * (t / 100));
        const width = Math.max(1, meta.width - left - Math.round(meta.width * (r / 100)));
        const height = Math.max(1, meta.height - top - Math.round(meta.height * (b / 100)));
        img2 = img.extract({ left, top, width, height });
      } else {
        const m = String(ctx.options.box ?? "").trim().match(/^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)$/);
        if (!m) throw new Error("Box must be left,top,width,height in pixels.");
        const left = Number(m[1]), top = Number(m[2]), width = Number(m[3]), height = Number(m[4]);
        if (left + width > meta.width || top + height > meta.height) {
          throw new Error(`Box exceeds image size (${meta.width}×${meta.height}).`);
        }
        img2 = img.extract({ left, top, width, height });
      }
      const targetExt = meta.hasAlpha ? "png" : input.ext === "png" || input.ext === "webp" ? input.ext : "jpg";
      const out = await encode(img2, targetExt, 90);
      outputs.push(await registerBuffer(ctx, out, outName(input, "cropped", targetExt), MIME[targetExt]));
    }
    return { outputs };
  },

  "img.rotate": async (ctx) => {
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(5 + (idx / ctx.inputs.length) * 80, `Rotating ${input.name}…`);
      const buf = await readImageInput(ctx, input);
      const meta = await sharp(buf).metadata();
      const op = String(ctx.options.op ?? "90");
      let img = sharp(buf);
      const bg = String(ctx.options.bg ?? "keep");
      if (op === "90") img = img.rotate(90);
      else if (op === "180") img = img.rotate(180);
      else if (op === "270") img = img.rotate(270);
      else if (op === "flipx") img = img.flop();
      else if (op === "flipy") img = img.flip();
      else if (op === "free") {
        const angle = Math.max(-359, Math.min(359, Number(ctx.options.angle ?? 15)));
        const color = bg === "black" ? { r: 0, g: 0, b: 0, alpha: 0 } : bg === "white" ? { r: 255, g: 255, b: 255, alpha: 1 } : { r: 0, g: 0, b: 0, alpha: 0 };
        img = img.rotate(angle, { background: color });
      }
      const hasAlpha = meta.hasAlpha || op === "free" && bg === "keep";
      const targetExt = hasAlpha ? "png" : input.ext === "png" || input.ext === "webp" ? input.ext : "jpg";
      const out = await encode(img, targetExt, 90);
      outputs.push(await registerBuffer(ctx, out, outName(input, "rotated", targetExt), MIME[targetExt]));
    }
    return { outputs };
  },

  "img.removeBg": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(20, "Analyzing background…");
    const dirBase = `${process.env.FILEFLOW_DATA_DIR || "data"}/tmp-bg-${ctx.jobId}`;
    const out = `${dirBase}.png`;
    const res = await runPyJson(
      "imgops.py",
      ["removebg", uploadPath(input.id), out, "--mode", String(ctx.options.mode ?? "edges"), "--tolerance", String(ctx.options.tolerance ?? "26")],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    ctx.setProgress(80, "Saving…");
    const { readFileSync, rmSync } = await import("fs");
    const buf = readFileSync(out);
    const meta = await registerBuffer(ctx, buf, outName(input, "no-bg", "png"), "image/png");
    rmSync(out, { force: true });
    return {
      outputs: [meta],
      message: `Removed ${res.removedPercent}% of the image as background.`,
    };
  },
};

function clampPct(v: unknown, dflt: number): number {
  const n = Number(v);
  if (Number.isNaN(n)) return dflt;
  return Math.max(0, Math.min(90, n));
}

async function encodeSame(buf: Buffer, ext: string, q: number): Promise<Buffer> {
  switch (ext) {
    case "jpg":
    case "jpeg":
      return sharp(buf).jpeg({ quality: q, mozjpeg: true }).toBuffer();
    case "webp":
      return sharp(buf).webp({ quality: q }).toBuffer();
    case "avif":
      return sharp(buf).avif({ quality: q }).toBuffer();
    case "tiff":
      return sharp(buf).tiff({ quality: q }).toBuffer();
    case "png":
      return sharp(buf).png({ compressionLevel: 9, palette: q < 80, quality: q }).toBuffer();
    default:
      return sharp(buf).jpeg({ quality: q }).toBuffer();
  }
}

async function encode(img: sharp.Sharp, ext: string, q: number): Promise<Buffer> {
  switch (ext) {
    case "png":
      return img.png({ compressionLevel: 9 }).toBuffer();
    case "jpg":
      return img.jpeg({ quality: q, mozjpeg: true }).toBuffer();
    case "webp":
      return img.webp({ quality: q }).toBuffer();
    case "avif":
      return img.avif({ quality: q }).toBuffer();
    case "gif":
      return img.gif().toBuffer();
    case "bmp":
      return img.toFormat("bmp" as unknown as import("sharp").AvailableFormatInfo).toBuffer();
    default:
      return img.jpeg({ quality: q, mozjpeg: true }).toBuffer();
  }
}

export type ImgProcessors = typeof imgProcessors;
