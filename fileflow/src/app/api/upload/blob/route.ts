import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { MAX_UPLOAD_BYTES, USE_BLOB } from "@/server/config";
import { rateLimit, clientIp } from "@/server/ratelimit";

export const runtime = "nodejs";

const BLOB_UPLOAD_KEY_RE = /^uploads\/[A-Za-z0-9_-]{10,40}\.bin$/;

export async function GET() {
  return NextResponse.json({ blobEnabled: USE_BLOB });
}

export async function POST(request: Request) {
  if (!USE_BLOB) {
    return NextResponse.json({ error: "Direct Blob upload is not configured." }, { status: 404 });
  }

  const ip = clientIp(request);
  const rl = rateLimit({ key: `upload-blob:${ip}`, limit: 40, windowMs: 60_000 });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Too many uploads — try again in ${rl.retryAfter}s.` },
      { status: 429 }
    );
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!BLOB_UPLOAD_KEY_RE.test(pathname)) {
          throw new Error("Invalid upload target path.");
        }
        return {
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
      onUploadCompleted: async () => {
        /* Metadata validation and probing happen in POST /api/upload/complete. */
      },
    });
    return NextResponse.json(jsonResponse);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not authorize upload." },
      { status: 400 }
    );
  }
}
