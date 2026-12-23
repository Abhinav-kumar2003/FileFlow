import type { ToolDef, ToolCategory } from "./types";

/**
 * The single source of truth: every tool in FileFlow.
 * The UI (tool grid, /tools directory, tool pages) and the server
 * (/api/jobs processor dispatch, validation) both read this registry.
 */

export const CATEGORY_META: Record<
  ToolCategory,
  { title: string; blurb: string; tint: string; glyphTint: string; href: string }
> = {
  pdf: {
    title: "PDF tools",
    blurb: "Merge, split, organize, compress, secure and sign PDFs.",
    tint: "var(--pink-tint)",
    glyphTint: "var(--pink)",
    href: "/tools?c=pdf",
  },
  convert: {
    title: "Convert documents",
    blurb: "PDF, Word, PowerPoint, Excel, text, HTML and Markdown.",
    tint: "var(--lilac-tint)",
    glyphTint: "var(--lilac)",
    href: "/tools?c=convert",
  },
  image: {
    title: "Image tools",
    blurb: "Convert, resize, crop and compress every common image format.",
    tint: "var(--mint-tint)",
    glyphTint: "var(--mint)",
    href: "/tools?c=image",
  },
  media: {
    title: "Audio & video",
    blurb: "Convert, compress and trim audio and video with FFmpeg.",
    tint: "var(--sky-tint)",
    glyphTint: "var(--sky)",
    href: "/tools?c=media",
  },
  ai: {
    title: "AI tools",
    blurb: "Summarize, ask questions, translate and OCR your documents.",
    tint: "var(--butter-tint)",
    glyphTint: "var(--butter)",
    href: "/tools?c=ai",
  },
};

const PDF_EXT = ["pdf"];
const IMG_MAIN = ["png", "jpg", "jpeg", "webp", "avif", "tiff", "tif", "bmp", "gif", "svg", "ico"];

function opt(
  key: string,
  label: string,
  type: ToolDef["options"][number]["type"],
  extra: Partial<ToolDef["options"][number]> = {}
): ToolDef["options"][number] {
  return { key, label, type, ...extra } as ToolDef["options"][number];
}

