import fs from "fs";
import { NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, USE_BLOB } from "@/server/config";
import {
  assertId,
  deleteFileEverywhere,
  ensureUploadPath,
  saveUploadMetadataOnly,
} from "@/server/storage";
import { sniff, normExt } from "@/server/sniff";
import { probeFile, buildRecommendation } from "@/server/probe";
import { rateLimit, clientIp } from "@/server/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!USE_BLOB) {
    return NextResponse.json({ error: "Blob upload completion is not configured." }, { status: 404 });
  }

  const ip = clientIp(req);
  const rl = rateLimit({ key: `upload-complete:${ip}`, limit: 40, windowMs: 60_000 });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Too many uploads — try again in ${rl.retryAfter}s.` },
      { status: 429 }
    );
  }

  let body: { id?: string; name?: string; size?: number; mime?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid upload completion request." }, { status: 400 });
  }

  let id: string;
  try {
    id = assertId(String(body.id || ""));
  } catch {
    return NextResponse.json({ error: "Invalid upload id." }, { status: 400 });
  }

  const rawName = String(body.name || "file").slice(0, 150);
  const ext = normExt(rawName.split(".").pop() || "");
  if (!ext) {
    await deleteFileEverywhere(id);
    return NextResponse.json({ error: "File has no extension." }, { status: 400 });
  }

  let localPath: string;
  try {
    localPath = await ensureUploadPath(id);
  } catch {
    return NextResponse.json({ error: "Uploaded file not found in storage." }, { status: 404 });
  }

  const stat = fs.statSync(localPath);
  if (stat.size === 0) {
    await deleteFileEverywhere(id);
    return NextResponse.json({ error: `“${rawName}” is empty (0 bytes).` }, { status: 400 });
  }
  if (stat.size > MAX_UPLOAD_BYTES) {
    await deleteFileEverywhere(id);
    return NextResponse.json(
      { error: `“${rawName}” is larger than the ${MAX_UPLOAD_MB} MB limit.` },
      { status: 413 }
    );
  }

  // Read header bytes (or full buffer for text/SVG) to run magic-byte validation.
  const headLen = Math.min(stat.size, 65_536);
  const fd = fs.openSync(localPath, "r");
  const headBuf = Buffer.alloc(headLen);
  fs.readSync(fd, headBuf, 0, headLen, 0);
  fs.closeSync(fd);

  const verdict = sniff(headBuf, ext);
  if (!verdict.ok) {
    await deleteFileEverywhere(id);
    return NextResponse.json({ error: verdict.reason || "Unsupported file." }, { status: 400 });
  }

  const meta = await saveUploadMetadataOnly(id, {
    name: rawName,
    size: stat.size,
    ext,
    mime: String(body.mime || ""),
  });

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
