<div align="center">
  <img src="fileflow/public/icon.svg" width="88" height="88" alt="FileFlow logo" />
  <h1>FileFlow</h1>
  <p><strong>Every File. Every Format. One Powerful Workspace.</strong></p>
  <p>
    A full-stack file processing platform with <strong>45 real tools</strong> across PDFs, documents, images, audio, video, OCR, and AI document intelligence — backed by real processing engines, a background job queue, magic-byte security, and automatic file expiration.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16.1.6-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16.1.6" />
    <img src="https://img.shields.io/badge/React-19.2.3-149ECA?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Ready" />
    <img src="https://img.shields.io/badge/Tools-45_Real_Engines-e8364f?style=for-the-badge" alt="45 Real Tools" />
  </p>

  <p>
    <a href="#-45-tools-across-5-categories">Tools Catalog</a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-api-reference">API Reference</a> •
    <a href="#-security--privacy">Security</a> •
    <a href="#-testing">Testing</a>
  </p>
</div>

---

## ✨ Why FileFlow?

FileFlow pairs a warm, tactile editorial interface (`#f3eee6` paper tones, `#e8364f` crimson seal accent, pastel category cards, `Bricolage Grotesque`, `Instrument Serif`, and `Caveat` typography) with real server-side processing engines — no fake progress bars, no simulated outputs, and no silent data retention.

- **🎯 Smart Dropzone & File Probing**: Drop any file on the homepage to automatically inspect pages, dimensions, duration, sheets, or encryption status and jump directly to matching tools with actionable suggestions.
- **⚙️ Real Multi-Engine Processing**: Powered by **PyMuPDF**, **pypdf**, **pdf2docx**, **LibreOffice**, **FFmpeg**, **Tesseract OCR**, **Sharp**, **WeasyPrint**, and LLM workflows.
- **🧵 Background Job Queue**: Non-blocking asynchronous execution with concurrency limits, live stage & progress updates, cancellation (`DELETE /api/jobs/[id]`), per-job timeouts, and isolated scratch directories.
- **🔒 Privacy by Default**: Magic-byte content sniffing, random server-side IDs, HMAC-signed expiring download/preview links, per-IP rate limiting, and automatic **2-hour TTL cleanup**.
- **📱 Installable PWA**: Offline shell via Service Worker (`public/sw.js`) + web app manifest, responsive layout, keyboard accessibility, and `prefers-reduced-motion` support.
- **💬 Honest UX**: Discloses formatting trade-offs (e.g., PDF-to-Word layout recovery) upfront, never returns an inflated "compressed" PDF if a file is already optimal, and requires explicit consent before document text is sent to AI models.

---

## 🧰 45 Tools Across 5 Categories

All tools are defined in a single registry ([`fileflow/src/lib/tools.ts`](fileflow/src/lib/tools.ts)) that drives both the UI and server-side validation/dispatch.

| Category | Count | Engines Used | Highlights |
| :--- | :---: | :--- | :--- |
| 📄 **PDF Tools** | 14 | PyMuPDF, `pypdf`, Pillow | Merge, split, organize, AES-256 protect, unlock, compress, watermark, metadata |
| 🔄 **Document Convert** | 12 | LibreOffice, `pdf2docx`, `python-docx`, `openpyxl`, `python-pptx`, WeasyPrint | Bidirectional Office ↔ PDF, PDF → Excel table extraction, Markdown/HTML/CSV |
| 🖼️ **Image Tools** | 6 | Sharp, Pillow, NumPy | Format conversion (incl. SVG rasterize), target-KB compression, resize, crop, flood-fill BG removal |
| 🎬 **Audio & Video** | 8 | FFmpeg, FFprobe | Format & bitrate conversion, trim, compress, 2-pass palette Video → GIF, audio extraction |
| 🤖 **AI & OCR** | 5 | Tesseract OCR (`eng`/`hin`), PyMuPDF, `z-ai-web-dev-sdk` | Map-reduce summarization, grounded document Q&A, 18-language translation, searchable OCR PDF |

<details>
<summary><strong>📄 PDF Tools (14) — Click to expand full list</strong></summary>

