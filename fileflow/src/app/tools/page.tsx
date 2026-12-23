import Link from "next/link";
import { CATEGORY_META, TOOLS } from "@/lib/tools";
import { ToolGlyph } from "@/components/ToolGlyph";
import type { ToolCategory } from "@/lib/types";

export const metadata = {
  title: "All tools",
  description: "Every FileFlow tool — PDF, document conversion, images, audio, video and AI.",
};

export default async function ToolsPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  const active = (c && c in CATEGORY_META ? c : null) as ToolCategory | null;
  const cats = Object.entries(CATEGORY_META) as [ToolCategory, (typeof CATEGORY_META)[ToolCategory]][];
  const shown = active ? TOOLS.filter((t) => t.category === active) : TOOLS;

  return (
    <div className="wrap py-12">
      <div className="eyebrow">The full toolbox</div>
      <h1 className="h2 mt-1.5">All {TOOLS.length} tools</h1>
      <p className="muted mt-2 max-w-[600px]">
        Every tool runs for free, needs no account, and processes files on the server with real
        engines — no demos, no mocks.
      </p>

      <div className="flex flex-wrap gap-2 mt-7">
        <Link href="/tools" className={`chip ${!active ? "!bg-ink !text-surface" : ""}`}>
          Everything
        </Link>
        {cats.map(([key, meta]) => (
          <Link
            key={key}
            href={`/tools?c=${key}`}
            className={`chip ${active === key ? "!bg-ink !text-surface" : ""}`}
          >
            {meta.title}
          </Link>
        ))}
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4 mt-8">
        {shown.map((t) => (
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
    </div>
  );
}
