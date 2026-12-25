import { NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { getTool } from "@/lib/tools";
import { submitJob } from "@/server/queue";
import { getUpload, signDownload } from "@/server/storage";
import { listJobs } from "@/server/store";
import { rateLimit, clientIp } from "@/server/ratelimit";
import type { FileMeta, Job } from "@/lib/types";

export const runtime = "nodejs";

const PREVIEW_RE = /^(png|jpg|webp|gif|pdf|mp4|webm|mp3|wav|ogg|m4a|txt|md|opus|aac|flac|mov|mkv|avi|html|docx|pptx|xlsx|json)$/;

/** decorate job outputs with fresh signed URLs at read time */
export function decorateJob(job: Job): Job {
  return {
    ...job,
    outputs: job.outputs.map((o) => ({
      ...o,
      downloadUrl: `/api/files/${o.fileId}/download${signDownload(o.fileId)}`,
      previewUrl: PREVIEW_RE.test(o.ext)
        ? `/api/files/${o.fileId}/preview${signDownload(o.fileId)}`
        : undefined,
    })),
  };
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = rateLimit({ key: `jobs:${ip}`, limit: 30, windowMs: 60_000 });
  if (!rl.ok) {
    return NextResponse.json({ error: `Too many jobs — retry in ${rl.retryAfter}s.` }, { status: 429 });
  }

  let body: { tool?: string; fileIds?: string[]; options?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const tool = getTool(String(body.tool || ""));
  if (!tool) {
    return NextResponse.json({ error: "Unknown tool." }, { status: 400 });
  }

  const fileIds = Array.isArray(body.fileIds) ? body.fileIds.slice(0, 30) : [];
  if (fileIds.length === 0) {
    return NextResponse.json({ error: "No files provided." }, { status: 400 });
  }
  if (fileIds.length > 1 && !tool.multiple) {
    return NextResponse.json({ error: `“${tool.title}” accepts a single file.` }, { status: 400 });
  }

  const inputs: FileMeta[] = await Promise.all(
    fileIds.map(async (id) => {
      const meta = await getUpload(id);
      if (!meta) {
        throw new Error("EXPIRED");
      }
      return meta;
    })
  ).catch(() => []);
  if (inputs.length !== fileIds.length) {
    return NextResponse.json(
      { error: "One of the files has expired. Please upload it again." },
      { status: 410 }
    );
  }
  for (const meta of inputs) {
    const accepted = tool.accept.some((a) => a === meta.ext);
    if (!accepted) {
      return NextResponse.json(
        { error: `“${meta.name}” (.${meta.ext}) is not accepted here — expected: ${tool.accept.join(", ")}.` },
        { status: 400 }
      );
    }
  }

  // light option validation against the registry
  const options: Record<string, unknown> = {};
  for (const opt of tool.options) {
    const raw = body.options?.[opt.key];
    if (raw === undefined || raw === null || raw === "") {
      if (opt.default !== undefined) options[opt.key] = opt.default;
      continue;
    }
    if (opt.type === "number" || opt.type === "range") {
      const n = Number(raw);
      if (Number.isNaN(n)) continue;
      if (opt.min !== undefined && n < opt.min) continue;
      if (opt.max !== undefined && n > opt.max) continue;
      options[opt.key] = n;
    } else if (opt.type === "select" && opt.choices) {
      const ok = opt.choices.some((c) => c.value === String(raw));
      if (ok) options[opt.key] = String(raw);
    } else if (opt.type === "boolean") {
      options[opt.key] = Boolean(raw);
    } else {
      options[opt.key] = String(raw).slice(0, 2000);
    }
  }

  const { job, executionPromise } = await submitJob(tool.slug, inputs, options);
  try {
    waitUntil(executionPromise);
  } catch {
    /* non-Vercel runtime runs in-process */
  }
  return NextResponse.json({ jobId: job.id, job: decorateJob(job) }, { status: 202 });
}

export async function GET() {
  const jobs = (await listJobs(50)).map(decorateJob);
  return NextResponse.json({ jobs });
}
