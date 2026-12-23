# FileFlow

**Every File. Every Format. One Powerful Workspace.**

FileFlow turns the ForYou design language — the warm paper tones, the rounded
cards, the handwritten accents, the little red seal — into a full file
processing platform: PDF tools, document conversion, image/audio/video
processing, OCR and AI document intelligence, all backed by real engines
(LibreOffice, FFmpeg, Tesseract, PyMuPDF, pdf2docx, Sharp) and a background
job queue.

> The UI is an *evolution* of ForYou, not a new template: same palette
> (`#f3eee6` paper, `#e8364f` accent, pastel pink/lilac/butter/mint/sky/coral),
> same fonts (Bricolage Grotesque Variable, Instrument Serif, Caveat), same
> spring easing `cubic-bezier(.22,1,.36,1)`, pill buttons, 14–28px card radii
> and layered soft shadows.

---

## Feature map (45 tools, all real)

| Category | Tools |
| --- | --- |
| **PDF** (14) | Merge, Split (every page / ranges / half), Extract pages, Delete pages, Organize (reorder + rotate + delete), Rotate, Page numbers, Compress (low / recommended / extreme with before→after stats), Watermark, Protect (AES-256), Unlock, Metadata (strip / set), PDF→images, Images→PDF |
| **Convert** (12) | PDF→Word, Word/ODT/RTF→PDF, PDF→PowerPoint, PowerPoint→PDF, PDF→Excel (table detection), Excel/CSV→PDF, PDF→Text, Text/MD/HTML/RTF→PDF, Markdown→DOCX/HTML/PDF/ODT, HTML→PDF, CSV→Excel, Excel→CSV |
| **Image** (6) | Convert (PNG/JPG/WebP/AVIF/TIFF/BMP/GIF/ICO incl. SVG rasterize), Compress (quality slider or target-KB search), Resize (%/pixels, fit/cover/stretch), Crop (% margins / exact box), Rotate & flip, Remove background (uniform color, flood-fill) |
| **Audio & Video** (8) | Audio convert (MP3/WAV/AAC/FLAC/OGG/M4A/Opus/WMA + bitrate + sample rate), Compress audio, Trim audio, Video convert (MP4/MOV/WebM/MKV/AVI + resolution + fps + quality), Compress video, Trim video, Video→GIF (palette two-pass), Extract audio |
| **AI** (5) | Summarize (key points / narrative / notes / FAQ / actions / outline — map-reduce for long docs), Ask your document (grounded chat), Translate (18 languages, structure-preserving), OCR scanned PDF (searchable PDF), OCR image |

### Platform features

- Drag-and-drop upload with per-file progress, magic-byte validation and
  friendly errors; homepage "drop anything" flow that suggests matching tools
