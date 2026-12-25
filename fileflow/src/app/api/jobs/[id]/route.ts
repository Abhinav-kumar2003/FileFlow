import { NextResponse } from "next/server";
import { getJob } from "@/server/store";
import { requestCancel } from "@/server/queue";
import { getOutput, getUpload } from "@/server/storage";
import { decorateJob } from "../route";
import type { Job } from "@/lib/types";

export const runtime = "nodejs";

async function pruneOutputs(job: Job): Promise<Job> {
  const [validInputs, validOutputs] = await Promise.all([
    Promise.all(job.inputs.map(async (f) => ((await getUpload(f.id)) ? f : null))),
    Promise.all(job.outputs.map(async (o) => ((await getOutput(o.fileId)) ? o : null))),
  ]);
  return {
    ...job,
    inputs: validInputs.filter((f): f is Job["inputs"][number] => f !== null),
    outputs: validOutputs.filter((o): o is Job["outputs"][number] => o !== null),
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  return NextResponse.json({ job: decorateJob(await pruneOutputs(job)) });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ok = await requestCancel(id);
  if (!ok) {
    const job = await getJob(id);
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
    return NextResponse.json({ error: "Job can no longer be cancelled." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
