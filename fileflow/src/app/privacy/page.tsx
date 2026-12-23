import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy & file retention",
  description: "How FileFlow stores, processes and deletes your files.",
};

export default function PrivacyPage() {
  return (
    <div className="wrap py-12 max-w-[760px]">
      <div className="eyebrow">The honest version</div>
      <h1 className="h2 mt-1.5">Privacy & file retention</h1>
      <div className="card p-7 mt-7 flex flex-col gap-5 text-[15px] leading-relaxed">
        <div>
          <h2 className="h3">What we store, and for how long</h2>
          <p className="muted mt-2">
            Every file you upload — original or processed result — is written to a private temporary
            directory on the server under a random unguessable name. It is deleted automatically{" "}
            <strong>2 hours</strong> after it was written, or sooner when you hit “Remove” or the
            delete button. Nothing is copied to long-term storage. Job records (tool used, file
            names, sizes, timestamps) live in a local job journal so your History page works.
          </p>
        </div>
        <div>
          <h2 className="h3">Downloads</h2>
          <p className="muted mt-2">
            Download links are HMAC-signed and expire on their own. Filesystem paths are never
            exposed, uploads are never executed, and every file&apos;s actual bytes are checked
            against its claimed format before any processing starts.
          </p>
        </div>
        <div>
          <h2 className="h3">AI tools</h2>
          <p className="muted mt-2">
            <strong>Ask your document</strong>, <strong>Summarize</strong> and{" "}
            <strong>Translate</strong> send your document&apos;s <em>text</em> (not the file itself)
            to a large language model so it can answer. These tools show a consent checkbox before
            the first run — nothing is sent until you tick it. Other tools (conversions, OCR, PDF
            operations) never leave this server.
          </p>
        </div>
        <div>
          <h2 className="h3">Your controls</h2>
          <ul className="muted mt-2 flex flex-col gap-1.5 list-disc pl-5">
            <li>Delete any file immediately from the History page or the upload list.</li>
            <li>Recently-used tools are stored only in your browser (localStorage).</li>
            <li>No accounts, no tracking cookies, no analytics in this deployment.</li>
          </ul>
        </div>
        <p className="faint text-[13.5px]">
          Self-hosting? Every retention knob is in the environment file — see{" "}
          <code className="px-1.5 py-0.5 rounded" style={{ background: "var(--bg-2)" }}>FILEFLOW_TTL_HOURS</code>{" "}
          in the README.
        </p>
        <Link href="/" className="btn btn-ghost self-start">← Back to the workspace</Link>
      </div>
    </div>
  );
}
