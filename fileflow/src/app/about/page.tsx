import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About FileFlow",
  description: "What FileFlow is and how it works under the hood.",
};

export default function AboutPage() {
  return (
    <div className="wrap py-12 max-w-[760px]">
      <div className="eyebrow">The story</div>
      <h1 className="h2 mt-1.5">About FileFlow</h1>
      <div className="card p-7 mt-7 flex flex-col gap-5 text-[15px] leading-relaxed">
        <p>
          FileFlow started as <strong>ForYou</strong> — a little site where you wrote cards that
          opened like letters. The design you&apos;re looking at is that same design: the warm paper
          tones, the rounded cards, the handwritten accents, the little red seal. What changed is
          what&apos;s inside the envelope.
        </p>
        <p>
          Instead of greeting cards, FileFlow processes files. Real processing — LibreOffice for
          documents, FFmpeg for audio and video, Tesseract for OCR, PyMuPDF for PDFs, Sharp for
          images, and a language model for the AI tools. No simulated progress bars, no fake
          results: if a conversion can&apos;t be done, you get an honest error that says why.
        </p>
        <h2 className="h3">Under the hood</h2>
        <ul className="muted flex flex-col gap-1.5 list-disc pl-5">
          <li>Next.js (React + TypeScript + Tailwind) with a job queue and background workers</li>
          <li>Python service scripts for PDF and document engines, isolated per job</li>
          <li>Signed expiring download links, magic-byte validation, rate limiting, strict timeouts</li>
          <li>Everything self-contained — swap in PostgreSQL, Redis/BullMQ and S3 for scale</li>
        </ul>
        <p className="hand text-[22px]" style={{ color: "var(--accent)" }}>
          designed & made by Abhinav Kumar
        </p>
        <Link href="/" className="btn btn-ghost self-start">← Back to the workspace</Link>
      </div>
    </div>
  );
}