| Slug | Tool | Description |
| :--- | :--- | :--- |
| `merge-pdf` | **Merge PDF** | Combine multiple PDFs in custom order |
| `split-pdf` | **Split PDF** | Split every page, by custom ranges, or in half (auto-zipped) |
| `extract-pages` | **Extract pages** | Pull selected page ranges into a new PDF |
| `remove-pages` | **Delete pages** | Remove unwanted pages from a PDF |
| `organize-pdf` | **Organize PDF** | Reorder, rotate, and delete pages in one pass |
| `rotate-pdf` | **Rotate PDF** | Rotate all or selected pages (90°, 180°, 270°) |
| `page-numbers` | **Add page numbers** | Stamp customizable page numbering onto PDFs |
| `compress-pdf` | **Compress PDF** | Low / recommended / extreme compression with before → after stats |
| `watermark-pdf` | **Watermark PDF** | Apply customizable text watermarks |
| `protect-pdf` | **Protect PDF** | Encrypt PDFs with AES-256 password protection |
| `unlock-pdf` | **Unlock PDF** | Remove password protection from authorized PDFs |
| `pdf-metadata` | **Edit metadata** | Inspect, set, or strip title, author, subject, and keywords |
| `pdf-to-images` | **PDF to images** | Render PDF pages to PNG/JPG (bundled as ZIP for multi-page) |
| `images-to-pdf` | **Images to PDF** | Combine images into a single ordered PDF |

</details>

<details>
<summary><strong>🔄 Document Conversion (12) — Click to expand full list</strong></summary>

| Slug | Tool | Description |
| :--- | :--- | :--- |
| `pdf-to-word` | **PDF to Word** | Convert PDF to `.docx` via `pdf2docx` |
| `word-to-pdf` | **Word to PDF** | Convert `.doc`, `.docx`, `.odt`, `.rtf` to PDF via LibreOffice |
| `pdf-to-powerpoint` | **PDF to PowerPoint** | Convert PDF pages into `.pptx` slides |
| `powerpoint-to-pdf` | **PowerPoint to PDF** | Convert `.ppt`, `.pptx`, `.odp` to PDF via LibreOffice |
| `pdf-to-excel` | **PDF to Excel** | Extract detected tables into `.xlsx` workbooks |
| `excel-to-pdf` | **Excel to PDF** | Convert `.xls`, `.xlsx`, `.ods`, `.csv` to PDF |
| `pdf-to-text` | **PDF to text** | Extract plain text from PDFs |
| `text-to-pdf` | **Text to PDF** | Convert `.txt`, `.md`, `.html`, `.rtf` into styled PDFs |
| `markdown-to-docx` | **Markdown to Word** | Convert Markdown into `.docx`, `.html`, `.pdf`, or `.odt` |
| `html-to-pdf` | **HTML to PDF** | Render HTML documents into PDFs via WeasyPrint |
| `csv-to-excel` | **CSV to Excel** | Convert CSV files into formatted `.xlsx` spreadsheets |
| `excel-to-csv` | **Excel to CSV** | Export `.xlsx`/`.xls` sheets into CSV |

</details>

<details>
<summary><strong>🖼️ Image Tools (6) — Click to expand full list</strong></summary>

| Slug | Tool | Description |
| :--- | :--- | :--- |
| `convert-image` | **Convert image** | Convert between PNG, JPG, WebP, AVIF, TIFF, BMP, GIF, ICO (supports SVG input) |
| `compress-image` | **Compress image** | Optimize by quality slider or binary-search target file size (KB) |
| `resize-image` | **Resize image** | Resize by percentage or pixel dimensions (`fit`, `cover`, `stretch`) |
| `crop-image` | **Crop image** | Crop by percentage margins or exact pixel coordinates |
| `rotate-image` | **Rotate & flip image** | 90° steps, free-angle rotation, horizontal/vertical flips |
| `remove-bg` | **Remove background** | Uniform/white background flood-fill transparency removal |

</details>

<details>
<summary><strong>🎬 Audio & Video Tools (8) — Click to expand full list</strong></summary>

