"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { FileMeta, Job, ToolDef } from "@/lib/types";
import { fmtBytes } from "@/lib/format";
import { useRecents } from "@/stores/recents";
import Dropzone, { FileBadge } from "./Dropzone";
import ChatPanel from "./ChatPanel";
import { IconDownload, IconEye } from "./Icons";
import { ToolGlyph } from "./ToolGlyph";

type Step = "upload" | "configure" | "processing" | "results";

export default function ToolWorkspace({ tool }: { tool: ToolDef }) {
  const searchParams = useSearchParams();
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [recommendations, setRecommendations] = useState<Record<string, string | null>>({});
  const [adopting, setAdopting] = useState(false);
  const [options, setOptions] = useState<Record<string, unknown>>(() => {
    const init: Record<string, unknown> = {};
    for (const o of tool.options) {
      if (o.default !== undefined) init[o.key] = o.default;
    }
    return init;
  });
  const [consented, setConsented] = useState(false);
  const [step, setStep] = useState<Step>("upload");
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pushRecent = useRecents((s) => s.pushRecent);

  useEffect(() => {
    pushRecent(tool.slug);
  }, [tool.slug, pushRecent]);

  // adopt a file uploaded on another page (e.g. the homepage QuickStart)
  const adoptId = searchParams.get("files");
  useEffect(() => {
    if (!adoptId || adopting) return;
    setAdopting(true);
    (async () => {
      try {
        const res = await fetch(`/api/files/${adoptId}`);
        const data = await res.json();
        if (res.ok && data.file && tool.accept.includes(data.file.ext)) {
          setFiles([data.file]);
          if (data.recommendation) setRecommendations((r) => ({ ...r, [data.file.id]: data.recommendation }));
        }
      } catch {
        /* expired — the normal dropzone shows */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adoptId]);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const stopPoll = () => { if (pollRef.current) clearInterval(pollRef.current); pollRef.current = null; };

  const startPolling = useCallback((jobId: string) => {
    stopPoll();
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${jobId}`);
        const data = await res.json();
        if (data.job) {
          setJob(data.job);
          if (data.job.state === "done" || data.job.state === "error" || data.job.state === "cancelled") {
            stopPoll();
            setStep("results");
          } else {
            setStep("processing");
          }
        }
      } catch {
        /* transient network error — keep polling */
      }
    }, 1200);
  }, []);

  const onError = useCallback((msg: string) => {
    setError(msg);
    window.setTimeout(() => setError((cur) => (cur === msg ? null : cur)), 7000);
  }, []);

  const onUploaded = useCallback((file: FileMeta, rec: string | null) => {
    setFiles((f) => (tool.multiple ? [...f, file] : [file]));
    setRecommendations((r) => ({ ...r, [file.id]: rec }));
  }, [tool.multiple]);

  const removeFile = useCallback(async (id: string) => {
    setFiles((f) => f.filter((x) => x.id !== id));
    try { await fetch(`/api/files/${id}`, { method: "DELETE" }); } catch { /* TTL cleans up */ }
  }, []);

  const process = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: tool.slug, fileIds: files.map((f) => f.id), options }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || "Could not start the job.");
        return;
      }
      setJob(data.job);
      setStep("processing");
      startPolling(data.jobId);
    } catch {
      onError("Network error — please try again.");
    }
  }, [tool.slug, files, options, onError, startPolling]);

  const cancel = useCallback(async () => {
    if (!job) return;
    stopPoll();
    try {
      await fetch(`/api/jobs/${job.id}`, { method: "DELETE" });
    } catch { /* noop */ }
    const res = await fetch(`/api/jobs/${job.id}`);
    const data = await res.json().catch(() => null);
    if (data?.job) setJob(data.job);
    setStep("results");
  }, [job]);

  const reset = useCallback(() => {
    stopPoll();
    setFiles([]);
    setJob(null);
    setStep("upload");
    setError(null);
  }, []);

  const visibleOptions = useMemo(
    () =>
      tool.options.filter((o) => {
        if (!o.showWhen) return true;
        return String(options[o.showWhen.key]) === String(o.showWhen.equals);
      }),
    [tool.options, options]
  );

  const isChat = tool.slug === "ai-ask";
  const needsConsent = Boolean(tool.consent);

  return (
    <div className="wrap py-10 sm:py-14">
      {/* tool heading */}
      <div className="flex items-start gap-4 mb-8">
        <div
          className="tc-glyph !w-14 !h-14"
          style={{ background: "var(--pink-tint)", color: "var(--accent-deep)", boxShadow: "0 0 0 1px var(--line)" }}
        >
          <ToolGlyph slug={tool.slug} size={26} />
        </div>
        <div>
          <h1 className="h2 !text-[clamp(26px,3.4vw,38px)]">{tool.title}</h1>
          <p className="muted mt-1 max-w-[560px]">{tool.blurb}</p>
        </div>
        <Link href="/tools" className="btn btn-ghost btn-sm ml-auto flex-none">
          All tools
        </Link>
      </div>

      {tool.formatNotice && step === "upload" && (
        <div className="card p-4 mb-5 flex gap-3 items-start" style={{ background: "var(--butter-tint)", boxShadow: "0 0 0 1px #1c17181a" }}>
          <span className="tag mt-0.5" style={{ background: "#fff", color: "#7a5300" }}>Heads up</span>
          <p className="text-[14.5px]" style={{ color: "#5c4400" }}>{tool.formatNotice}</p>
        </div>
      )}

      {error && (
        <div className="card p-4 mb-5 flex gap-3 items-start anim-fade" style={{ background: "var(--pink-tint)" }}>
          <p className="text-[14.5px] font-medium" style={{ color: "var(--accent-deep)" }}>{error}</p>
          <button className="ml-auto text-[13px] underline" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      {isChat ? (
        <>
          {files.length === 0 ? (
            <Dropzone
              tool={tool}
              files={files}
              recommendations={recommendations}
              onError={onError}
              onUploaded={onUploaded}
              onRemove={removeFile}
            />
          ) : (
            <ChatPanel file={files[0]} onReset={reset} onError={onError} />
          )}
        </>
      ) : (
        <>
          {(step === "upload" || step === "configure") && (
            <div className={step === "upload" ? "" : "hidden"}>
              <Dropzone
                tool={tool}
                files={files}
                recommendations={recommendations}
                onError={onError}
                onUploaded={onUploaded}
                onRemove={removeFile}
              />
              {files.length > 0 && (
                <div className="mt-6 flex items-center gap-3">
                  <button className="btn btn-primary btn-lg" onClick={() => setStep("configure")}>
                    Continue{files.length > 1 ? ` with ${files.length} files` : ""} →
                  </button>
                  {tool.multiple && <span className="faint text-[14px]">You can add more files any time</span>}
                </div>
              )}
            </div>
          )}

          {step === "configure" && (
            <div className="anim-enter">
              <div className="grid gap-6 lg:grid-cols-[1fr_340px] items-start">
                <div className="card p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="h3">Settings</h2>
                    <button className="btn btn-ghost btn-sm" onClick={() => setStep("upload")}>
                      ← Files
                    </button>
                  </div>
                  {visibleOptions.length === 0 ? (
                    <p className="muted text-[15px]">
                      No settings needed — this tool runs with sensible defaults.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {visibleOptions.map((o) => (
                        <div key={o.key} className={o.type === "select" || o.type === "text" || o.type === "password" ? "sm:col-span-2" : ""}>
                          <label className="opt-label" htmlFor={`opt-${o.key}`}>
                            {o.label}
                          </label>
                          {o.type === "select" ? (
                            <select
                              id={`opt-${o.key}`}
                              value={String(options[o.key] ?? o.default ?? "")}
                              onChange={(e) => setOptions((s) => ({ ...s, [o.key]: e.target.value }))}
                            >
                              {o.choices?.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          ) : o.type === "range" ? (
                            <div className="flex items-center gap-3">
                              <input
                                id={`opt-${o.key}`}
                                type="range"
                                min={o.min}
                                max={o.max}
                                step={o.step}
                                value={Number(options[o.key] ?? o.default ?? o.min ?? 0)}
                                onChange={(e) => setOptions((s) => ({ ...s, [o.key]: Number(e.target.value) }))}
                              />
                              <span className="faint text-[13.5px] w-12 text-right font-semibold">
                                {String(options[o.key] ?? o.default ?? "")}
                              </span>
                            </div>
                          ) : o.type === "boolean" ? (
                            <input
                              id={`opt-${o.key}`}
                              type="checkbox"
                              className="w-5 h-5 accent-[var(--accent)]"
                              checked={Boolean(options[o.key] ?? o.default ?? false)}
                              onChange={(e) => setOptions((s) => ({ ...s, [o.key]: e.target.checked }))}
                            />
                          ) : (
                            <input
                              id={`opt-${o.key}`}
                              type={o.type === "number" ? "number" : o.type === "password" ? "password" : "text"}
                              min={o.min}
                              max={o.max}
                              placeholder={o.placeholder}
                              value={String(options[o.key] ?? "")}
                              onChange={(e) => setOptions((s) => ({ ...s, [o.key]: e.target.value }))}
                            />
                          )}
                          {o.help && <p className="faint text-[12.5px] mt-1.5">{o.help}</p>}
                        </div>
                      ))}
                    </div>
                  )}

                  {needsConsent && (
                    <label className="flex items-start gap-3 mt-6 p-4 rounded-2xl cursor-pointer" style={{ background: "var(--butter-tint)" }}>
                      <input
                        type="checkbox"
                        className="mt-1 w-5 h-5 accent-[var(--accent)]"
                        checked={consented}
                        onChange={(e) => setConsented(e.target.checked)}
                      />
                      <span className="text-[13.5px]" style={{ color: "#5c4400" }}>
                        {tool.consent}
                      </span>
                    </label>
                  )}

                  <button
                    className="btn btn-primary btn-lg mt-6 w-full sm:w-auto"
                    disabled={files.length === 0 || (needsConsent && !consented)}
                    onClick={process}
                  >
                    {needsConsent && !consented ? "Agree to continue" : `Process ${files.length > 1 ? `${files.length} files` : "file"}`}
                  </button>
                </div>

                <aside className="card p-5">
                  <div className="eyebrow mb-3">Your files</div>
                  <ul className="flex flex-col gap-2.5">
                    {files.map((f) => (
                      <li key={f.id} className="flex items-center gap-2.5">
                        <FileBadge ext={f.ext} size={32} />
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold truncate max-w-[220px]">{f.name}</div>
                          <div className="faint text-[12.5px]">{fmtBytes(f.size)}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </aside>
              </div>
            </div>
          )}

          {step === "processing" && job && (
            <div className="card p-8 sm:p-12 text-center anim-enter max-w-[560px] mx-auto">
              <div className="mx-auto mb-5 spinner" style={{ width: 34, height: 34, borderWidth: 3.5 }} />
              <h2 className="h3">Working on it…</h2>
              <p className="muted mt-1">{job.stage}</p>
              <div className="progress-track mt-6">
                <div className="progress-fill" style={{ width: `${Math.max(6, job.progress)}%` }} />
              </div>
              <p className="faint text-[13px] mt-3">{job.progress}%</p>
              <button className="btn btn-ghost btn-sm mt-6" onClick={cancel}>
                Cancel
              </button>
            </div>
          )}

          {step === "results" && job && (
            <div className="anim-enter max-w-[680px] mx-auto">
              {job.state === "done" ? (
                <>
                  <div className="text-center mb-6">
                    <div
                      className="mx-auto grid place-items-center w-16 h-16 rounded-full mb-3"
                      style={{ background: "var(--mint-tint)", color: "var(--good)", boxShadow: "0 0 0 1px var(--line)" }}
                    >
                      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 13 4 4L19 7" />
                      </svg>
                    </div>
                    <h2 className="h3">Done!</h2>
                    {job.message && <p className="muted mt-1">{job.message}</p>}
                  </div>
                  <ul className="flex flex-col gap-3">
                    {job.outputs.map((o) => (
                      <li key={o.fileId} className="result-row p-4">
                        <FileBadge ext={o.ext} size={42} />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[15px] truncate">{o.name}</div>
                          <div className="faint text-[13px]">
                            {fmtBytes(o.size)} · {o.ext.toUpperCase()}
                          </div>
                        </div>
                        {o.previewUrl && (
                          <a
                            className="btn btn-ghost btn-sm"
                            href={o.previewUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <IconEye size={15} /> Preview
                          </a>
                        )}
                        <a className="btn btn-primary btn-sm" href={o.downloadUrl}>
                          <IconDownload size={15} /> Download
                        </a>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-7 flex flex-wrap gap-3 justify-center">
                    <button className="btn btn-ghost" onClick={reset}>
                      Process another file
                    </button>
                    <Link className="btn btn-ghost" href="/">
                      Back home
                    </Link>
                  </div>
                  <p className="faint text-[12.5px] text-center mt-6">
                    Downloads stay available until automatic cleanup — files never live longer than 2 hours on this server.
                  </p>
                </>
              ) : (
                <div className="card p-8 text-center">
                  <h2 className="h3" style={{ color: job.state === "cancelled" ? "var(--ink-2)" : "var(--accent-deep)" }}>
                    {job.state === "cancelled" ? "Cancelled" : "Something went wrong"}
                  </h2>
                  <p className="muted mt-2">{job.error || "The job didn't complete."}</p>
                  <div className="mt-6 flex gap-3 justify-center">
                    <button className="btn btn-primary" onClick={reset}>Try again</button>
                    <Link className="btn btn-ghost" href="/tools">Pick another tool</Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
