import { NextResponse } from "next/server";
import { getUpload, ensureUploadPath } from "@/server/storage";
import { runPyJson } from "@/server/processors/util";
import { rateLimit, clientIp } from "@/server/ratelimit";
import { probeFile } from "@/server/probe";

export const runtime = "nodejs";
export const maxDuration = 300;

/** text cache so follow-up questions don't re-parse the file */
const textCache = new Map<string, { text: string; at: number }>();
const CACHE_TTL = 20 * 60_000;

interface Turn {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = rateLimit({ key: `ai:${ip}`, limit: 20, windowMs: 5 * 60_000 });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `You're asking fast! Try again in ${Math.ceil(rl.retryAfter / 60)} min.` },
      { status: 429 }
    );
  }

  let body: { fileId?: string; question?: string; history?: Turn[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const fileId = String(body.fileId || "");
  const question = String(body.question || "").trim().slice(0, 2000);
  if (!question) {
    return NextResponse.json({ error: "Type a question first." }, { status: 400 });
  }
  const meta = await getUpload(fileId);
  if (!meta) {
    return NextResponse.json({ error: "The document has expired — please upload it again." }, { status: 410 });
  }

  // 1. get document text (cached)
  let text: string;
  const cached = textCache.get(fileId);
  if (cached && Date.now() - cached.at < CACHE_TTL) {
    text = cached.text;
  } else {
    try {
      const localPath = await ensureUploadPath(fileId);
      const res = await runPyJson("docops.py", ["extract-text", localPath, "--maxChars", "220000", "--ext", meta.ext], {
        timeoutMs: 240_000,
      });
      text = String(res.text ?? "");
      if (!text.trim()) {
        const scanned = ((res.meta as Record<string, unknown>)?.scannedLikely) === true;
        return NextResponse.json(
          {
            error: scanned
              ? "This looks like a scanned document with no selectable text. Run “OCR scanned PDF” on it first."
              : "No readable text found in this document.",
          },
          { status: 422 }
        );
      }
      textCache.set(fileId, { text, at: Date.now() });
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Couldn't read the document." },
        { status: 422 }
      );
    }
  }

  // 2. answer grounded in the document
  try {
    const mod = (await import("z-ai-web-dev-sdk")) as unknown as {
      default: {
        create: () => Promise<{
          chat: {
            completions: {
              create: (args: {
                messages: Array<{ role: "assistant" | "user"; content: string }>;
                thinking?: { type: "disabled" };
              }) => Promise<{ choices: Array<{ message?: { content?: string } }> }>;
            };
          };
        }>;
      };
    };
    const zai = await mod.default.create();
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const completion = await zai.chat.completions.create({
      messages: [
        {
          role: "assistant",
          content:
            `You are FileFlow's document assistant. Answer ONLY from the document below. ` +
            `If the answer isn't in the document, say so honestly. Be concise, use Markdown, ` +
            `and cite page/section hints (e.g. “around page 3”) when you can infer them.\n\n` +
            `=== DOCUMENT (${meta.name}) ===\n${text}\n=== END DOCUMENT ===`,
        },
        ...history.map((t) => ({ role: t.role, content: String(t.content).slice(0, 4000) })),
        { role: "user", content: question },
      ],
      thinking: { type: "disabled" },
    });
    const answer = completion.choices[0]?.message?.content?.trim();
    if (!answer) throw new Error("Empty AI response");
    return NextResponse.json({ answer });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? `AI request failed: ${e.message}` : "AI request failed." },
      { status: 502 }
    );
  }
}

export async function GET(req: Request, _ctx: unknown) {
  // quick info endpoint: nothing to expose — kept for symmetry
  return NextResponse.json({ ok: true, hint: "POST { fileId, question, history }" });
}

void probeFile;
