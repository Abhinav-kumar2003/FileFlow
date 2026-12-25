import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { DATA_DIR, EXTERNAL_BINARIES, USE_BLOB, USE_POSTGRES, ensureDirs } from "@/server/config";

export const runtime = "nodejs";

export async function GET() {
  const checks: Record<string, string> = {};
  checks.storage = USE_BLOB ? "vercel-blob" : "local";
  checks.store = USE_POSTGRES ? "postgres" : USE_BLOB ? "vercel-blob" : "json";
  ensureDirs();
  try {
    checks.ffmpeg = EXTERNAL_BINARIES.ffmpeg;
    checks.libreoffice = EXTERNAL_BINARIES.soffice;
    checks.tesseract = EXTERNAL_BINARIES.tesseract;
  } catch {
    /* noop */
  }
  let jobsFile = USE_BLOB || USE_POSTGRES ? checks.store : "empty";
  if (!USE_BLOB && !USE_POSTGRES) {
    try {
      const p = path.join(DATA_DIR, "jobs.json");
      if (fs.existsSync(p)) jobsFile = "present";
    } catch {
      /* noop */
    }
  }
  return NextResponse.json({
    status: "healthy",
    service: "fileflow",
    time: new Date().toISOString(),
    checks,
    jobsFile,
  });
}
