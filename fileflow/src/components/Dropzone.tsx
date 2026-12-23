"use client";

import { useCallback, useRef, useState } from "react";
import { fmtBytes } from "@/lib/format";
import type { FileMeta, ToolDef } from "@/lib/types";
import { IconUpload, IconTrash } from "./Icons";

interface Props {
  tool: ToolDef;
  files: FileMeta[];
  recommendations: Record<string, string | null>;
  onError: (msg: string) => void;
  onUploaded: (file: FileMeta, recommendation: string | null) => void;
  onRemove: (id: string) => void;
  onDropFiles?: (accepted: boolean) => void;
}

interface Picked {
  local: File;
  progress: number;
  error?: string;
}

const MAX_MB = 100;

export default function Dropzone({ tool, files, recommendations, onError, onUploaded, onRemove }: Props) {
  const [drag, setDrag] = useState(false);
  const [picked, setPicked] = useState<Picked[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const acceptAttr = tool.accept.map((e) => `.${e}`).join(",");

  const uploadOne = useCallback(
    (local: File) =>
      new Promise<void>((resolve) => {
        const ext = (local.name.split(".").pop() || "").toLowerCase();
        if (!tool.accept.includes(ext)) {
          setPicked((p) => p.filter((x) => x.local !== local));
          onError(
            `“${local.name}” is a .${ext} file — this tool accepts: ${tool.accept
              .map((a) => `.${a}`)
              .join(", ")}`
          );
          resolve();
          return;
        }
        if (local.size > MAX_MB * 1024 * 1024) {
          setPicked((p) => p.filter((x) => x.local !== local));
          onError(`“${local.name}” is over the ${MAX_MB} MB limit.`);
          resolve();
          return;
        }
        if (local.size === 0) {
          setPicked((p) => p.filter((x) => x.local !== local));
          onError(`“${local.name}” is empty (0 bytes).`);
          resolve();
          return;
        }
        const xhr = new XMLHttpRequest();
        const form = new FormData();
        form.append("file", local);
        const update = (pct: number) =>
          setPicked((p) => p.map((x) => (x.local === local ? { ...x, progress: pct } : x)));
        xhr.open("POST", "/api/upload");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) update(Math.round((e.loaded / e.total) * 92));
        };
        xhr.onload = () => {
          setPicked((p) => p.filter((x) => x.local !== local));
          try {
            const res = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300 && res.file) {
              update(100);
              onUploaded(res.file, res.recommendation ?? null);
            } else {
              onError(res.error || `Upload failed (${xhr.status}).`);
            }
          } catch {
            onError(`Upload failed (${xhr.status}).`);
          }
          resolve();
        };
        xhr.onerror = () => {
          setPicked((p) => p.filter((x) => x.local !== local));
          onError("Network error while uploading.");
          resolve();
        };
        xhr.send(form);
      }),
    [tool, onError, onUploaded]
  );

  const handleFiles = useCallback(
    (list: FileList | File[]) => {
      const arr = Array.from(list);
      const slots = tool.multiple ? arr : arr.slice(0, 1);
      if (!tool.multiple && files.length > 0) {
        onError("This tool works on one file — remove the current one first.");
        return;
      }
      if (tool.multiple && files.length + arr.length > 30) {
        onError("Up to 30 files per job.");
        return;
      }
      setPicked((p) => [...p, ...slots.map((local) => ({ local, progress: 2 }))]);
      (async () => {
        for (const f of slots) {
          await uploadOne(f);
        }
      })();
    },
    [tool, files.length, onError, uploadOne]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDrag(false);
      if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  const busy = picked.length > 0;

  return (
    <div>
      <div
        className={`dropzone ${drag ? "drag" : ""} ${busy ? "opacity-90" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        aria-label="Upload files"
      >
        <div className="px-6 py-10 sm:py-12 text-center select-none">
          <div
            className="mx-auto grid place-items-center w-16 h-16 rounded-3xl mb-4 anim-bob"
            style={{
              background: "var(--pink-tint)",
              color: "var(--accent-deep)",
              boxShadow: "0 0 0 1px var(--line)",
            }}
          >
            <IconUpload size={28} />
          </div>
          {busy ? (
            <>
              <div className="font-bold text-[17px]">Uploading {picked.length} file(s)…</div>
              <div className="progress-track max-w-[280px] mx-auto mt-4">
                <div
                  className="progress-fill indeterminate"
                  style={{ width: "100%" }}
                />
              </div>
              <div className="faint text-[13px] mt-3">{picked[0].local.name}</div>
            </>
          ) : (
            <>
              <div className="font-bold text-[19px] tracking-tight">
                Drop {tool.multiple ? "files" : "your file"} here
              </div>
              <div className="muted text-[15px] mt-1">
                or <span style={{ color: "var(--accent)" }} className="font-semibold underline decoration-2 underline-offset-4">browse from your device</span>
              </div>
              <div className="faint text-[13px] mt-3">
                {tool.accept.slice(0, 8).map((a) => `.${a}`).join("  ·  ")}
                {tool.accept.length > 8 ? `  ·  +${tool.accept.length - 8} more` : ""} — up to {MAX_MB} MB
              </div>
            </>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={acceptAttr}
          multiple={tool.multiple}
          onChange={(e) => {
            if (e.target.files?.length) handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {files.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2.5 anim-fade">
          {files.map((f) => {
            const rec = recommendations[f.id];
            return (
              <li key={f.id} className="result-row">
                <FileBadge ext={f.ext} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[15px] truncate">{f.name}</div>
                  <div className="faint text-[13px]">
                    .{f.ext.toUpperCase()} · {fmtBytes(f.size)}
                    {typeof f.info?.pages === "number" ? ` · ${f.info.pages} pages` : ""}
                    {typeof f.info?.duration === "number"
                      ? ` · ${Math.round(Number(f.info.duration))}s`
                      : ""}
                    {typeof f.info?.width === "number" && typeof f.info?.height === "number"
                      ? ` · ${f.info.width}×${f.info.height}`
                      : ""}
                    {typeof f.info?.sheets === "number" ? ` · ${f.info.sheets} sheets` : ""}
                    {typeof f.info?.slides === "number" ? ` · ${f.info.slides} slides` : ""}
                  </div>
                  {rec && (
                    <div
                      className="mt-1.5 text-[13px] rounded-full px-3 py-1 inline-block"
                      style={{ background: "var(--butter-tint)", color: "#7a5300" }}
                    >
                      {rec}
                    </div>
                  )}
                </div>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => onRemove(f.id)}
                  aria-label={`Remove ${f.name}`}
                >
                  <IconTrash size={15} /> Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function FileBadge({ ext, size = 38 }: { ext: string; size?: number }) {
  const tints: Record<string, [string, string]> = {
    pdf: ["var(--pink-tint)", "var(--accent-deep)"],
    jpg: ["var(--mint-tint)", "#14532d"],
    png: ["var(--mint-tint)", "#14532d"],
    docx: ["var(--sky-tint)", "#1e3a8a"],
    xlsx: ["var(--mint-tint)", "#14532d"],
    pptx: ["var(--coral-tint)", "#9a3412"],
    mp4: ["var(--lilac-tint)", "#4c1d95"],
    mp3: ["var(--sky-tint)", "#1e3a8a"],
  };
  const [bg, fg] = tints[ext] || ["var(--bg-2)", "var(--ink-2)"];
  return (
    <span
      className="grid place-items-center rounded-xl font-bold uppercase flex-none"
      style={{
        width: size,
        height: size,
        background: bg,
        color: fg,
        fontSize: size / 3.4,
        boxShadow: "0 0 0 1px var(--line)",
      }}
    >
      {ext.slice(0, 4)}
    </span>
  );
}
