import path from "path";
import type { Processor, ProcessorCtx } from "../queue";
import fs from "fs";
import { uploadPath } from "../storage";
import {
  baseName,
  outName,
  registerBuffer,
  registerFile,
  runPyJson,
  workdir,
} from "./util";

/**
 * AI processors — document-grounded summarization and translation via the
 * z-ai LLM SDK (server-side only). Long documents are handled with a
 * chunked map-reduce strategy so 100+ page files work within limits.
 */

const MAX_CHUNK = 11_000;

interface LlmResult {
  content: string;
}

let zaiSingleton: { create: () => Promise<ZaiClient> } | null = null;
type ZaiClient = {
  chat: {
    completions: {
      create: (args: {
        messages: Array<{ role: "assistant" | "user"; content: string }>;
        thinking?: { type: "disabled" };
      }) => Promise<{ choices: Array<{ message?: { content?: string } }> }>;
    };
  };
};

async function getZai(): Promise<ZaiClient> {
  if (!zaiSingleton) {
    const mod = (await import("z-ai-web-dev-sdk")) as unknown as {
      default: { create: () => Promise<ZaiClient> };
    };
    zaiSingleton = mod.default;
  }
  return zaiSingleton.create();
}

async function llm(system: string, user: string, retries = 2): Promise<string> {
  let lastErr: unknown = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const zai = await getZai();
      const completion = await zai.chat.completions.create({
        messages: [
          { role: "assistant", content: system },
          { role: "user", content: user },
        ],
        thinking: { type: "disabled" },
      });
      const content = completion.choices[0]?.message?.content?.trim();
      if (!content) throw new Error("Empty AI response");
      return content;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw new Error(`AI request failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}

interface ExtractedDoc {
  text: string;
  chars: number;
  truncated: boolean;
  meta: Record<string, unknown>;
}

async function extractDoc(ctx: ProcessorCtx, fileIndex = 0): Promise<ExtractedDoc> {
  const input = ctx.inputs[fileIndex];
  const res = await runPyJson(
    "docops.py",
    ["extract-text", uploadPath(input.id), "--maxChars", "400000", "--ext", input.ext],
    { timeoutMs: Math.min(ctx.signalTimeoutMs, 240_000) }
  );
  const text = String(res.text ?? "");
  if (!text.trim()) {
    const scanned = (res.meta as Record<string, unknown>)?.scannedLikely;
    if (scanned) {
      throw new Error(
        "This document looks like a scan with no selectable text. Run “OCR scanned PDF” first, then try again."
      );
    }
    throw new Error("No readable text found in this document.");
  }
  return {
    text,
    chars: Number(res.chars ?? text.length),
    truncated: Boolean(res.truncated),
    meta: (res.meta as Record<string, unknown>) || {},
  };
}

function chunkText(text: string, size = MAX_CHUNK): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    let end = Math.min(text.length, i + size);
    if (end < text.length) {
      const cut = text.lastIndexOf("\n", end);
      if (cut > i + size * 0.6) end = cut;
    }
    chunks.push(text.slice(i, end));
    i = end;
  }
  return chunks;
}

const STYLE_PROMPTS: Record<string, string> = {
  points: "a numbered list of the most important points",
  paragraph: "a flowing narrative summary in 2–4 paragraphs",
  notes: "structured study notes with short sections and bullet points",
  faq: "a set of FAQs — question followed by a concise answer",
  actions: "a clear list of action items, each with owner/context when the document implies one",
  outline: "a hierarchical outline of the document's structure and content",
};

export const aiProcessors: Record<string, Processor> = {
  "ai.summarize": async (ctx) => {
    ctx.setProgress(10, "Reading document…");
    const doc = await extractDoc(ctx);
    const style = String(ctx.options.style ?? "points");
    const count = String(ctx.options.count ?? "10");
    const chunks = chunkText(doc.text);
    ctx.setProgress(25, `Analyzing ${chunks.length} section(s)…`);

    let result: string;
    if (chunks.length === 1) {
      ctx.setProgress(45, "Generating summary…");
      result = await llm(
        `You are an expert document analyst. Produce ${STYLE_PROMPTS[style] || STYLE_PROMPTS.points}. Be specific and faithful to the source — never invent facts. Use Markdown.`,
        buildDocPrompt(doc.text, style, count)
      );
    } else {
      const partials: string[] = [];
      for (let i = 0; i < chunks.length; i++) {
        ctx.setProgress(25 + (i / chunks.length) * 50, `Reading section ${i + 1}/${chunks.length}…`);
        partials.push(
          await llm(
            "You are an expert document analyst. Extract the key facts, points and numbers from this section of a larger document. Be concise and faithful. Markdown bullets.",
            `Section ${i + 1}/${chunks.length}:\n\n${chunks[i]}`
          )
        );
      }
      ctx.setProgress(80, "Combining sections…");
      result = await llm(
        `You are an expert document analyst. Combine these section analyses into ${STYLE_PROMPTS[style] || STYLE_PROMPTS.points} covering the WHOLE document. Merge duplicates. Use Markdown.`,
        `${buildDocPrompt("", style, count)}\n\nSection analyses:\n\n${partials.join("\n\n---\n\n")}`
      );
    }

    const header = `# Summary — ${baseName(ctx.inputs[0])}\n\n_${style === "faq" ? "Frequently asked questions" : style === "actions" ? "Action items" : style === "outline" ? "Document outline" : "Summary"} generated by FileFlow AI · ${new Date().toLocaleDateString()}_\n\n`;
    const md = header + result + (doc.truncated ? "\n\n> Note: the document was very long; the analysis covers its first part." : "");
    const downloadAs = String(ctx.options.downloadAs ?? "md");
    const outputs = [];
    if (downloadAs === "docx") {
      const dir = workdir(ctx);
      const mdPath = path.join(dir, "summary.md");
      fs.writeFileSync(mdPath, md);
      const docxPath = path.join(dir, "summary.docx");
      await runPyJson("docops.py", ["make-docx", mdPath, docxPath]);
      outputs.push(await registerFile(ctx, docxPath, outName(ctx.inputs[0], "summary", "docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
    } else {
      outputs.push(await registerBuffer(ctx, Buffer.from(md, "utf8"), outName(ctx.inputs[0], "summary", "md"), "text/markdown"));
    }
    return { outputs, message: `Analyzed ${doc.chars.toLocaleString()} characters.` };
  },

  "ai.translate": async (ctx) => {
    const target = String(ctx.options.target ?? "English");
    ctx.setProgress(10, "Reading document…");
    const doc = await extractDoc(ctx);
    const chunks = chunkText(doc.text, 5_000);
    const translated: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      ctx.setProgress(15 + (i / chunks.length) * 70, `Translating part ${i + 1}/${chunks.length} → ${target}…`);
      const part = await llm(
        `You are a professional translator. Translate the user's text into ${target}. Keep the original Markdown structure (headings, lists, tables, code blocks) intact. Translate ONLY — do not add commentary, notes, or explanations. If a passage is already in ${target}, keep it as is.`,
        chunks[i]
      );
      translated.push(part);
    }
    const md = translated.join("\n\n");
    const downloadAs = String(ctx.options.downloadAs ?? "docx");
    const outputs = [];
    if (downloadAs === "docx") {
      const dir = workdir(ctx);
      const mdPath = path.join(dir, "translation.md");
      fs.writeFileSync(mdPath, md);
      const docxPath = path.join(dir, "translation.docx");
      await runPyJson("docops.py", ["make-docx", mdPath, docxPath]);
      outputs.push(await registerFile(ctx, docxPath, outName(ctx.inputs[0], target, "docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
    } else {
      outputs.push(await registerBuffer(ctx, Buffer.from(md, "utf8"), outName(ctx.inputs[0], target, downloadAs), downloadAs === "md" ? "text/markdown" : "text/plain"));
    }
    return { outputs, message: `Translated ${doc.chars.toLocaleString()} characters to ${target}.` };
  },

  "ai.ocrPdf": async (ctx) => {
    const input = ctx.inputs[0];
    const output = String(ctx.options.output ?? "searchable");
    const lang = String(ctx.options.lang ?? "eng");
    ctx.setProgress(8, "Running OCR engine…");
    const dir = workdir(ctx);
    const res = await runPyJson(
      "ocr.py",
      ["ocr-pdf", uploadPath(input.id), dir, "--lang", lang, "--dpi", "200"],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    ctx.setProgress(85, "Packaging…");
    const files = res.files as string[];
    const outputs = [];
    if (output === "searchable") {
      outputs.push(await registerFile(ctx, files[0], outName(input, "searchable", "pdf"), "application/pdf"));
    } else if (output === "text") {
      const txt = fs.readFileSync(files[1], "utf8");
      outputs.push(await registerBuffer(ctx, Buffer.from(txt, "utf8"), outName(input, "ocr", "txt"), "text/plain"));
    } else {
      const txt = fs.readFileSync(files[1], "utf8");
      outputs.push(await registerBuffer(ctx, Buffer.from(txt, "utf8"), outName(input, "ocr", "md"), "text/markdown"));
    }
    return { outputs, message: `OCR completed on ${res.pages} page(s).` };
  },

  "ai.ocrImage": async (ctx) => {
    const output = String(ctx.options.output ?? "text");
    const lang = String(ctx.options.lang ?? "eng");
    ctx.setProgress(10, "Running OCR engine…");
    const dir = workdir(ctx);
    const res = await runPyJson(
      "ocr.py",
      ["ocr-image", dir, "--lang", lang, "--output", output, ...ctx.inputs.map((f) => uploadPath(f.id))],
      { timeoutMs: ctx.signalTimeoutMs }
    );
    ctx.setProgress(85, "Saving…");
    const files = res.files as string[];
    const outputs = [];
    for (const f of files) {
      const ext = f.split(".").pop()!;
      const mime = ext === "pdf" ? "application/pdf" : ext === "md" ? "text/markdown" : "text/plain";
      const base = ctx.inputs.length === 1 ? baseName(ctx.inputs[0]) : `${baseName(ctx.inputs[0])}-batch`;
      outputs.push(await registerFile(ctx, f, `${base}-ocr.${ext}`, mime));
    }
    return { outputs };
  },
};

function buildDocPrompt(text: string, style: string, count: string): string {
  const countLine =
    style === "points" ? `Aim for about ${count} points.` :
    style === "faq" ? `Aim for about ${count} questions.` :
    style === "outline" ? "Cover every major section." : "";
  return `Document:\n\n${text || "(see section analyses below)"}\n\n${countLine}`.trim();
}

export type AiProcessors = typeof aiProcessors;
