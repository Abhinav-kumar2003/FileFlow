import { NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, ensureDirs } from "@/server/config";
import { saveUpload } from "@/server/storage";
import { sniff, normExt } from "@/server/sniff";
import { rateLimit, clientIp } from "@/server/ratelimit";
import { probeFile, buildRecommendation } from "@/server/probe";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = rateLimit({ key: `upload:${ip}`, limit: 40, windowMs: 60_000 });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Too many uploads — try again in ${rl.retryAfter}s.` },
      { status: 429 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file received." }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: `“${file.name}” is empty (0 bytes).` }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: `“${file.name}” is larger than the ${MAX_UPLOAD_MB} MB limit.` },
      { status: 413 }
    );
  }

  const rawName = file.name || "file";
  const ext = normExt(rawName.split(".").pop() || "");
  if (!ext) {
    return NextResponse.json({ error: "File has no extension." }, { status: 400 });
  }

  ensureDirs();
  const buf = Buffer.from(await file.arrayBuffer());

  const verdict = sniff(buf, ext);
  if (!verdict.ok) {
    return NextResponse.json({ error: verdict.reason || "Unsupported file." }, { status: 400 });
  }

  const meta = await saveUpload({ name: rawName.slice(0, 150), size: file.size, ext, mime: file.type || "" }, buf);

  // best-effort smart analysis (never blocks the upload on failure)
  let info: Record<string, unknown> = {};
  let recommendation: string | null = null;
  try {
    info = await probeFile(meta);
    recommendation = buildRecommendation(meta, info);
  } catch {
    /* ignore */
  }

  return NextResponse.json({
    file: { ...meta, info },
    recommendation,
  });
}