| Slug | Tool | Description |
| :--- | :--- | :--- |
| `convert-audio` | **Convert audio** | Convert across MP3, WAV, AAC, FLAC, OGG, M4A, Opus, WMA with bitrate & sample rate |
| `compress-audio` | **Compress audio** | Reduce audio file size with configurable bitrate |
| `trim-audio` | **Trim audio** | Cut audio segments by start/end timestamps |
| `convert-video` | **Convert video** | Transcode MP4, MOV, WebM, MKV, AVI with resolution, FPS & quality presets |
| `compress-video` | **Compress video** | Shrink video size with H.264/VP9 quality presets |
| `trim-video` | **Trim video** | Cut video clips by start/end timestamps |
| `video-to-gif` | **Video to GIF** | High-quality two-pass palette GIF generation with configurable FPS & width |
| `extract-audio` | **Extract audio** | Rip audio tracks from video files into MP3/WAV/AAC/FLAC/OGG |

</details>

<details>
<summary><strong>🤖 AI & OCR Tools (5) — Click to expand full list</strong></summary>

| Slug | Tool | Description |
| :--- | :--- | :--- |
| `ai-summarize` | **Summarize document** | Key points, narrative, study notes, FAQ, action items, or outline (map-reduce for long docs) |
| `ai-ask` | **Ask your document** | Grounded conversational Q&A over uploaded documents |
| `ai-translate` | **Translate document** | Structure-preserving translation across 18 languages |
| `ocr-pdf` | **OCR scanned PDF** | Generate searchable PDFs or extracted text using Tesseract OCR |
| `ocr-image` | **Extract text (OCR)** | Extract text from images using Tesseract (`eng` + `hin`) |

</details>

---

## 🏗️ Architecture

```mermaid
flowchart LR
    UI["Next.js 16 App Router UI<br/>(Dropzone · ToolWorkspace · ChatPanel)"]
    API["API Routes<br/>(/api/upload · /api/jobs · /api/files · /api/ai/ask)"]
    Sniff["Security & Probe<br/>(Magic Bytes · Rate Limit · Metadata)"]
    Queue["In-Process Job Queue<br/>(Concurrency Cap · Timeout · Cancel)"]

    subgraph Engines["Processing Engines"]
        Sharp["Sharp (Images)"]
        Py["Python 3.12<br/>(pdfops · docops · imgops · ocr · zipfiles)"]
        Sys["System Binaries<br/>(LibreOffice · FFmpeg · Tesseract)"]
        AI["AI SDK<br/>(Summarize · Translate · Ask)"]
    end

    Store["Local Storage & Journal<br/>(HMAC Signed URLs · 2h TTL Cleanup)"]

    UI --> API
    API --> Sniff
    Sniff --> Queue
    Queue --> Sharp
    Queue --> Py
    Queue --> Sys
    Queue --> AI
    Sharp --> Store
    Py --> Store
    Sys --> Store
    AI --> Store
    Store -->|Signed Preview / Download| UI
```

### Repository Layout

