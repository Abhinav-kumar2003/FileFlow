import type { Metadata } from "next";
import { Suspense } from "react";
import ToolWorkspace from "@/components/ToolWorkspace";
import { getTool, TOOLS } from "@/lib/tools";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return { title: "Tool not found" };
  return { title: `${tool.title} — free, private, no signup`, description: tool.blurb };
}

export default async function ToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();
  return (
    <div suppressHydrationWarning>
      <Suspense
        fallback={
          <div className="wrap py-20 text-center muted">Loading the workspace…</div>
        }
      >
        <ToolWorkspace tool={tool} />
      </Suspense>
    </div>
  );
}