export const TOOLS: ToolDef[] = [
  /* ================= PDF ================= */
  {
    slug: "merge-pdf",
    title: "Merge PDF",
    blurb: "Combine several PDFs into one document, in your chosen order.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: true,
    outputs: ["pdf"],
    processor: "pdf.merge",
    popular: true,
    options: [],
  },
  {
    slug: "split-pdf",
    title: "Split PDF",
    blurb: "Split one PDF into many — every page, fixed ranges, or extract pages.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf", "zip"],
    processor: "pdf.split",
    popular: true,
    options: [
      opt("mode", "Split mode", "select", {
        choices: [
          { value: "every", label: "Every page becomes a PDF" },
          { value: "ranges", label: "Custom ranges" },
          { value: "half", label: "Split in half" },
        ],
        default: "every",
      }),
      opt("ranges", "Ranges", "text", {
        placeholder: "e.g. 1-3, 5, 8-10",
        help: "Only used when split mode is “Custom ranges”.",
        showWhen: { key: "mode", equals: "ranges" },
      }),
    ],
  },
  {
    slug: "extract-pages",
    title: "Extract pages",
    blurb: "Pull selected pages out of a PDF and save them as a new file.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.extract",
    options: [
      opt("pages", "Pages to keep", "text", {
        placeholder: "e.g. 1-3, 5, 8-10",
        help: "Ranges and single page numbers, comma separated.",
      }),
    ],
  },
  {
    slug: "remove-pages",
    title: "Delete pages",
    blurb: "Remove the pages you don't need and keep the rest.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.remove",
    options: [
      opt("pages", "Pages to delete", "text", {
        placeholder: "e.g. 2, 5-7",
      }),
    ],
  },
  {
    slug: "organize-pdf",
    title: "Organize PDF",
    blurb: "Visually rearrange, rotate and duplicate pages, then rebuild the PDF.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.organize",
    options: [
      opt("order", "Page order", "text", {
        placeholder: "e.g. 3,1,2,4-6",
        help: "The full new sequence. Leave empty to keep current order.",
      }),
      opt("rotate", "Rotate all pages", "select", {
        choices: [
          { value: "0", label: "No rotation" },
          { value: "90", label: "90° clockwise" },
          { value: "180", label: "180°" },
          { value: "270", label: "90° counter-clockwise" },
        ],
        default: "0",
      }),
      opt("delete", "Pages to delete", "text", { placeholder: "e.g. 2, 5-7 (optional)" }),
    ],
  },
  {
    slug: "rotate-pdf",
    title: "Rotate PDF",
    blurb: "Turn every page (or selected pages) by 90°, 180° or 270°.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.rotate",
    options: [
      opt("rotation", "Rotation", "select", {
        choices: [
          { value: "90", label: "90° clockwise" },
          { value: "180", label: "180°" },
          { value: "270", label: "90° counter-clockwise" },
        ],
        default: "90",
      }),
      opt("pages", "Pages", "text", { placeholder: "All pages if left empty", help: "e.g. 2, 5-7" }),
    ],
  },
  {
    slug: "page-numbers",
    title: "Add page numbers",
    blurb: "Stamp page numbers anywhere on the page, with your preferred style.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.pageNumbers",
    options: [
      opt("position", "Position", "select", {
        choices: [
          { value: "bottom-center", label: "Bottom center" },
          { value: "bottom-right", label: "Bottom right" },
          { value: "bottom-left", label: "Bottom left" },
          { value: "top-center", label: "Top center" },
          { value: "top-right", label: "Top right" },
          { value: "top-left", label: "Top left" },
        ],
        default: "bottom-center",
      }),
      opt("startAt", "Start numbering at", "number", { default: 1, min: 1 }),
      opt("firstNumber", "First page shows", "number", { default: 1, min: 0, help: "Value printed on the first numbered page." }),
      opt("format", "Format", "select", {
        choices: [
          { value: "n", label: "1" },
          { value: "n/total", label: "1 / 10" },
          { value: "page-n", label: "Page 1" },
          { value: "page-n-of-total", label: "Page 1 of 10" },
        ],
        default: "n",
      }),
      opt("fontSize", "Font size", "range", { min: 6, max: 24, step: 1, default: 11 }),
    ],
  },
  {
    slug: "compress-pdf",
    title: "Compress PDF",
    blurb: "Shrink PDF file size with three quality levels — see the savings up front.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: true,
    outputs: ["pdf"],
    processor: "pdf.compress",
    popular: true,
    options: [
      opt("level", "Compression level", "select", {
        choices: [
          { value: "low", label: "Low — best quality" },
          { value: "recommended", label: "Recommended — balanced" },
          { value: "extreme", label: "Extreme — smallest file" },
        ],
        default: "recommended",
      }),
    ],
  },
  {
    slug: "watermark-pdf",
    title: "Watermark PDF",
    blurb: "Stamp text diagonally across every page — confidence, draft, or your brand.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.watermark",
    options: [
      opt("text", "Watermark text", "text", { default: "CONFIDENTIAL" }),
      opt("opacity", "Opacity", "range", { min: 5, max: 60, step: 1, default: 18, help: "Percent" }),
      opt("fontSize", "Font size", "range", { min: 8, max: 96, step: 2, default: 42 }),
      opt("rotateDeg", "Angle", "select", {
        choices: [
          { value: "45", label: "45° diagonal" },
          { value: "0", label: "Horizontal" },
          { value: "90", label: "Vertical" },
        ],
        default: "45",
      }),
    ],
  },
  {
    slug: "protect-pdf",
    title: "Protect PDF",
    blurb: "Encrypt a PDF with a password so only the right people can open it.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.protect",
    options: [
      opt("password", "Password", "password", { placeholder: "Choose a strong password" }),
    ],
  },
  {
    slug: "unlock-pdf",
    title: "Unlock PDF",
    blurb: "Remove the password from a PDF you're authorized to open.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf"],
    processor: "pdf.unlock",
    options: [
      opt("password", "Current password", "password", { placeholder: "The PDF's password" }),
    ],
  },
  {
    slug: "pdf-metadata",
    title: "Edit metadata",
    blurb: "View and rewrite PDF metadata — or strip every trace of it.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf", "json"],
    processor: "pdf.metadata",
    options: [
      opt("mode", "What to do", "select", {
        choices: [
          { value: "strip", label: "Remove all metadata" },
          { value: "set", label: "Set custom metadata" },
        ],
        default: "strip",
      }),
      opt("title", "Title", "text", { showWhen: { key: "mode", equals: "set" } }),
      opt("author", "Author", "text", { showWhen: { key: "mode", equals: "set" } }),
      opt("subject", "Subject", "text", { showWhen: { key: "mode", equals: "set" } }),
      opt("keywords", "Keywords", "text", { showWhen: { key: "mode", equals: "set" } }),
    ],
  },
  {
    slug: "pdf-to-images",
    title: "PDF to images",
    blurb: "Render each PDF page as a sharp PNG, JPG or WebP image.",
    category: "pdf",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["png", "jpg", "webp", "zip"],
    processor: "pdf.toImages",
    options: [
      opt("format", "Image format", "select", {
        choices: [
          { value: "png", label: "PNG" },
          { value: "jpg", label: "JPG" },
          { value: "webp", label: "WebP" },
        ],
        default: "png",
      }),
      opt("dpi", "Resolution", "select", {
        choices: [
          { value: "96", label: "Screen — 96 DPI" },
          { value: "150", label: "Good — 150 DPI" },
          { value: "220", label: "High — 220 DPI" },
        ],
        default: "150",
      }),
    ],
  },
  {
    slug: "images-to-pdf",
    title: "Images to PDF",
    blurb: "Turn JPG, PNG and other images into a single tidy PDF.",
    category: "pdf",
    accept: IMG_MAIN,
    multiple: true,
    outputs: ["pdf"],
    processor: "pdf.fromImages",
    options: [
      opt("pageSize", "Page size", "select", {
        choices: [
          { value: "fit", label: "Fit to each image" },
          { value: "a4", label: "A4 portrait" },
          { value: "letter", label: "US Letter" },
        ],
        default: "fit",
      }),
      opt("margin", "Margin", "range", { min: 0, max: 60, step: 2, default: 0, help: "Only for A4/Letter." }),
    ],
  },

  /* ================= Convert documents ================= */
  {
    slug: "pdf-to-word",
    title: "PDF to Word",
    blurb: "Convert PDF files into editable DOCX documents with layout recovery.",
    category: "convert",
    accept: PDF_EXT,
    multiple: true,
    outputs: ["docx"],
    processor: "doc.pdfToWord",
    popular: true,
    options: [],
    formatNotice:
      "PDF is a fixed layout format — complex tables and columns are rebuilt as faithfully as the converter allows, but expect to touch up formatting.",
  },
  {
    slug: "word-to-pdf",
    title: "Word to PDF",
    blurb: "Convert DOC and DOCX documents into polished PDF files.",
    category: "convert",
    accept: ["doc", "docx", "odt", "rtf"],
    multiple: true,
    outputs: ["pdf"],
    processor: "doc.officeToPdf",
    popular: true,
    options: [],
  },
  {
    slug: "pdf-to-powerpoint",
    title: "PDF to PowerPoint",
    blurb: "Each PDF page becomes an editable slide in a PPTX deck.",
    category: "convert",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pptx"],
    processor: "doc.pdfToPpt",
    options: [],
    formatNotice: "Slides are built from page images + extracted text, so text editing is best-effort.",
  },
  {
    slug: "powerpoint-to-pdf",
    title: "PowerPoint to PDF",
    blurb: "Convert PPT and PPTX presentations into share-ready PDFs.",
    category: "convert",
    accept: ["ppt", "pptx"],
    multiple: true,
    outputs: ["pdf"],
    processor: "doc.officeToPdf",
    options: [],
  },
  {
    slug: "pdf-to-excel",
    title: "PDF to Excel",
    blurb: "Detect tables in a PDF and export them into an XLSX workbook.",
    category: "convert",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["xlsx"],
    processor: "doc.pdfToExcel",
    options: [],
    formatNotice: "Table detection works best on clearly ruled or aligned tables.",
  },
  {
    slug: "excel-to-pdf",
    title: "Excel to PDF",
    blurb: "Convert XLS, XLSX and CSV spreadsheets into clean PDF documents.",
    category: "convert",
    accept: ["xls", "xlsx", "csv"],
    multiple: true,
    outputs: ["pdf"],
    processor: "doc.officeToPdf",
    options: [],
  },
  {
    slug: "pdf-to-text",
    title: "PDF to text",
    blurb: "Extract the plain text of a PDF into a TXT file.",
    category: "convert",
    accept: PDF_EXT,
    multiple: true,
    outputs: ["txt"],
    processor: "doc.pdfToText",
    options: [],
  },
  {
    slug: "text-to-pdf",
    title: "Text to PDF",
    blurb: "Turn TXT, Markdown, HTML or RTF files into nicely set PDF pages.",
    category: "convert",
    accept: ["txt", "md", "markdown", "html", "htm", "rtf"],
    multiple: true,
    outputs: ["pdf"],
    processor: "doc.textToPdf",
    popular: true,
    options: [
      opt("renderMode", "Rendering", "select", {
        choices: [
          { value: "auto", label: "Auto — Markdown & HTML render styled" },
          { value: "plain", label: "Plain text — monospace layout" },
        ],
        default: "auto",
      }),
    ],
  },
  {
    slug: "markdown-to-docx",
    title: "Markdown to Word",
    blurb: "Convert Markdown files into DOCX, HTML, PDF, RTF or ODT.",
    category: "convert",
    accept: ["md", "markdown"],
    multiple: true,
    outputs: ["docx", "html", "pdf", "rtf", "odt"],
    processor: "doc.mdConvert",
    options: [
      opt("target", "Convert to", "select", {
        choices: [
          { value: "docx", label: "Word (DOCX)" },
          { value: "html", label: "HTML" },
          { value: "pdf", label: "PDF" },
          { value: "odt", label: "ODT" },
        ],
        default: "docx",
      }),
    ],
  },
  {
    slug: "html-to-pdf",
    title: "HTML to PDF",
    blurb: "Render HTML pages as styled PDF documents.",
    category: "convert",
    accept: ["html", "htm"],
    multiple: true,
    outputs: ["pdf"],
    processor: "doc.textToPdf",
    options: [],
  },
  {
    slug: "csv-to-excel",
    title: "CSV to Excel",
    blurb: "Convert CSV files into formatted XLSX workbooks (and the reverse).",
    category: "convert",
    accept: ["csv", "tsv"],
    multiple: true,
    outputs: ["xlsx"],
    processor: "doc.csvToExcel",
    options: [],
  },
  {
    slug: "excel-to-csv",
    title: "Excel to CSV",
    blurb: "Export spreadsheets — every sheet — as CSV or TSV files.",
    category: "convert",
    accept: ["xls", "xlsx"],
    multiple: true,
    outputs: ["csv", "tsv", "zip"],
    processor: "doc.excelToCsv",
    options: [
      opt("delimiter", "Delimiter", "select", {
        choices: [
          { value: ",", label: "Comma ( , )" },
          { value: ";", label: "Semicolon ( ; )" },
          { value: "\t", label: "Tab" },
        ],
        default: ",",
      }),
    ],
  },

  /* ================= Image ================= */
  {
    slug: "convert-image",
    title: "Convert image",
    blurb: "JPG, PNG, WebP, AVIF, SVG, TIFF, BMP, GIF, ICO — convert any of them.",
    category: "image",
    accept: IMG_MAIN,
    multiple: true,
    outputs: ["png", "jpg", "webp", "avif", "tiff", "bmp", "gif", "ico"],
    processor: "img.convert",
    popular: true,
    options: [
      opt("format", "Convert to", "select", {
        choices: [
          { value: "png", label: "PNG" },
          { value: "jpg", label: "JPG" },
          { value: "webp", label: "WebP" },
          { value: "avif", label: "AVIF" },
          { value: "tiff", label: "TIFF" },
          { value: "bmp", label: "BMP" },
          { value: "gif", label: "GIF" },
          { value: "ico", label: "ICO (favicon)" },
        ],
        default: "png",
      }),
      opt("quality", "Quality", "range", { min: 10, max: 100, step: 1, default: 88, help: "Applies to JPG, WebP, AVIF, TIFF." }),
      opt("bg", "Background for transparent areas", "select", {
        choices: [
          { value: "keep", label: "Keep transparent" },
          { value: "white", label: "White" },
          { value: "black", label: "Black" },
        ],
        default: "keep",
        help: "Used when converting to JPG/BMP which have no alpha.",
      }),
    ],
  },
  {
    slug: "compress-image",
    title: "Compress image",
    blurb: "Make images smaller while keeping them looking great.",
    category: "image",
    accept: IMG_MAIN,
    multiple: true,
    outputs: ["png", "jpg", "webp", "avif"],
    processor: "img.compress",
    popular: true,
    options: [
      opt("quality", "Quality", "range", { min: 10, max: 95, step: 1, default: 75 }),
      opt("targetKb", "Target size (KB, optional)", "number", {
        min: 5,
        max: 20000,
        help: "We auto-search the quality that best fits your target.",
      }),
    ],
  },
  {
    slug: "resize-image",
    title: "Resize image",
    blurb: "Change dimensions by pixels or percentage — no distortion.",
    category: "image",
    accept: IMG_MAIN,
    multiple: true,
    outputs: ["png", "jpg", "webp"],
    processor: "img.resize",
    options: [
      opt("mode", "Resize by", "select", {
        choices: [
          { value: "percent", label: "Percentage" },
          { value: "pixels", label: "Pixels" },
        ],
        default: "percent",
      }),
      opt("percent", "Scale", "range", { min: 5, max: 400, step: 5, default: 50, help: "Percent of original", showWhen: { key: "mode", equals: "percent" } }),
      opt("width", "Width (px)", "number", { min: 1, max: 20000, showWhen: { key: "mode", equals: "pixels" } }),
      opt("height", "Height (px)", "number", { min: 1, max: 20000, help: "Optional — keeps aspect ratio when empty.", showWhen: { key: "mode", equals: "pixels" } }),
      opt("fit", "When both set", "select", {
        choices: [
          { value: "inside", label: "Fit inside (no crop)" },
          { value: "cover", label: "Cover & crop" },
          { value: "stretch", label: "Stretch" },
        ],
        default: "inside",
        showWhen: { key: "mode", equals: "pixels" },
      }),
    ],
  },
  {
    slug: "crop-image",
    title: "Crop image",
    blurb: "Crop margins, or cut to a centered region you define.",
    category: "image",
    accept: IMG_MAIN,
    multiple: true,
    outputs: ["png", "jpg", "webp"],
    processor: "img.crop",
    options: [
      opt("mode", "Crop by", "select", {
        choices: [
          { value: "percent", label: "Trim margins (%)" },
          { value: "box", label: "Exact box" },
        ],
        default: "percent",
      }),
      opt("t", "Top (%)", "number", { min: 0, max: 90, default: 5, showWhen: { key: "mode", equals: "percent" } }),
      opt("r", "Right (%)", "number", { min: 0, max: 90, default: 5, showWhen: { key: "mode", equals: "percent" } }),
      opt("b", "Bottom (%)", "number", { min: 0, max: 90, default: 5, showWhen: { key: "mode", equals: "percent" } }),
      opt("l", "Left (%)", "number", { min: 0, max: 90, default: 5, showWhen: { key: "mode", equals: "percent" } }),
      opt("box", "Box", "text", { placeholder: "left,top,width,height in px", showWhen: { key: "mode", equals: "box" } }),
    ],
  },
  {
    slug: "rotate-image",
    title: "Rotate & flip image",
    blurb: "Rotate by 90° steps, arbitrary angle, or mirror horizontally/vertically.",
    category: "image",
    accept: IMG_MAIN,
    multiple: true,
    outputs: ["png", "jpg", "webp"],
    processor: "img.rotate",
    options: [
      opt("op", "Operation", "select", {
        choices: [
          { value: "90", label: "Rotate 90° CW" },
          { value: "180", label: "Rotate 180°" },
          { value: "270", label: "Rotate 90° CCW" },
          { value: "free", label: "Custom angle" },
          { value: "flipx", label: "Flip horizontal" },
          { value: "flipy", label: "Flip vertical" },
        ],
        default: "90",
      }),
      opt("angle", "Angle (degrees)", "number", { min: -359, max: 359, default: 15, showWhen: { key: "op", equals: "free" } }),
      opt("bg", "Fill for exposed corners", "select", {
        choices: [
          { value: "keep", label: "Transparent" },
          { value: "white", label: "White" },
          { value: "black", label: "Black" },
        ],
        default: "keep",
        showWhen: { key: "op", equals: "free" },
      }),
    ],
  },
  {
    slug: "remove-bg",
    title: "Remove background",
    blurb: "Erase a uniform background (solid color) and export with transparency.",
    category: "image",
    accept: IMG_MAIN.filter((e) => e !== "svg"),
    multiple: false,
    outputs: ["png", "webp"],
    processor: "img.removeBg",
    options: [
      opt("tolerance", "Color tolerance", "range", { min: 2, max: 80, step: 1, default: 26 }),
      opt("mode", "Remove", "select", {
        choices: [
          { value: "edges", label: "Background matching the image edges" },
          { value: "white", label: "White background" },
          { value: "black", label: "Black background" },
        ],
        default: "edges",
      }),
    ],
  },

  /* ================= Audio & video ================= */
  {
    slug: "convert-audio",
    title: "Convert audio",
    blurb: "MP3, WAV, AAC, FLAC, OGG, M4A, WMA, OPUS — convert between them all.",
    category: "media",
    accept: ["mp3", "wav", "aac", "flac", "ogg", "oga", "m4a", "wma", "opus", "aiff", "aif"],
    multiple: true,
    outputs: ["mp3", "wav", "aac", "flac", "ogg", "m4a", "opus", "wma"],
    processor: "av.audioConvert",
    popular: true,
    options: [
      opt("format", "Convert to", "select", {
        choices: [
          { value: "mp3", label: "MP3" },
          { value: "wav", label: "WAV" },
          { value: "aac", label: "AAC" },
          { value: "flac", label: "FLAC" },
          { value: "ogg", label: "OGG Vorbis" },
          { value: "m4a", label: "M4A (AAC)" },
          { value: "opus", label: "Opus" },
          { value: "wma", label: "WMA" },
        ],
        default: "mp3",
      }),
      opt("bitrate", "Bitrate", "select", {
        choices: [
          { value: "auto", label: "Auto (sensible default)" },
          { value: "320k", label: "320 kbps — best" },
          { value: "256k", label: "256 kbps" },
          { value: "192k", label: "192 kbps" },
          { value: "128k", label: "128 kbps" },
          { value: "96k", label: "96 kbps" },
          { value: "64k", label: "64 kbps — small" },
        ],
        default: "auto",
        help: "Applies to lossy formats.",
      }),
      opt("sampleRate", "Sample rate", "select", {
        choices: [
          { value: "auto", label: "Keep original" },
          { value: "44100", label: "44.1 kHz" },
          { value: "48000", label: "48 kHz" },
          { value: "22050", label: "22.05 kHz" },
          { value: "16000", label: "16 kHz (voice)" },
        ],
        default: "auto",
      }),
    ],
  },
  {
    slug: "compress-audio",
    title: "Compress audio",
    blurb: "Shrink audio files with bitrate and sample-rate control.",
    category: "media",
    accept: ["mp3", "wav", "aac", "flac", "ogg", "oga", "m4a", "wma", "opus", "aiff", "aif"],
    multiple: true,
    outputs: ["mp3", "ogg", "opus", "m4a", "aac"],
    processor: "av.audioConvert",
    options: [
      opt("format", "Output format", "select", {
        choices: [
          { value: "mp3", label: "MP3" },
          { value: "ogg", label: "OGG" },
          { value: "opus", label: "Opus" },
          { value: "m4a", label: "M4A" },
          { value: "aac", label: "AAC" },
        ],
        default: "mp3",
      }),
      opt("bitrate", "Bitrate", "select", {
        choices: [
          { value: "320k", label: "320 kbps" },
          { value: "256k", label: "256 kbps" },
          { value: "192k", label: "192 kbps — balanced" },
          { value: "128k", label: "128 kbps" },
          { value: "96k", label: "96 kbps" },
          { value: "64k", label: "64 kbps — smallest" },
        ],
        default: "128k",
      }),
    ],
  },
  {
    slug: "trim-audio",
    title: "Trim audio",
    blurb: "Cut audio to the exact segment you want.",
    category: "media",
    accept: ["mp3", "wav", "aac", "flac", "ogg", "oga", "m4a", "wma", "opus", "aiff", "aif"],
    multiple: false,
    outputs: ["mp3", "wav", "aac", "flac", "ogg", "m4a", "opus"],
    processor: "av.trim",
    options: [
      opt("start", "Start at", "text", { default: "0", placeholder: "seconds or mm:ss" }),
      opt("end", "End at", "text", { placeholder: "seconds or mm:ss — empty = end of file" }),
      opt("format", "Output format", "select", {
        choices: [
          { value: "keep", label: "Same as input" },
          { value: "mp3", label: "MP3" },
          { value: "wav", label: "WAV" },
          { value: "aac", label: "AAC" },
          { value: "flac", label: "FLAC" },
          { value: "ogg", label: "OGG" },
        ],
        default: "keep",
      }),
    ],
  },
  {
    slug: "convert-video",
    title: "Convert video",
    blurb: "MP4, MOV, AVI, MKV, WEBM, WMV — convert between all major formats.",
    category: "media",
    accept: ["mp4", "mov", "avi", "mkv", "webm", "wmv", "m4v", "mpg", "mpeg", "3gp", "ts", "flv"],
    multiple: true,
    outputs: ["mp4", "mov", "webm", "mkv", "avi", "gif"],
    processor: "av.videoConvert",
    popular: true,
    options: [
      opt("format", "Convert to", "select", {
        choices: [
          { value: "mp4", label: "MP4 (H.264 + AAC)" },
          { value: "mov", label: "MOV" },
          { value: "webm", label: "WebM (VP9)" },
          { value: "mkv", label: "MKV" },
          { value: "avi", label: "AVI" },
        ],
        default: "mp4",
      }),
      opt("resolution", "Resolution", "select", {
        choices: [
          { value: "keep", label: "Keep original" },
          { value: "1080", label: "1080p" },
          { value: "720", label: "720p" },
          { value: "480", label: "480p" },
          { value: "360", label: "360p" },
        ],
        default: "keep",
      }),
      opt("fps", "Frame rate", "select", {
        choices: [
          { value: "keep", label: "Keep original" },
          { value: "30", label: "30 fps" },
          { value: "24", label: "24 fps" },
          { value: "15", label: "15 fps" },
        ],
        default: "keep",
      }),
      opt("quality", "Quality", "select", {
        choices: [
          { value: "high", label: "High quality" },
          { value: "balanced", label: "Balanced" },
          { value: "small", label: "Small file" },
        ],
        default: "balanced",
      }),
    ],
  },
  {
    slug: "compress-video",
    title: "Compress video",
    blurb: "Reduce video size with visible quality/file-size trade-offs.",
    category: "media",
    accept: ["mp4", "mov", "avi", "mkv", "webm", "wmv", "m4v", "mpg", "mpeg", "3gp", "ts", "flv"],
    multiple: true,
    outputs: ["mp4", "webm"],
    processor: "av.videoConvert",
    options: [
      opt("format", "Output format", "select", {
        choices: [
          { value: "mp4", label: "MP4 (H.264)" },
          { value: "webm", label: "WebM (VP9)" },
        ],
        default: "mp4",
      }),
      opt("quality", "Compression level", "select", {
        choices: [
          { value: "high", label: "Low compression — prioritize quality" },
          { value: "balanced", label: "Recommended — balanced" },
          { value: "small", label: "Extreme compression — smallest file" },
        ],
        default: "balanced",
      }),
      opt("resolution", "Resolution", "select", {
        choices: [
          { value: "keep", label: "Keep original" },
          { value: "1080", label: "Downscale to 1080p" },
          { value: "720", label: "Downscale to 720p" },
          { value: "480", label: "Downscale to 480p" },
        ],
        default: "keep",
      }),
    ],
  },
  {
    slug: "trim-video",
    title: "Trim video",
    blurb: "Cut a video clip from one timestamp to another.",
    category: "media",
    accept: ["mp4", "mov", "avi", "mkv", "webm", "wmv", "m4v", "mpg", "mpeg", "3gp", "ts", "flv"],
    multiple: false,
    outputs: ["mp4", "mov", "webm", "mkv", "avi"],
    processor: "av.trim",
    options: [
      opt("start", "Start at", "text", { default: "0", placeholder: "seconds or mm:ss" }),
      opt("end", "End at", "text", { placeholder: "seconds or mm:ss — empty = end of file" }),
      opt("format", "Output format", "select", {
        choices: [
          { value: "keep", label: "Same as input" },
          { value: "mp4", label: "MP4" },
          { value: "webm", label: "WebM" },
          { value: "mov", label: "MOV" },
        ],
        default: "keep",
      }),
    ],
  },
  {
    slug: "video-to-gif",
    title: "Video to GIF",
    blurb: "Turn a video segment into a looping GIF.",
    category: "media",
    accept: ["mp4", "mov", "avi", "mkv", "webm", "wmv", "m4v", "mpg", "mpeg", "3gp", "ts", "flv"],
    multiple: false,
    outputs: ["gif"],
    processor: "av.videoToGif",
    options: [
      opt("start", "Start at (s)", "number", { default: 0, min: 0 }),
      opt("duration", "Duration (s)", "number", { default: 5, min: 1, max: 60 }),
      opt("width", "Width (px)", "number", { default: 480, min: 64, max: 1920 }),
      opt("fps", "GIF frame rate", "select", {
        choices: [
          { value: "15", label: "15 fps" },
          { value: "12", label: "12 fps" },
          { value: "10", label: "10 fps" },
          { value: "8", label: "8 fps" },
        ],
        default: "12",
      }),
    ],
  },
  {
    slug: "extract-audio",
    title: "Extract audio",
    blurb: "Pull the soundtrack out of any video as MP3, WAV, AAC or FLAC.",
    category: "media",
    accept: ["mp4", "mov", "avi", "mkv", "webm", "wmv", "m4v", "mpg", "mpeg", "3gp", "ts", "flv"],
    multiple: true,
    outputs: ["mp3", "wav", "aac", "flac", "ogg", "m4a"],
    processor: "av.extractAudio",
    options: [
      opt("format", "Audio format", "select", {
        choices: [
          { value: "mp3", label: "MP3" },
          { value: "wav", label: "WAV" },
          { value: "aac", label: "AAC" },
          { value: "flac", label: "FLAC" },
          { value: "ogg", label: "OGG" },
          { value: "m4a", label: "M4A" },
        ],
        default: "mp3",
      }),
      opt("bitrate", "Bitrate (lossy formats)", "select", {
        choices: [
          { value: "auto", label: "Auto" },
          { value: "320k", label: "320 kbps" },
          { value: "192k", label: "192 kbps" },
          { value: "128k", label: "128 kbps" },
        ],
        default: "auto",
      }),
    ],
  },

  /* ================= AI ================= */
  {
    slug: "ai-summarize",
    title: "Summarize document",
    blurb: "Condense a long document into crisp key points, notes or FAQs.",
    category: "ai",
    accept: ["pdf", "docx", "doc", "txt", "md", "rtf", "odt", "pptx", "html", "htm", "csv"],
    multiple: false,
    outputs: ["md", "docx"],
    processor: "ai.summarize",
    popular: true,
    consent:
      "Your document's text is sent to an AI language model to generate the summary. Files themselves stay on the server and auto-delete after 2 hours.",
    options: [
      opt("style", "Output style", "select", {
        choices: [
          { value: "points", label: "Key points" },
          { value: "paragraph", label: "Narrative summary" },
          { value: "notes", label: "Study notes" },
          { value: "faq", label: "FAQ" },
          { value: "actions", label: "Action items" },
          { value: "outline", label: "Outline" },
        ],
        default: "points",
      }),
      opt("count", "Length", "select", {
        choices: [
          { value: "5", label: "Short — about 5 points" },
          { value: "10", label: "Medium — about 10 points" },
          { value: "20", label: "Deep — about 20 points" },
        ],
        default: "10",
        showWhen: { key: "style", equals: "points" },
      }),
      opt("downloadAs", "Download as", "select", {
        choices: [
          { value: "md", label: "Markdown (.md)" },
          { value: "docx", label: "Word (.docx)" },
        ],
        default: "md",
      }),
    ],
  },
  {
    slug: "ai-ask",
    title: "Ask your document",
    blurb: "Chat with any document — ask questions, get grounded answers.",
    category: "ai",
    accept: ["pdf", "docx", "doc", "txt", "md", "rtf", "odt", "pptx", "html", "htm", "csv"],
    multiple: false,
    outputs: ["md"],
    processor: "ai.ask",
    consent:
      "Your document's text and your questions are sent to an AI language model. Files stay on the server and auto-delete after 2 hours.",
    options: [],
  },
  {
    slug: "ai-translate",
    title: "Translate document",
    blurb: "Translate DOCX, PDF, TXT and more into another language.",
    category: "ai",
    accept: ["pdf", "docx", "doc", "txt", "md", "rtf", "odt", "pptx", "srt", "csv"],
    multiple: false,
    outputs: ["docx", "md", "txt"],
    processor: "ai.translate",
    popular: true,
    consent:
      "Your document's text is sent to an AI language model for translation. Files stay on the server and auto-delete after 2 hours.",
    formatNotice: "Translation rebuilds the document; exact layout of PDFs cannot be fully preserved.",
    options: [
      opt("target", "Translate to", "select", {
        choices: [
          { value: "English", label: "English" },
          { value: "Hindi", label: "Hindi" },
          { value: "Spanish", label: "Spanish" },
          { value: "French", label: "French" },
          { value: "German", label: "German" },
          { value: "Portuguese", label: "Portuguese" },
          { value: "Italian", label: "Italian" },
          { value: "Russian", label: "Russian" },
          { value: "Chinese", label: "Chinese (Simplified)" },
          { value: "Japanese", label: "Japanese" },
          { value: "Korean", label: "Korean" },
          { value: "Arabic", label: "Arabic" },
          { value: "Indonesian", label: "Indonesian" },
          { value: "Vietnamese", label: "Vietnamese" },
          { value: "Bengali", label: "Bengali" },
          { value: "Tamil", label: "Tamil" },
          { value: "Marathi", label: "Marathi" },
        ],
        default: "English",
      }),
      opt("downloadAs", "Download as", "select", {
        choices: [
          { value: "docx", label: "Word (.docx)" },
          { value: "md", label: "Markdown (.md)" },
          { value: "txt", label: "Text (.txt)" },
        ],
        default: "docx",
      }),
    ],
  },
  {
    slug: "ocr-pdf",
    title: "OCR scanned PDF",
    blurb: "Make scanned PDFs searchable and extract their text.",
    category: "ai",
    accept: PDF_EXT,
    multiple: false,
    outputs: ["pdf", "txt", "md"],
    processor: "ai.ocrPdf",
    options: [
      opt("output", "Deliver as", "select", {
        choices: [
          { value: "searchable", label: "Searchable PDF" },
          { value: "text", label: "Plain text (TXT)" },
          { value: "markdown", label: "Markdown (MD)" },
        ],
        default: "searchable",
      }),
      opt("lang", "Language", "select", {
        choices: [
          { value: "eng", label: "English" },
          { value: "hin", label: "Hindi" },
          { value: "eng+hin", label: "English + Hindi" },
        ],
        default: "eng",
      }),
    ],
  },
  {
    slug: "ocr-image",
    title: "Extract text (OCR)",
    blurb: "Read text out of photos, receipts, screenshots and scans.",
    category: "ai",
    accept: ["png", "jpg", "jpeg", "webp", "bmp", "tiff", "tif", "gif"],
    multiple: true,
    outputs: ["txt", "md", "pdf"],
    processor: "ai.ocrImage",
    options: [
      opt("output", "Deliver as", "select", {
        choices: [
          { value: "text", label: "Plain text (TXT)" },
          { value: "markdown", label: "Markdown (MD)" },
          { value: "searchable", label: "Searchable PDF" },
        ],
        default: "text",
      }),
      opt("lang", "Language", "select", {
        choices: [
          { value: "eng", label: "English" },
          { value: "hin", label: "Hindi" },
          { value: "eng+hin", label: "English + Hindi" },
        ],
        default: "eng",
      }),
    ],
  },
];

/* ---------- lookups ---------- */

export const TOOL_MAP: Record<string, ToolDef> = Object.fromEntries(TOOLS.map((t) => [t.slug, t]));

export function getTool(slug: string): ToolDef | undefined {
  return TOOL_MAP[slug];
}

export function toolsByCategory(cat: ToolCategory): ToolDef[] {
  return TOOLS.filter((t) => t.category === cat);
}

export const POPULAR_TOOLS = TOOLS.filter((t) => t.popular);

export const ACCEPT_ALL_EXTS: string[] = Array.from(new Set(TOOLS.flatMap((t) => t.accept)));
