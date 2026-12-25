import { upload as blobUpload } from "@vercel/blob/client";
import type { FileMeta } from "./types";

const DIRECT_LIMIT_BYTES = 4 * 1024 * 1024;
let blobEnabledPromise: Promise<boolean> | null = null;

function isBlobEnabled(): Promise<boolean> {
  if (!blobEnabledPromise) {
    blobEnabledPromise = fetch("/api/upload/blob")
      .then((r) => (r.ok ? r.json() : { blobEnabled: false }))
      .then((d: { blobEnabled?: boolean }) => Boolean(d.blobEnabled))
      .catch(() => false);
  }
  return blobEnabledPromise;
}

function randomUploadId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function uploadViaForm(
  file: File,
  onProgress: (pct: number) => void
): Promise<{ file: FileMeta; recommendation: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.max(3, Math.round((e.loaded / e.total) * 92)));
    };
    xhr.onload = () => {
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && res.file) {
          onProgress(100);
          resolve({ file: res.file as FileMeta, recommendation: res.recommendation ?? null });
        } else {
          reject(new Error(res.error || `Upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading."));
    xhr.send(form);
  });
}

/**
 * Upload a file to FileFlow. Uses direct Private Vercel Blob client upload for
 * files > 4 MB when Blob is enabled (bypassing the 4.5 MB function limit).
 */
export async function uploadFile(
  file: File,
  onProgress: (pct: number) => void
): Promise<{ file: FileMeta; recommendation: string | null }> {
  if (file.size > DIRECT_LIMIT_BYTES && (await isBlobEnabled())) {
    const id = randomUploadId();
    await blobUpload(`uploads/${id}.bin`, file, {
      access: "private",
      handleUploadUrl: "/api/upload/blob",
      multipart: file.size > 10 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => {
        onProgress(Math.max(3, Math.min(92, Math.round(percentage * 0.92))));
      },
    });
    const res = await fetch("/api/upload/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name: file.name,
        size: file.size,
        mime: file.type || "",
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.file) {
      throw new Error(data.error || `Upload failed (${res.status}).`);
    }
    onProgress(100);
    return { file: data.file as FileMeta, recommendation: data.recommendation ?? null };
  }
  return uploadViaForm(file, onProgress);
}
