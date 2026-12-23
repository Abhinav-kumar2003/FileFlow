import Link from "next/link";
import QuickStart from "@/components/QuickStart";
import { CATEGORY_META, TOOLS, POPULAR_TOOLS } from "@/lib/tools";
import { ToolGlyph } from "@/components/ToolGlyph";
import type { ToolCategory } from "@/lib/types";

const STEPS = [
  {
    n: "1",
    title: "Drop your files",
    text: "Drag them in or browse. We check every file's real signature on arrival — no dodgy uploads.",
    tint: "var(--pink-tint)",
  },
  {
    n: "2",
    title: "Pick a tool & settings",
    text: "45+ tools across PDF, documents, images, audio, video and AI. Sensible defaults, full control when you want it.",
    tint: "var(--lilac-tint)",
  },
  {
    n: "3",
    title: "We do the real work",
    text: "LibreOffice, FFmpeg, Tesseract and PyMuPDF run server-side. Live progress, honest errors, no fake conversions.",
    tint: "var(--mint-tint)",
  },
  {
    n: "4",
    title: "Download & go",
    text: "Preview the result, check the size savings, download — or grab everything as one ZIP.",
    tint: "var(--sky-tint)",
  },
];

export default function HomePage() {
  const cats = Object.entries(CATEGORY_META) as [ToolCategory, (typeof CATEGORY_META)[ToolCategory]][];
  return (
    <>
      {/* ============ hero ============ */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.5]"
          style={{
            background:
              "radial-gradient(circle at 12% 8%, var(--pink-tint) 0, transparent 42%), radial-gradient(circle at 88% 12%, var(--butter-tint) 0, transparent 40%), radial-gradient(circle at 78% 85%, var(--sky-tint) 0, transparent 38%), radial-gradient(circle at 8% 90%, var(--mint-tint) 0, transparent 36%)",
          }}
        />
        <div className="wrap relative pt-14 pb-10 sm:pt-20">
          <div className="text-center max-w-[760px] mx-auto">
            <div className="chip mx-auto anim-enter" style={{ gap: 8 }}>
              <span className="dot" style={{ color: "var(--accent)" }} />
              45+ real tools · AI built in · files auto-delete in 2 hours
            </div>
            <h1
              className="anim-enter-1 font-extrabold tracking-[-0.04em] leading-[0.95] mt-5"
              style={{ fontSize: "clamp(52px, 9vw, 96px)" }}
            >
              FileFlow<span style={{ color: "var(--accent)" }}>.</span>
            </h1>
            <p className="hand anim-enter-2 mt-1" style={{ fontSize: "clamp(24px, 4vw, 34px)", color: "var(--accent-deep)" }}>
              every file. every format. one workspace.
            </p>
            <p className="muted anim-enter-2 mt-4 text-[16.5px] leading-relaxed max-w-[600px] mx-auto">
              Convert, compress, merge, edit and understand your files — PDFs, documents, images,
              audio and video. The friendly file workspace that feels like sending a letter:
              pick a tool, drop your file, get a download.
            </p>
          </div>

          <div className="max-w-[680px] mx-auto mt-9 anim-enter-3">
            <QuickStart />
          </div>
        </div>
      </section>

      {/* ============ categories ============ */}
      <section className="wrap pt-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <div className="eyebrow">What do you need today?</div>
            <h2 className="h2 mt-1.5">Pick a tool family</h2>
          </div>
          <Link href="/tools" className="btn btn-ghost btn-sm hidden sm:inline-flex">
            See all 45 tools
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map(([key, meta]) => (
            <Link
              key={key}
              href={meta.href}
              className="cat-card relative overflow-hidden"
              style={{ background: meta.tint }}
            >
              <div className="absolute -right-6 -top-8 opacity-[0.18] text-ink">
                <ToolGlyph slug={key === "pdf" ? "merge-pdf" : key === "convert" ? "pdf-to-word" : key === "image" ? "convert-image" : key === "media" ? "convert-video" : "ai-summarize"} size={120} />
              </div>
              <div className="relative">
                <div className="font-extrabold text-[19px] tracking-tight">{meta.title}</div>
                <p className="text-[14.5px] mt-1.5 opacity-80 max-w-[300px]">{meta.blurb}</p>
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {TOOLS.filter((t) => t.category === key)
                    .slice(0, 4)
                    .map((t) => (
                      <span
                        key={t.slug}
                        className="tag"
                        style={{ background: "#ffffffcc", color: "var(--ink)" }}
                      >
                        {t.title}
                      </span>
                    ))}
                  <span className="tag" style={{ background: "#ffffffcc", color: "var(--ink)" }}>
                    +{TOOLS.filter((t) => t.category === key).length - 4}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ============ popular tools ============ */}
      <section className="wrap pt-16">
        <div className="eyebrow">Most used</div>
        <h2 className="h2 mt-1.5 mb-6">Popular tools</h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {POPULAR_TOOLS.map((t) => (
            <Link key={t.slug} href={`/tools/${t.slug}`} className="tool-card">
              <span
                className="tc-glyph"
                style={{ background: CATEGORY_META[t.category].tint, color: "var(--ink)" }}
              >
                <ToolGlyph slug={t.slug} />
              </span>
              <span className="font-bold text-[15.5px] tracking-tight">{t.title}</span>
              <span className="faint text-[13.5px] leading-snug">{t.blurb}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ============ how it works ============ */}
      <section className="wrap pt-16">
        <div className="eyebrow">Four steps, one download</div>
        <h2 className="h2 mt-1.5 mb-8">How FileFlow works</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="card p-6">
              <div className="step-num" style={{ background: s.tint }}>
                {s.n}
              </div>
              <div className="font-bold text-[16.5px] mt-4 tracking-tight">{s.title}</div>
              <p className="muted text-[14px] mt-1.5 leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ============ privacy ============ */}
      <section className="wrap pt-16">
        <div
          className="card p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center gap-6 paper-dots"
          style={{ background: "var(--surface)" }}
        >
          <div
            className="grid place-items-center w-16 h-16 rounded-3xl flex-none anim-wiggle"
            style={{ background: "var(--mint-tint)", color: "var(--good)", boxShadow: "0 0 0 1px var(--line)" }}
          >
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3.5 19 6v6c0 4.4-3 7.6-7 8.5-4-.9-7-4.1-7-8.5V6l7-2.5z" />
              <path d="m9.2 11.8 2 2 3.6-3.6" />
            </svg>
          </div>
          <div className="flex-1">
            <h2 className="h3">Your files are treated like sealed letters</h2>
            <p className="muted text-[15px] mt-1.5 max-w-[640px] leading-relaxed">
              Uploads land in a private temporary store with random names, downloads use signed
              expiring links, and everything — originals and results — auto-deletes after{" "}
              <strong>2 hours</strong>. AI tools that send text to a language model always ask first.
            </p>
          </div>
          <Link href="/privacy" className="btn btn-ghost flex-none">
            Read the privacy note
          </Link>
        </div>
      </section>
    </>
  );
}
