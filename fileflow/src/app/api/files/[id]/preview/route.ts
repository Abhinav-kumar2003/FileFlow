import { NextResponse } from "next/server";
import { getOutput, verifyDownload, readOutputStream } from "@/server/storage";

export const runtime = "nodejs";

/** Inline preview (played/rendered in the browser rather than downloaded). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const exp = searchParams.get("exp") || "";
  const sig = searchParams.get("sig") || "";

  const meta = await getOutput(id);
  if (!meta) {
    return NextResponse.json({ error: "File expired." }, { status: 404 });
  }
  if (!verifyDownload(id, exp, sig)) {
    return NextResponse.json({ error: "Invalid or expired link." }, { status: 403 });
  }

  const stream = await readOutputStream(id);
  if (!stream) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }
  return new NextResponse(stream, {
    headers: {
      "Content-Type": meta.mime || "application/octet-stream",
      "Content-Length": String(meta.size),
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
