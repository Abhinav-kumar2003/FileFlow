import Link from "next/link";
import { TOOLS } from "@/lib/tools";

export default function Footer() {
  const pdf = TOOLS.filter((t) => t.category === "pdf").slice(0, 6);
  const conv = TOOLS.filter((t) => t.category === "convert").slice(0, 6);
  const img = TOOLS.filter((t) => t.category === "image").slice(0, 6);
  const media = TOOLS.filter((t) => t.category === "media").slice(0, 6);
  const ai = TOOLS.filter((t) => t.category === "ai").slice(0, 6);
  return (
    <footer className="site-footer">
      <div className="wrap py-12 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="logo" style={{ fontSize: 18 }}>
            <span className="seal" aria-hidden>
              f*
            </span>
            FileFlow
          </Link>
          <p className="muted mt-3 text-[14.5px] leading-relaxed max-w-[240px]">
            Every file. Every format. One powerful workspace — that opens like a letter.
          </p>
          <p className="hand text-[19px] mt-3" style={{ color: "var(--accent)" }}>
            made with care, by Abhinav Kumar
          </p>
        </div>
        <FootCol title="PDF tools" links={pdf} />
        <FootCol title="Convert" links={conv} />
        <FootCol title="Images" links={img} />
        <FootCol title="Audio · Video" links={media} />
        <FootCol title="AI" links={ai} />
      </div>
      <div className="wrap pb-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px] faint">
        <span>© {new Date().getFullYear()} FileFlow</span>
        <Link href="/privacy">Privacy & file retention</Link>
        <Link href="/about">About</Link>
        <Link href="/history">History</Link>
        <span className="ml-auto">Files auto-delete after 2 hours</span>
      </div>
    </footer>
  );
}

function FootCol({ title, links }: { title: string; links: { slug: string; title: string }[] }) {
  return (
    <div>
      <div className="eyebrow mb-3">{title}</div>
      <ul className="flex flex-col gap-2 text-[14.5px]">
        {links.map((l) => (
          <li key={l.slug}>
            <Link href={`/tools/${l.slug}`}>{l.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
