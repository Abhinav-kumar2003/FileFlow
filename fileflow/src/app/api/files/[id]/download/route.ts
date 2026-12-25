import { NextResponse } from "next/server";
import { getOutput, verifyDownload, readOutputStream } from "@/server/storage";
import { rateLimit, clientIp } from "@/server/ratelimit";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const exp = searchParams.get("exp") || "";
  const sig = searchParams.get("sig") || "";

  const meta = await getOutput(id);
  if (!meta) {
    return NextResponse.json(
      { error: "This file has expired and been deleted (files auto-delete after 2 hours)." },
      { status: 404 }
    );
  }
  if (!verifyDownload(id, exp, sig)) {
    return NextResponse.json({ error: "This download link is invalid or has expired." }, { status: 403 });
  }

  const rl = rateLimit({ key: `dl:${clientIp(req)}`, limit: 120, windowMs: 60_000 });
  if (!rl.ok) {
    return NextResponse.json({ error: "Too many downloads — slow down a little." }, { status: 429 });
  }

  const stream = await readOutputStream(id);
  if (!stream) {
    return NextResponse.json({ error: "Output file could not be retrieved." }, { status: 404 });
  }
  const safe = meta.name.replace(/["\\]/g, "_");
  return new NextResponse(stream, {
    headers: {
      "Content-Type": meta.mime || "application/octet-stream",
      "Content-Length": String(meta.size),
      "Content-Disposition": `attachment; filename="${safe}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
