import { EXTERNAL_BINARIES } from "../config";
import type { Processor, ProcessorCtx } from "../queue";
import { runPyJson } from "./util";
import { uploadPath } from "../storage";
import type { FileMeta } from "@/lib/types";
import {
  baseName,
  makeZip,
  outName,
  registerBuffer,
  registerFile,
  workdir,
  fmtBytes,
} from "./util";

/** PDF toolkit processors — all real work via PyMuPDF/pypdf through py/pdfops.py */

function pw(ctx: ProcessorCtx, input: FileMeta): string {
  return uploadPath(input.id);
}

async function simple(ctx: ProcessorCtx, cmd: string, outExt: string, buildArgs: (input: string, output: string) => string[], suffix: string) {
  const input = ctx.inputs[0];
  const dir = workdir(ctx);
  const output = `${dir}/out.${outExt}`;
  await runPyJson("pdfops.py", [cmd, ...buildArgs(pw(ctx, input), output), "--password", String(ctx.options.password ?? "")], {
    timeoutMs: ctx.signalTimeoutMs,
  });
  const meta = await registerFile(ctx, output, outName(input, suffix, outExt), "application/pdf");
  return { outputs: [meta] };
}

const pdfMime = "application/pdf";

export const pdfProcessors: Record<string, Processor> = {
  "pdf.merge": async (ctx) => {
    const inputs = ctx.inputs;
    ctx.setProgress(10, `Merging ${inputs.length} PDFs…`);
    const dir = workdir(ctx);
    const output = `${dir}/merged.pdf`;
    await runPyJson("pdfops.py", ["merge", output, ...inputs.map((f) => pw(ctx, f))], {
      timeoutMs: ctx.signalTimeoutMs,
    });
    ctx.setProgress(80, "Finalizing…");
    const name =
      inputs.length === 2
        ? `${baseName(inputs[0])}-${baseName(inputs[1])}.pdf`
        : `${baseName(inputs[0])}-merged.pdf`;
    const meta = await registerFile(ctx, output, name, pdfMime);
    return {
      outputs: [meta],
      message: `Merged ${inputs.length} PDFs into one document.`,
    };
  },

  "pdf.split": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(15, "Splitting…");
    const dir = workdir(ctx);
    const res = await runPyJson(
      "pdfops.py",
      [
        "split", pw(ctx, input), dir,
        "--mode", String(ctx.options.mode ?? "every"),
        "--ranges", String(ctx.options.ranges ?? ""),
        "--password", String(ctx.options.password ?? ""),
      ],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    const files = (res.files as string[]) || [];
    ctx.setProgress(70, "Packaging results…");
    if (files.length === 1) {
      const meta = await registerFile(ctx, files[0], outName(input, "split", "pdf"), pdfMime);
      return { outputs: [meta], message: "Split into 1 PDF." };
    }
    const outputs = [];
    if (files.length <= 25) {
      for (const f of files) {
        outputs.push(await registerFile(ctx, f, f.split("/").pop()!, pdfMime));
      }
    }
    const zip = await makeZip(
      ctx,
      files.map((f) => ({ path: f, name: f.split("/").pop()! })),
      outName(input, "split", "zip")
    );
    outputs.push(await registerFile(ctx, zip.path, outName(input, "split", "zip"), "application/zip"));
    return { outputs, message: `Split into ${files.length} PDFs.` };
  },

  "pdf.extract": (ctx) =>
    simple(ctx, "extract", "pdf", (i, o) => [i, o, "--pages", String(ctx.options.pages ?? "")], "extracted"),

  "pdf.remove": (ctx) =>
    simple(ctx, "remove", "pdf", (i, o) => [i, o, "--pages", String(ctx.options.pages ?? "")], "cleaned"),

  "pdf.organize": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(20, "Rearranging pages…");
    const dir = workdir(ctx);
    const output = `${dir}/organized.pdf`;
    await runPyJson(
      "pdfops.py",
      [
        "organize", pw(ctx, input), output,
        "--order", String(ctx.options.order ?? ""),
        "--rotate", String(ctx.options.rotate ?? "0"),
        "--delete", String(ctx.options.delete ?? ""),
        "--password", String(ctx.options.password ?? ""),
      ],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    ctx.setProgress(85, "Saving…");
    const meta = await registerFile(ctx, output, outName(input, "organized", "pdf"), pdfMime);
    return { outputs: [meta], message: "Pages reorganized." };
  },

  "pdf.rotate": (ctx) =>
    simple(ctx, "rotate", "pdf", (i, o) => [i, o, "--rotation", String(ctx.options.rotation ?? "90"), "--pages", String(ctx.options.pages ?? "")], "rotated"),

  "pdf.pageNumbers": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(30, "Stamping page numbers…");
    const dir = workdir(ctx);
    const output = `${dir}/numbered.pdf`;
    await runPyJson(
      "pdfops.py",
      [
        "pagenumbers", pw(ctx, input), output,
        "--position", String(ctx.options.position ?? "bottom-center"),
        "--startAt", String(ctx.options.startAt ?? "1"),
        "--firstNumber", String(ctx.options.firstNumber ?? "1"),
        "--format", String(ctx.options.format ?? "n"),
        "--fontSize", String(ctx.options.fontSize ?? "11"),
        "--password", String(ctx.options.password ?? ""),
      ],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    const meta = await registerFile(ctx, output, outName(input, "numbered", "pdf"), pdfMime);
    return { outputs: [meta] };
  },

  "pdf.compress": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(15, `Compressing (${ctx.options.level ?? "recommended"})…`);
    const dir = workdir(ctx);
    const output = `${dir}/compressed.pdf`;
    const res = await runPyJson(
      "pdfops.py",
      ["compress", pw(ctx, input), output, "--level", String(ctx.options.level ?? "recommended"), "--password", String(ctx.options.password ?? "")],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    ctx.setProgress(85, "Saving…");
    const meta = await registerFile(ctx, output, outName(input, "compressed", "pdf"), pdfMime);
    return {
      outputs: [meta],
      message: `Size reduced by ${res.percent}% — ${fmtBytes(Number(res.orig))} → ${fmtBytes(Number(res.new))}.`,
    };
  },

  "pdf.watermark": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(30, "Applying watermark…");
    const dir = workdir(ctx);
    const output = `${dir}/watermarked.pdf`;
    await runPyJson(
      "pdfops.py",
      [
        "watermark", pw(ctx, input), output,
        "--text", String(ctx.options.text ?? "CONFIDENTIAL"),
        "--opacity", String(ctx.options.opacity ?? "18"),
        "--fontSize", String(ctx.options.fontSize ?? "42"),
        "--rotateDeg", String(ctx.options.rotateDeg ?? "45"),
        "--password", String(ctx.options.password ?? ""),
      ],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    const meta = await registerFile(ctx, output, outName(input, "watermarked", "pdf"), pdfMime);
    return { outputs: [meta] };
  },

  "pdf.protect": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(40, "Encrypting…");
    const dir = workdir(ctx);
    const output = `${dir}/protected.pdf`;
    await runPyJson(
      "pdfops.py",
      ["protect", pw(ctx, input), output, "--password", String(ctx.options.password ?? "")],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    const meta = await registerFile(ctx, output, outName(input, "protected", "pdf"), pdfMime);
    return { outputs: [meta], message: "PDF encrypted with AES-256." };
  },

  "pdf.unlock": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(40, "Decrypting…");
    const dir = workdir(ctx);
    const output = `${dir}/unlocked.pdf`;
    await runPyJson(
      "pdfops.py",
      ["unlock", pw(ctx, input), output, "--password", String(ctx.options.password ?? "")],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    const meta = await registerFile(ctx, output, outName(input, "unlocked", "pdf"), pdfMime);
    return { outputs: [meta], message: "Password removed." };
  },

  "pdf.metadata": async (ctx) => {
    const input = ctx.inputs[0];
    const mode = String(ctx.options.mode ?? "strip");
    ctx.setProgress(40, mode === "strip" ? "Stripping metadata…" : "Updating metadata…");
    const dir = workdir(ctx);
    const output = `${dir}/metadata.pdf`;
    const args = ["metadata", pw(ctx, input), output, "--mode", mode, "--password", String(ctx.options.password ?? "")];
    if (mode === "set") {
      args.push("--title", String(ctx.options.title ?? ""), "--author", String(ctx.options.author ?? ""), "--subject", String(ctx.options.subject ?? ""), "--keywords", String(ctx.options.keywords ?? ""));
    }
    await runPyJson("pdfops.py", args, { timeoutMs: ctx.signalTimeoutMs });
    const meta = await registerFile(ctx, output, outName(input, mode === "strip" ? "clean" : "meta", "pdf"), pdfMime);
    return {
      outputs: [meta],
      message: mode === "strip" ? "All metadata removed." : "Metadata updated.",
    };
  },

  "pdf.toImages": async (ctx) => {
    const input = ctx.inputs[0];
    const format = String(ctx.options.format ?? "png");
    ctx.setProgress(15, "Rendering pages…");
    const dir = workdir(ctx);
    const res = await runPyJson(
      "pdfops.py",
      ["toimages", pw(ctx, input), dir, "--format", format, "--dpi", String(ctx.options.dpi ?? "150"), "--password", String(ctx.options.password ?? "")],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    const files = (res.files as string[]) || [];
    ctx.setProgress(70, "Packaging images…");
    const mime = format === "png" ? "image/png" : format === "jpg" ? "image/jpeg" : "image/webp";
    const outputs = [];
    if (files.length <= 20) {
      for (const f of files) {
        outputs.push(await registerFile(ctx, f, f.split("/").pop()!, mime));
      }
    }
    const zip = await makeZip(ctx, files.map((f) => ({ path: f, name: f.split("/").pop()! })), outName(input, "images", "zip"));
    outputs.push(await registerFile(ctx, zip.path, outName(input, "images", "zip"), "application/zip"));
    return { outputs, message: `Rendered ${files.length} images at ${ctx.options.dpi ?? 150} DPI.` };
  },

  "pdf.fromImages": async (ctx) => {
    if (ctx.inputs.length < 1) throw new Error("Add at least one image.");
    ctx.setProgress(15, "Building PDF…");
    const dir = workdir(ctx);
    const output = `${dir}/images.pdf`;
    await runPyJson(
      "pdfops.py",
      ["fromimages", output, ...ctx.inputs.map((f) => pw(ctx, f)), "--pageSize", String(ctx.options.pageSize ?? "fit"), "--margin", String(ctx.options.margin ?? "0")],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    ctx.setProgress(85, "Saving…");
    const name = ctx.inputs.length === 1 ? outName(ctx.inputs[0], "", "pdf") : `${baseName(ctx.inputs[0])}-images.pdf`;
    const meta = await registerFile(ctx, output, name, pdfMime);
    return { outputs: [meta], message: `Built a ${ctx.inputs.length}-page PDF.` };
  },
};

export type PdfProcessors = typeof pdfProcessors;
