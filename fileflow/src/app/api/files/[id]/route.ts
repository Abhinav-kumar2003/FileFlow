import { NextResponse } from "next/server";
import { getUpload, getOutput, deleteFileEverywhere } from "@/server/storage";
import { buildRecommendation } from "@/server/probe";

export const runtime = "nodejs";

/** Fetch file metadata (uploads only) — used when handing a file between pages. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meta = await getUpload(id);
  if (!meta) {
    return NextResponse.json(
      { error: "File not found — it may have expired (files auto-delete after 2 hours)." },
      { status: 404 }
    );
  }
  let recommendation: string | null = null;
  try {
    recommendation = buildRecommendation(meta, meta.info || {});
  } catch {
    /* noop */
  }
  return NextResponse.json({ file: meta, recommendation });
}

/** Explicit user-initiated deletion — honored immediately for uploads and outputs. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [up, out] = await Promise.all([getUpload(id), getOutput(id)]);
  if (!up && !out) {
    return NextResponse.json({ error: "File not found (it may have already expired)." }, { status: 404 });
  }
  await deleteFileEverywhere(id);
  return NextResponse.json({ ok: true });
}