```text
FileFlow/
├── README.md                          # Project documentation
├── scripts/
│   └── test_fileflow.py               # 68-case live end-to-end test suite
└── fileflow/
    ├── Dockerfile                     # Node 22 + Python 3.12 + LibreOffice + FFmpeg + Tesseract
    ├── docker-compose.yml             # App service + optional PostgreSQL 17 service
    ├── .env.example                   # Server configuration template
    ├── package.json                   # Next.js 16, React 19, Sharp, Zod, Zustand, Tailwind 4
    ├── requirements.txt               # Python processing dependencies
    ├── next.config.ts                 # Standalone output + HTTP security headers
    ├── prisma/
    │   └── schema.prisma              # Production PostgreSQL schema seam (User / Job / File)
    ├── py/
    │   ├── pdfops.py                  # PyMuPDF & pypdf PDF operations
    │   ├── docops.py                  # Document conversion, table extraction & WeasyPrint
    │   ├── imgops.py                  # Pillow & NumPy image operations
    │   ├── ocr.py                     # Tesseract OCR & searchable PDF builder
    │   └── zipfiles.py                # Multi-output ZIP archive packager
    ├── testdata/                      # Real sample files for all formats & negative tests
    ├── public/                        # PWA icons, fonts, and service worker (sw.js)
    └── src/
        ├── instrumentation.ts         # Server boot: directories & 10-min TTL cleanup loop
        ├── lib/
        │   ├── tools.ts               # Single source of truth for all 45 tools
        │   ├── types.ts               # Shared TypeScript contracts
        │   └── format.ts              # Formatting helpers
        ├── stores/
        │   └── recents.ts             # LocalStorage recent tools store
        ├── components/                # Dropzone, ToolWorkspace, QuickStart, ChatPanel, Header, Footer
        ├── app/
        │   ├── page.tsx               # Homepage with universal dropzone & categories
        │   ├── tools/                 # Directory + dynamic /tools/[slug] pages
        │   ├── history/               # Job history view
        │   ├── privacy/ & about/      # Retention policy & architecture overview
        │   └── api/                   # REST endpoints (upload, jobs, files, ai/ask, health)
        └── server/
            ├── config.ts              # Data dirs, limits, binary paths, persisted HMAC secret
            ├── sniff.ts               # Magic-byte validation
            ├── probe.ts               # Post-upload metadata & smart recommendations
            ├── ratelimit.ts           # Per-IP token-bucket rate limiter
            ├── queue.ts               # Background job queue & cancellation
            ├── store.ts               # JSON job journal (swappable for Prisma)
            ├── storage.ts             # File storage, HMAC link signing & TTL cleanup
            ├── proc.ts                # Argument-array subprocess runner (no shell)
            └── processors/            # pdf, doc, img, av, ai, util implementations
```

---

## 🔒 Security & Privacy

- **Magic-Byte Sniffing (`sniff.ts`)**: Rejects mismatched extensions (e.g., a `.png` renamed to `.pdf`) and empty files at upload time.
- **No User Paths or Traversal**: Every upload and output gets a random server-generated ID (`nanoid`); download filenames are sanitized.
- **HMAC-Signed Expiring URLs**: `/api/files/[id]/download` and `/api/files/[id]/preview` require valid HMAC signatures tied to the persisted server secret.
- **Subprocess Isolation**: External engines (`python3`, `soffice`, `ffmpeg`, `tesseract`) are invoked via argument arrays (`proc.ts`) — never via shell interpolation — inside per-job scratch directories with hard timeouts.
- **Rate Limiting & Security Headers**: Per-IP token buckets on uploads and job creation, plus `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and `Permissions-Policy`.
- **Automatic Deletion**: Temporary uploads, outputs, and expired records are purged automatically after **2 hours** (configurable via `FILEFLOW_TTL_HOURS`), and users can delete files immediately via `DELETE /api/files/[id]`.

---

## 📡 API Reference

| Method & Endpoint | Purpose |
| :--- | :--- |
| `POST /api/upload` | Validate extension + magic bytes, store upload, probe file metadata & recommendations |
| `POST /api/jobs` | Validate tool & options against `tools.ts`, enqueue background processing job (`202`) |
| `GET /api/jobs` | List recent jobs (up to 50) with fresh signed output URLs |
| `GET /api/jobs/[id]` | Poll live job state, progress percentage, stage label, and output links |
| `DELETE /api/jobs/[id]` | Cancel a queued or running job |
| `GET /api/files/[id]` | Fetch upload metadata and smart tool recommendation |
| `DELETE /api/files/[id]` | Immediately delete an uploaded or output file from disk |
| `GET /api/files/[id]/download` | Download output file (requires valid HMAC signature) |
| `GET /api/files/[id]/preview` | Stream inline preview for supported media/documents (requires valid HMAC signature) |
| `POST /api/ai/ask` | Grounded synchronous Q&A over an uploaded document |
| `GET /api/health` | Health check reporting storage, job journal status, and configured binary paths |

---

## 🚀 Quick Start

### Option 1: Docker Compose (Recommended)

Docker bundles Node.js 22, Python 3.12, LibreOffice, FFmpeg, Tesseract (`eng` + `hin`), fonts, and an optional PostgreSQL 17 container out of the box:

```bash
cd fileflow
docker compose up -d --build
```

- **App URL**: `http://localhost:3000`
- **Health Check**: `http://localhost:3000/api/health`
- **PostgreSQL** *(optional seam)*: `localhost:5432` (`postgres:17-alpine`)
- **Stop Stack**: `docker compose down`

