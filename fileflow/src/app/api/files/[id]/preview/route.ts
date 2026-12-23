import { NextResponse } from "next/server";
import { getOutput, verifyDownload, readOutput } from "@/server/storage";

export const runtime = "nodejs";

/** Inline preview (played/rendered in the browser rather than downloaded). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const exp = searchParams.get("exp") || "";
  const sig = searchParams.get("sig") || "";

  const meta = getOutput(id);
  if (!meta) {
    return NextResponse.json({ error: "File expired." }, { status: 404 });
  }
  if (!verifyDownload(id, exp, sig)) {
    return NextResponse.json({ error: "Invalid or expired link." }, { status: 403 });
  }

  const buf = readOutput(id);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": meta.mime || "application/octet-stream",
      "Content-Length": String(buf.length),
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
