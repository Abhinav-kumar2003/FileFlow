import { NextResponse } from "next/server";
import { getJob } from "@/server/store";
import { requestCancel } from "@/server/queue";
import { getOutput, getUpload } from "@/server/storage";
import { decorateJob } from "../route";
import type { Job } from "@/lib/types";

export const runtime = "nodejs";

function pruneOutputs(job: Job): Job {
  return {
    ...job,
    inputs: job.inputs.filter((f) => getUpload(f.id) !== null),
    outputs: job.outputs.filter((o) => getOutput(o.fileId) !== null),
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  return NextResponse.json({ job: decorateJob(pruneOutputs(job)) });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ok = requestCancel(id);
  if (!ok) {
    const job = getJob(id);
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
    return NextResponse.json({ error: "Job can no longer be cancelled." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
