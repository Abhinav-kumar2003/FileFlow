import fs from "fs";
import type { Processor, ProcessorCtx } from "../queue";
import path from "path";
import { EXTERNAL_BINARIES } from "../config";
import { run, sofficeConvert } from "../proc";
import { uploadPath } from "../storage";
import {
  baseName,
  makeZip,
  outName,
  registerBuffer,
  registerFile,
  runPyJson,
  stageInput,
  workdir,
  fmtBytes,
} from "./util";

/** Document conversion processors — LibreOffice, pdf2docx, WeasyPrint, openpyxl. */

const pdfMime = "application/pdf";

export const docProcessors: Record<string, Processor> = {
  "doc.pdfToWord": async (ctx) => {
    const outputs = [];
    const total = ctx.inputs.length;
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / total) * 70, `Converting ${input.name} (${idx}/${total})…`);
      const dir = workdir(ctx);
      const output = path.join(dir, `${idx}.docx`);
      await runPyJson("docops.py", ["pdf2docx", uploadPath(input.id), output], {
        timeoutMs: ctx.signalTimeoutMs,
      });
      outputs.push(await registerFile(ctx, output, outName(input, "", "docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
    }
    return {
      outputs,
      message: ctx.inputs.length > 1 ? `Converted ${outputs.length} PDFs to Word.` : undefined,
    };
  },

  "doc.officeToPdf": async (ctx) => {
    const outputs = [];
    const total = ctx.inputs.length;
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / total) * 70, `Rendering ${input.name} (${idx}/${total})…`);
      const dir = workdir(ctx);
      const staged = stageInput(ctx, input, dir, idx);
      await sofficeConvert(staged, "pdf", dir, ctx.signalTimeoutMs);
      const stagedStem = path.basename(staged).replace(/\.[^.]+$/, "");
      const produced = path.join(dir, `${stagedStem}.pdf`);
      if (!fs.existsSync(produced)) {
        throw new Error(`Could not convert “${input.name}” to PDF. The file may be corrupted or DRM protected.`);
      }
      outputs.push(await registerFile(ctx, produced, outName(input, "", "pdf"), pdfMime));
    }
    return { outputs };
  },

  "doc.pdfToPpt": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(15, "Building slides…");
    const dir = workdir(ctx);
    const output = path.join(dir, "deck.pptx");
    await runPyJson("docops.py", ["pdf2pptx", uploadPath(input.id), output], {
      timeoutMs: ctx.signalTimeoutMs,
    });
    ctx.setProgress(85, "Saving…");
    const meta = await registerFile(ctx, output, outName(input, "", "pptx"), "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    return { outputs: [meta] };
  },

  "doc.pdfToExcel": async (ctx) => {
    const input = ctx.inputs[0];
    ctx.setProgress(20, "Detecting tables…");
    const dir = workdir(ctx);
    const output = path.join(dir, "book.xlsx");
    const res = await runPyJson("docops.py", ["pdf2excel", uploadPath(input.id), output], {
      timeoutMs: ctx.signalTimeoutMs,
    });
    const meta = await registerFile(ctx, output, outName(input, "", "xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return { outputs: [meta], message: `Found ${res.tables} table(s)/section(s).` };
  },

  "doc.pdfToText": async (ctx) => {
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / ctx.inputs.length) * 70, `Extracting text (${idx}/${ctx.inputs.length})…`);
      const dir = workdir(ctx);
      const output = path.join(dir, `${idx}.txt`);
      await runPyJson("docops.py", ["pdf2txt", uploadPath(input.id), output], {
        timeoutMs: ctx.signalTimeoutMs,
      });
      outputs.push(await registerFile(ctx, output, outName(input, "", "txt"), "text/plain"));
    }
    return { outputs };
  },

  "doc.textToPdf": async (ctx) => {
    const renderMode = String(ctx.options.renderMode ?? "auto");
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / ctx.inputs.length) * 70, `Setting ${input.name} (${idx}/${ctx.inputs.length})…`);
      const dir = workdir(ctx);
      const ext = input.ext;
      const output = path.join(dir, `${idx}.pdf`);
      if (ext === "rtf") {
        const staged = stageInput(ctx, input, dir, idx);
        await sofficeConvert(staged, "pdf", dir, ctx.signalTimeoutMs);
        const stagedStem = path.basename(staged).replace(/\.[^.]+$/, "");
        const produced = path.join(dir, `${stagedStem}.pdf`);
        if (!fs.existsSync(produced)) throw new Error(`Could not convert “${input.name}”.`);
        outputs.push(await registerFile(ctx, produced, outName(input, "", "pdf"), pdfMime));
        continue;
      }
      if (renderMode === "plain") {
        await runPyJson("docops.py", ["txt2pdf", uploadPath(input.id), output, "--monospace"], {
          timeoutMs: ctx.signalTimeoutMs,
        });
      } else {
        const kind = ext === "md" ? "markdown" : ext === "html" || ext === "htm" ? "html" : "text";
        await runPyJson("docops.py", ["render-pdf", uploadPath(input.id), output, "--kind", kind], {
          timeoutMs: ctx.signalTimeoutMs,
        });
      }
      outputs.push(await registerFile(ctx, output, outName(input, "", "pdf"), pdfMime));
    }
    return { outputs };
  },

  "doc.mdConvert": async (ctx) => {
    const target = String(ctx.options.target ?? "docx");
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / ctx.inputs.length) * 60, `Converting ${input.name}…`);
      const dir = workdir(ctx);
      if (target === "pdf") {
        const output = path.join(dir, `${idx}.pdf`);
        await runPyJson("docops.py", ["render-pdf", uploadPath(input.id), output, "--kind", "markdown"], {
          timeoutMs: ctx.signalTimeoutMs,
        });
        outputs.push(await registerFile(ctx, output, outName(input, "", "pdf"), pdfMime));
      } else if (target === "html") {
        const output = path.join(dir, `${idx}.html`);
        await runPyJson("docops.py", ["md2html", uploadPath(input.id), output], {
          timeoutMs: ctx.signalTimeoutMs,
        });
        outputs.push(await registerFile(ctx, output, outName(input, "", "html"), "text/html"));
      } else {
        // docx / odt via markdown → html → LibreOffice (explicit export filter)
        const htmlPath = path.join(dir, `${idx}.html`);
        await runPyJson("docops.py", ["md2html", uploadPath(input.id), htmlPath], {
          timeoutMs: ctx.signalTimeoutMs,
        });
        ctx.setProgress(60, "Building document…");
        const stagedHtml = stageInput(ctx, { ...input, ext: "html" } as typeof input, dir, idx);
        fs.copyFileSync(htmlPath, stagedHtml);
        await sofficeConvert(stagedHtml, target === "odt" ? "odt:writer8" : "docx:MS Word 2007 XML", dir, ctx.signalTimeoutMs);
        const stagedStem = path.basename(stagedHtml).replace(/\.[^.]+$/, "");
        const produced = path.join(dir, `${stagedStem}.${target}`);
        if (!fs.existsSync(produced)) throw new Error(`Could not build the ${target.toUpperCase()} file.`);
        const mime =
          target === "docx"
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "application/vnd.oasis.opendocument.text";
        outputs.push(await registerFile(ctx, produced, outName(input, "", target), mime));
      }
    }
    return { outputs };
  },

  "doc.csvToExcel": async (ctx) => {
    const outputs = [];
    let idx = 0;
    const isTsv = ctx.inputs.some((f) => f.ext === "tsv");
    const delim = String(ctx.options.delimiter ?? (isTsv ? "\t" : ","));
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / ctx.inputs.length) * 70, `Importing ${input.name}…`);
      const dir = workdir(ctx);
      const output = path.join(dir, `${idx}.xlsx`);
      await runPyJson(
        "docops.py",
        ["csv2xlsx", uploadPath(input.id), output, "--delimiter", delim === "\\t" ? "\t" : delim],
        { timeoutMs: ctx.signalTimeoutMs }
      );
      outputs.push(await registerFile(ctx, output, outName(input, "", "xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
    }
    return { outputs };
  },

  "doc.excelToCsv": async (ctx) => {
    const delimRaw = String(ctx.options.delimiter ?? ",");
    const delim = delimRaw === "\\t" ? "\t" : delimRaw;
    const collected: Array<{ path: string; input: typeof ctx.inputs[0] }> = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      ctx.setProgress(10 + (idx / ctx.inputs.length) * 70, `Exporting ${input.name}…`);
      const dir = workdir(ctx);
      const staged = stageInput(ctx, input, dir, idx);
      const res = await runPyJson(
        "docops.py",
        ["xlsx2csv", staged, dir, "--delimiter", delim],
        { timeoutMs: ctx.signalTimeoutMs }
      );
      for (const f of res.files as string[]) {
        collected.push({ path: f, input });
      }
    }
    ctx.setProgress(85, "Packaging…");
    const outputs = [];
    const ext = delim === "\t" ? "tsv" : "csv";
    const totalFiles = collected.length;
    if (totalFiles <= 15) {
      for (let i = 0; i < totalFiles; i++) {
        const { path: f, input } = collected[i];
        const name =
          totalFiles === 1
            ? outName(input, "", ext)
            : `${baseName(input)}-${f.split("/").pop()!.replace(/\.(csv|tsv)$/, "")}.${ext}`;
        outputs.push(await registerFile(ctx, f, name, ext === "csv" ? "text/csv" : "text/tab-separated-values"));
      }
    } else {
      const zip = await makeZip(ctx, collected.map((c) => ({ path: c.path, name: c.path.split("/").pop()! })), `export.${ext}.zip`);
      outputs.push(await registerFile(ctx, zip.path, `export.${ext}.zip`, "application/zip"));
    }
    return { outputs };
  },
};
