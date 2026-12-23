import { NextResponse } from "next/server";
import { ensureDirs } from "@/server/config";
import fs from "fs";
import path from "path";
import { EXTERNAL_BINARIES } from "@/server/config";

export const runtime = "nodejs";

export async function GET() {
  const checks: Record<string, string> = {};
  checks.storage = "ok";
  ensureDirs();
  try {
    checks.ffmpeg = EXTERNAL_BINARIES.ffmpeg;
    checks.libreoffice = EXTERNAL_BINARIES.soffice;
    checks.tesseract = EXTERNAL_BINARIES.tesseract;
  } catch {
    /* noop */
  }
  let jobsFile = "empty";
  try {
    const p = path.join(process.env.FILEFLOW_DATA_DIR || path.join(process.cwd(), "data"), "jobs.json");
    if (fs.existsSync(p)) jobsFile = "present";
  } catch {
    /* noop */
  }
  return NextResponse.json({
    status: "healthy",
    service: "fileflow",
    time: new Date().toISOString(),
    checks,
    jobsFile,
  });
}
