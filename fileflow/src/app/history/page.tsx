"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Job } from "@/lib/types";
import { fmtBytes, fmtDate } from "@/lib/format";
import { TOOL_MAP } from "@/lib/tools";
import { FileBadge } from "@/components/Dropzone";
import { IconDownload, IconTrash } from "@/components/Icons";

const STATE_STYLE: Record<string, [string, string]> = {
  done: ["var(--mint-tint)", "var(--good)"],
  error: ["var(--pink-tint)", "var(--accent-deep)"],
  processing: ["var(--sky-tint)", "#1e3a8a"],
  queued: ["var(--butter-tint)", "#7a5300"],
  cancelled: ["var(--bg-2)", "var(--ink-3)"],
};

export default function HistoryPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/jobs");
      const data = await res.json();
      setJobs(data.jobs || []);
    } catch {
      /* keep empty */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const removeOutput = async (fileId: string) => {
    try {
      await fetch(`/api/files/${fileId}`, { method: "DELETE" });
      setJobs((js) =>
        js.map((j) => ({ ...j, outputs: j.outputs.filter((o) => o.fileId !== fileId) }))
      );
    } catch {
      /* noop */
    }
  };

  return (
    <div className="wrap py-12">
      <div className="eyebrow">Your session</div>
      <h1 className="h2 mt-1.5">Processing history</h1>
      <p className="muted mt-2 max-w-[620px]">
        Jobs you&apos;ve run on this server, newest first. Files auto-delete after 2 hours — when
        that happens the download disappears from here too.
      </p>

      {loading ? (
        <div className="card p-10 text-center mt-8 muted">Loading…</div>
      ) : jobs.length === 0 ? (
        <div className="card p-10 text-center mt-8">
          <div className="hand text-[24px]" style={{ color: "var(--accent)" }}>
            nothing here yet
          </div>
          <p className="muted mt-2">Run your first tool and it will show up in this list.</p>
          <Link href="/tools" className="btn btn-primary mt-5">
            Browse tools
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 mt-8">
          {jobs.map((j) => {
            const tool = TOOL_MAP[j.tool];
            const [bg, fg] = STATE_STYLE[j.state] || STATE_STYLE.cancelled;
            return (
              <li key={j.id} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="font-bold text-[15.5px]">{tool?.title || j.tool}</div>
                  <span className="tag" style={{ background: bg, color: fg }}>
                    {j.state}
                  </span>
                  <span className="faint text-[13px] ml-auto">{fmtDate(j.createdAt)}</span>
                </div>
                <div className="faint text-[13px] mt-1.5">
                  {j.inputs.map((f) => f.name).join(", ") || "files expired"}
                </div>
                {j.message && <div className="text-[13.5px] muted mt-1.5">{j.message}</div>}
                {j.error && (
                  <div className="text-[13.5px] mt-1.5" style={{ color: "var(--accent-deep)" }}>
                    {j.error}
                  </div>
                )}
                {j.outputs.length > 0 && (
                  <ul className="flex flex-col gap-2 mt-3">
                    {j.outputs.map((o) => (
                      <li key={o.fileId} className="result-row">
                        <FileBadge ext={o.ext} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-semibold truncate">{o.name}</div>
                          <div className="faint text-[12.5px]">{fmtBytes(o.size)}</div>
                        </div>
                        <a className="btn btn-primary btn-sm" href={o.downloadUrl}>
                          <IconDownload size={14} /> Download
                        </a>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => removeOutput(o.fileId)}
                          aria-label="Delete file now"
                        >
                          <IconTrash size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