### Option 2: Run Locally (Without Docker)

**Prerequisites**:
- Node.js `>= 20`
- Python `3.12`
- System binaries: `libreoffice`, `ffmpeg` (includes `ffprobe`), `tesseract-ocr`

```bash
cd fileflow

# 1. Install Node dependencies
npm install

# 2. Install Python processing engines
pip install -r requirements.txt

# 3. Configure environment (optional — sensible defaults work)
cp .env.example .env

# 4. Start development server on http://localhost:3000
npm run dev
```

---

## ⚙️ Environment Variables

All tunable settings live in [`fileflow/.env.example`](fileflow/.env.example) and [`fileflow/src/server/config.ts`](fileflow/src/server/config.ts):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `FILEFLOW_DATA_DIR` | `./data` (`/data` in Docker) | Directory for temporary uploads, outputs, `jobs.json`, and `.secret` |
| `FILEFLOW_TTL_HOURS` | `2` | Hours before temporary files are permanently deleted |
| `FILEFLOW_MAX_UPLOAD_MB` | `100` | Maximum per-file upload size in MB |
| `FILEFLOW_MAX_JOBS` | `2` (`3` in Docker Compose) | Maximum concurrent processing jobs |
| `FILEFLOW_JOB_TIMEOUT_MS` | `600000` | Hard timeout per job in milliseconds (10 minutes) |
| `FILEFLOW_PYTHON` | `python3` | Python interpreter binary path |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `ffmpeg` / `ffprobe` | Optional explicit paths to FFmpeg binaries |
| `SOFFICE_PATH` | `soffice` | Optional explicit path to LibreOffice binary |
| `TESSERACT_PATH` | `tesseract` | Optional explicit path to Tesseract OCR binary |
| `FILEFLOW_SECRET` | Auto-generated | HMAC secret for signed download links (persisted in `FILEFLOW_DATA_DIR/.secret` if empty) |

---

## 🧪 Testing

The end-to-end test suite in [`scripts/test_fileflow.py`](scripts/test_fileflow.py) uploads real fixture files from `fileflow/testdata/`, executes all tools via the live HTTP API, polls jobs to completion, and validates every generated output (opening PDFs with PyMuPDF, images with Pillow, Office files with `python-docx`/`openpyxl`/`python-pptx`, ZIP archives, and media with `ffprobe`), alongside security tests (renamed binaries, wrong tool types, empty files, unsigned downloads).

```bash
# Ensure FileFlow is running on http://localhost:3000, then run:
python3 scripts/test_fileflow.py http://localhost:3000

# Or filter to a specific tool substring:
python3 scripts/test_fileflow.py http://localhost:3000 compress-pdf
```

*(Note: update `TD` in `scripts/test_fileflow.py` to your local `fileflow/testdata` path if running outside the container path.)*

---

## 📈 Production Scaling Seams

FileFlow isolates infrastructure boundaries so you can scale out without rewriting tool logic:

| Component | Default (Single Node / Dev) | Production Swap |
| :--- | :--- | :--- |
| **Job Journal** | [`src/server/store.ts`](fileflow/src/server/store.ts) (JSON file) | PostgreSQL via [`prisma/schema.prisma`](fileflow/prisma/schema.prisma) |
| **Job Queue** | [`src/server/queue.ts`](fileflow/src/server/queue.ts) (In-process) | BullMQ + Redis (`submitJob` / `execute` map 1:1) |
| **File Storage** | [`src/server/storage.ts`](fileflow/src/server/storage.ts) (Local disk) | S3-compatible object storage behind the same signed-URL interface |
| **Rate Limiter** | [`src/server/ratelimit.ts`](fileflow/src/server/ratelimit.ts) (In-memory buckets) | Redis-backed token bucket with the same `rateLimit()` signature |

> **Deployment tip**: Avoid running LibreOffice/FFmpeg/Python workers inside serverless functions with tight execution/binary limits — deploy the full container on Fly.io, Railway, Render, ECS, or any Docker host, or deploy the UI separately with dedicated container workers.

---

<div align="center">
  <p><strong>Designed &amp; built by Abhinav Kumar</strong></p>
</div>