- Smart file analysis after upload (pages, duration, dimensions, sheets,
  encryption) with actionable recommendations ("This PDF is relatively large —
  compress it…")
- Background job queue with job IDs, live progress + stage, cancel, timeouts,
  honest failure messages
- Signed, expiring download links; batch results zipped; inline previews
- Processing history page; recent tools stored locally (localStorage)
- PWA manifest + service worker (installable, offline shell)
- Mobile-first responsive; keyboard accessible; `prefers-reduced-motion` honored

## Architecture

```
fileflow/
├─ src/
│  ├─ app/                    # Next.js 16 App Router
│  │  ├─ api/upload           # POST — validate + store + probe
│  │  ├─ api/jobs[/id]        # POST create, GET status, DELETE cancel
│  │  ├─ api/files/[id]…      # GET signed download / preview, DELETE
│  │  ├─ api/ai/ask           # POST grounded document chat
│  │  ├─ api/health           # GET health-check
│  │  ├─ page.tsx             # homepage (hero uploader, categories…)
│  │  ├─ tools/[slug]         # data-driven tool pages (45)
│  │  └─ history, privacy, about
│  ├─ components/             # Dropzone, ToolWorkspace, ChatPanel…
│  ├─ lib/tools.ts            # ★ single source of truth: the tool registry
│  ├─ server/
│  │  ├─ config, storage      # data dirs, random ids, signed URLs, TTL cleanup
│  │  ├─ sniff.ts             # magic-byte content validation
│  │  ├─ ratelimit.ts         # per-IP token buckets
│  │  ├─ queue.ts             # in-process job queue (states, progress, cancel)
│  │  ├─ store.ts             # job journal (file-based, swappable)
│  │  ├─ probe.ts             # smart analysis + recommendations
│  │  └─ processors/          # pdf / doc / img / av / ai implementations
│  └─ instrumentation.ts      # boot: dirs + TTL cleanup loop
├─ py/                        # python engines: pdfops, docops, imgops, ocr, zipfiles
├─ prisma/schema.prisma       # production PostgreSQL seam (Users/Jobs/Files)
├─ Dockerfile                 # node22 + libreoffice + ffmpeg + tesseract + python
├─ docker-compose.yml         # app + optional PostgreSQL
└─ scripts/test_fileflow.py   # 68-case end-to-end suite
```

**Security & privacy**: extension whitelist + magic-byte sniffing; random
server-side ids (no user paths, no traversal); sanitized download filenames;
HMAC-signed expiring links; per-IP rate limits; argument-array subprocess calls
(no shell, no injection); per-job timeouts and scratch dirs; uploads never
executed; automatic 2-hour deletion of everything; AI tools require explicit
consent before any text leaves the server.

## Run locally (no Docker)

Requirements: Node 20+, Python 3.12, LibreOffice, FFmpeg, Tesseract (`apt
install libreoffice ffmpeg tesseract-ocr`), plus `pip install -r
requirements.txt`.

```bash
npm install
cp .env.example .env       # optional — defaults work
npm run dev                # http://localhost:3000
```

## Test everything

```bash
npm run dev &              # server on :3000
python3 scripts/test_fileflow.py http://localhost:3000
```

The suite uploads real files and exercises **all 68 cases** — every tool,
output validation (PDFs open, images parse, containers list, media probe),
plus negative security tests (renamed binaries, wrong tool types, empty
files, unsigned downloads). Current status: **68/68 passing**.

## Deploy

### Docker (recommended for the processing engines)

```bash
docker compose up --build          # app on :3000, optional Postgres on :5432
```

The image bundles LibreOffice, FFmpeg, Tesseract and the Python stack; `/data`
is a volume holding temporary files and the job journal.

### Vercel + separate workers

The frontend/API layer is a standard Next.js app, but **do not run file
processing on Vercel serverless functions** — LibreOffice/FFmpeg/Pipeline
workers belong on a container platform (Fly.io, Railway, Render, ECS). Deploy
the UI on Vercel and point job execution at your worker deployment, or run the
whole thing in one container as above.

### Scaling seams (already isolated in code)

| Dev (default) | Production swap |
| --- | --- |
| Job journal `src/server/store.ts` (JSON) | PostgreSQL via `prisma/schema.prisma` (models ready) |
| In-process queue `src/server/queue.ts` | BullMQ + Redis — `submitJob`/`execute` map 1:1 |
| Local temp storage `src/server/storage.ts` | S3-compatible object storage behind the same signed-URL interface |
| Per-IP memory rate limiter | Redis-backed limiter (same `rateLimit` signature) |

### Environment

See `.env.example` — data dir, TTL hours, upload cap, job concurrency/timeout,
binary paths and the HMAC secret.

## Honesty notes (per the project rules)

- Every conversion runs a real engine; when a conversion can't preserve
  formatting (e.g. PDF→Word layout recovery), the UI says so before you upload.
- Compression never fakes numbers: if a PDF is already optimal, the tool tells
  you instead of returning a bigger file.
- OCR and AI tools state clearly what leaves the server and ask for consent.
- Legacy `.doc`/`.xls`/`.ppt` inputs are routed through LibreOffice; `.doc`
  text extraction for AI requires conversion first (the tool explains this).

---

Designed and made by Abhinav Kumar — the ForYou identity, evolved.
