"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { TOOLS, CATEGORY_META } from "@/lib/tools";
import type { FileMeta } from "@/lib/types";
import { fmtBytes } from "@/lib/format";
import { ToolGlyph } from "./ToolGlyph";
import { useRecents } from "@/stores/recents";

/**
 * Homepage hero uploader: drop any file → we upload it once, detect what it
 * is, and offer every tool that can work with it.
 */

const EXT_TINTS: Record<string, string> = {
  pdf: "var(--pink)", jpg: "var(--mint)", png: "var(--mint)", webp: "var(--mint)",
  docx: "var(--sky)", doc: "var(--sky)", xlsx: "var(--mint)", csv: "var(--mint)",
  pptx: "var(--coral)", md: "var(--lilac)", html: "var(--lilac)", txt: "var(--butter)",
  mp3: "var(--sky)", wav: "var(--sky)", mp4: "var(--lilac)", mov: "var(--lilac)",
  webm: "var(--lilac)", avi: "var(--lilac)", mkv: "var(--lilac)", svg: "var(--mint)",
  flac: "var(--sky)", m4a: "var(--sky)", aac: "var(--sky)", ogg: "var(--sky)",
  gif: "var(--mint)", bmp: "var(--mint)", tiff: "var(--mint)", ico: "var(--mint)",
  avif: "var(--mint)", rtf: "var(--sky)", odt: "var(--sky)", wma: "var(--sky)",
  opus: "var(--sky)", xls: "var(--mint)", ppt: "var(--coral)",
};

export default function QuickStart() {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [uploaded, setUploaded] = useState<FileMeta | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recents = useRecents((s) => s.recentSlugs);

  const upload = useCallback(async (local: File) => {
    setBusy(true);
    setErr(null);
    setUploaded(null);
    setPct(3);
    const form = new FormData();
    form.append("file", local);
    try {
      const res = await new Promise<{ status: number; data: Record<string, unknown> }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setPct(Math.max(3, Math.round((e.loaded / e.total) * 88)));
        };
        xhr.onload = () => {
          try {
            resolve({ status: xhr.status, data: JSON.parse(xhr.responseText) });
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error("Network error while uploading"));
        xhr.send(form);
      });
      setPct(100);
      if (res.status >= 200 && res.status < 300 && res.data.file) {
        setTimeout(() => setUploaded(res.data.file as FileMeta), 250);
      } else {
        setErr(String(res.data.error || `Upload failed (${res.status})`));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }, []);

  const matches = uploaded
    ? TOOLS.filter((t) => uploaded.ext && t.accept.includes(uploaded.ext))
    : [];

  return (
    <div>
      {!uploaded && (
        <div
          className={`dropzone ${drag ? "drag" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) upload(f);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          aria-label="Drop a file to get started"
        >
          <div className="px-6 py-12 sm:py-14 text-center select-none">
            {busy ? (
              <>
                <div className="font-bold text-[17px] mb-4">Analyzing your file…</div>
                <div className="progress-track max-w-[300px] mx-auto">
                  <div className="progress-fill indeterminate" style={{ width: "100%" }} />
                </div>
                <div className="faint text-[13px] mt-3">{pct}%</div>
              </>
            ) : (
              <>
                <div
                  className="mx-auto grid place-items-center w-[72px] h-[72px] rounded-[26px] mb-4 anim-bob"
                  style={{
                    background: "var(--pink-tint)",
                    color: "var(--accent-deep)",
                    boxShadow: "0 0 0 1px var(--line)",
                    rotate: "-4deg",
                  }}
                >
                  <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 15V4m0 0-4 4m4-4 4 4M5 20h14" />
                  </svg>
                </div>
                <div className="font-bold text-[21px] tracking-tight">Drop a file to begin</div>
                <div className="muted text-[15.5px] mt-1.5">
                  PDF, Word, Excel, PowerPoint, images, audio, video —{" "}
                  <span className="hand text-[19px]" style={{ color: "var(--accent)" }}>
                    we&apos;ll take it from here
                  </span>
                </div>
                <div className="faint text-[13.5px] mt-3">or click to browse · up to 100 MB · free</div>
              </>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {err && (
        <div className="card p-4 mt-4 anim-fade" style={{ background: "var(--pink-tint)" }}>
          <p className="text-[14.5px] font-medium" style={{ color: "var(--accent-deep)" }}>{err}</p>
        </div>
      )}

      {uploaded && (
        <div className="card p-6 sm:p-8 anim-enter">
          <div className="flex items-center gap-3">
            <span
              className="grid place-items-center rounded-xl font-bold uppercase flex-none"
              style={{
                width: 46, height: 46, fontSize: 13,
                background: EXT_TINTS[uploaded.ext] || "var(--bg-2)",
                color: "#1c1718",
                boxShadow: "0 0 0 1px var(--line)",
              }}
            >
              {uploaded.ext.slice(0, 4)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-[16px] truncate">{uploaded.name}</div>
              <div className="faint text-[13.5px]">{fmtBytes(uploaded.size)}</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setUploaded(null)}>
              ← Start over
            </button>
          </div>

          {typeof uploaded.info?.pages === "number" && (
            <p className="faint text-[13.5px] mt-3">Detected: {String(uploaded.info.pages)} pages</p>
          )}
          {typeof uploaded.info?.duration === "number" && (
            <p className="faint text-[13.5px] mt-3">
              {`Detected: ${Math.round(Number(uploaded.info.duration))}s ${uploaded.info.videoCodec ? `video (${String(uploaded.info.width)}×${String(uploaded.info.height)})` : "audio"}`}
            </p>
          )}
          {typeof uploaded.info?.width === "number" && (
            <p className="faint text-[13.5px] mt-3">{`Detected: ${String(uploaded.info.width)}×${String(uploaded.info.height)} image`}</p>
          )}

          <div className="eyebrow mt-6 mb-3">What would you like to do?</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {matches.slice(0, 8).map((t) => (
              <Link
                key={t.slug}
                href={`/tools/${t.slug}?files=${uploaded.id}`}
                className="tool-card !flex-row !items-center !gap-3 !py-3"
              >
                <span
                  className="tc-glyph !w-10 !h-10"
                  style={{ background: CATEGORY_META[t.category].tint, color: "var(--ink)" }}
                >
                  <ToolGlyph slug={t.slug} size={19} />
                </span>
                <span>
                  <span className="font-semibold text-[14.5px]">{t.title}</span>
                  <span className="block faint text-[12.5px]">{CATEGORY_META[t.category].title}</span>
                </span>
              </Link>
            ))}
            {matches.length === 0 && (
              <p className="muted text-[14.5px]">
                No tool matches .{uploaded.ext} directly yet —{" "}
                <Link href="/tools" className="underline">browse all tools</Link>.
              </p>
            )}
          </div>
          {matches.length > 8 && (
            <Link href="/tools" className="faint text-[13.5px] underline inline-block mt-3">
              + {matches.length - 8} more tools for this file type
            </Link>
          )}
        </div>
      )}

      {recents.length > 0 && !uploaded && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="eyebrow mr-1">Recently used</span>
          {recents.slice(0, 6).map((slug) => {
            const t = TOOLS.find((x) => x.slug === slug);
            if (!t) return null;
            return (
              <Link key={slug} href={`/tools/${slug}`} className="chip">
                {t.title}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
